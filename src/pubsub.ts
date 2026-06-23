import {
  CreateTopicCommand,
  ListSubscriptionsByTopicCommand,
  PublishCommand,
  type PublishCommandOutput,
  SetTopicAttributesCommand,
  SNSClient,
  SubscribeCommand,
} from "@aws-sdk/client-sns";
import {
  CreateQueueCommand,
  DeleteMessageCommand,
  GetQueueAttributesCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
  SetQueueAttributesCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";

import { CancellationToken } from "./cancellation.js";
import { HandlerError, HandlerErrorKind } from "./errors/handlerError.js";
import { PubSubError } from "./errors/pubsubError.js";
import { byteLen, displaySource } from "./internal.js";
import { getLogger } from "./logger.js";
import type { BaseMessageHandler } from "./models/baseMessageHandler.js";
import { DlqHandle } from "./models/dlqHandle.js";
import { HandlerExecutionMode } from "./models/handlerExecutionMode.js";
import { IncomingMessage } from "./models/incomingMessage.js";
import { MessageDeleteMode } from "./models/messageDeleteMode.js";
import { Queue } from "./models/queue.js";
import type { QueueDlq } from "./models/queueDlq.js";
import type { ResourceName } from "./models/resourceName.js";
import { SnsTopicAttribute } from "./models/snsTopicAttribute.js";
import { Topic } from "./models/topic.js";
import { ExponentialBackoff, isAbortError, retry } from "./retry.js";
import type { QueueSettings } from "./settings/queueSettings.js";
import type { TopicSettings } from "./settings/topicSettings.js";
import type { SdkConfig } from "./utils/awsUtil.js";

const ATTR_QUEUE_ARN = "QueueArn";
const ATTR_MESSAGE_RETENTION_PERIOD = "MessageRetentionPeriod";
const ATTR_VISIBILITY_TIMEOUT = "VisibilityTimeout";
const ATTR_POLICY = "Policy";
const ATTR_REDRIVE_POLICY = "RedrivePolicy";

type HandlerResult =
  | { kind: "ok" }
  | { kind: "processedAlready"; handler: string; msgLen: number }
  | { kind: "processing"; handler: string; msgLen: number; source: unknown }
  | { kind: "panic"; handler: string; error: unknown };

type PollItem =
  | { kind: "ok"; message: IncomingMessage }
  | { kind: "err"; error: PubSubError }
  | { kind: "cancelled" };

export class PubSub {
  private readonly snsClient: SNSClient;
  private readonly sqsClient: SQSClient;
  private queueSettingsValue: QueueSettings | null;
  private topicSettingsValue: TopicSettings | null;
  private readonly topics: Map<string, Topic> = new Map();
  private readonly queues: Map<string, Queue> = new Map();
  private readonly dlqs: Map<string, DlqHandle> = new Map();

  private constructor(
    snsClient: SNSClient,
    sqsClient: SQSClient,
    queueSettings: QueueSettings | null,
    topicSettings: TopicSettings | null,
  ) {
    this.snsClient = snsClient;
    this.sqsClient = sqsClient;
    this.queueSettingsValue = queueSettings;
    this.topicSettingsValue = topicSettings;
  }

  static async create(
    queueSettings: QueueSettings | null,
    topicSettings: TopicSettings | null,
    sdkConfig: SdkConfig,
  ): Promise<PubSub> {
    const logger = getLogger();
    logger.info("Starting PubSub initialization");

    const snsClient = new SNSClient(sdkConfig);
    const sqsClient = new SQSClient(sdkConfig);

    logger.info("PubSub has been successfully initialized");

    return new PubSub(snsClient, sqsClient, queueSettings, topicSettings);
  }

  async addTopic(name: ResourceName): Promise<Topic> {
    const topicName = name.toString();

    const existing = this.topics.get(topicName);
    if (existing) {
      return existing;
    }

    const snsArn = await this.setSns(topicName);
    const topic = new Topic(name, snsArn);

    const concurrent = this.topics.get(topicName);
    if (concurrent) {
      return concurrent;
    }
    this.topics.set(topicName, topic);
    return topic;
  }

  async addQueue(
    name: ResourceName,
    snsArn: string,
    dlq?: QueueDlq | null,
  ): Promise<Queue> {
    const queueName = name.toString();

    const existing = this.queues.get(queueName);
    if (existing) {
      return existing;
    }

    const [sqsArn, sqsUrl] = await this.setSqs(queueName, snsArn);
    await this.setSqsAttributes(sqsArn, sqsUrl, snsArn, dlq ?? null);

    const queue = new Queue(name, sqsArn, sqsUrl, snsArn);

    const concurrent = this.queues.get(queueName);
    if (concurrent) {
      return concurrent;
    }
    this.queues.set(queueName, queue);
    return queue;
  }

  async addDlq(name: ResourceName): Promise<DlqHandle> {
    const logger = getLogger();
    const dlqName = name.toString();

    const existing = this.dlqs.get(dlqName);
    if (existing) {
      return existing;
    }

    logger.info("Creating DLQ");

    let url: string;
    try {
      const response = await this.sqsClient.send(
        new CreateQueueCommand({ QueueName: dlqName }),
      );
      if (response.QueueUrl === undefined) {
        throw PubSubError.gettingSQSQueueUrl(dlqName);
      }
      url = response.QueueUrl;
    } catch (e) {
      if (e instanceof PubSubError) throw e;
      logger.error("Failed to create DLQ", { source: displaySource(e) });
      throw PubSubError.dlqQueueCreation(dlqName, e);
    }

    let arn: string;
    try {
      const attrsResponse = await this.sqsClient.send(
        new GetQueueAttributesCommand({
          QueueUrl: url,
          AttributeNames: [ATTR_QUEUE_ARN],
        }),
      );
      const attributes = attrsResponse.Attributes;
      if (attributes === undefined) {
        throw PubSubError.noQueueAttributes(dlqName);
      }
      const queueArn = attributes[ATTR_QUEUE_ARN];
      if (queueArn === undefined) {
        throw PubSubError.queueArnNotFound(dlqName);
      }
      arn = queueArn;
    } catch (e) {
      if (e instanceof PubSubError) throw e;
      throw PubSubError.gettingQueueAttributes(dlqName, ATTR_QUEUE_ARN, e);
    }

    const queueSettings = this.requireQueueSettings("add_dlq");
    try {
      await this.sqsClient.send(
        new SetQueueAttributesCommand({
          QueueUrl: url,
          Attributes: {
            [ATTR_MESSAGE_RETENTION_PERIOD]: Math.floor(
              queueSettings.dlqMessageRetentionMs / 1000,
            ).toString(),
          },
        }),
      );
    } catch (e) {
      throw PubSubError.settingQueueAttributes(arn, ATTR_MESSAGE_RETENTION_PERIOD, e);
    }

    const handle = new DlqHandle(name, url, arn);

    logger.info("DLQ created successfully");

    const concurrent = this.dlqs.get(dlqName);
    if (concurrent) {
      return concurrent;
    }
    this.dlqs.set(dlqName, handle);
    return handle;
  }

  async peekDlq(
    dlqUrl: string,
    maxMessages: number,
    visibilityTimeoutSecs: number,
  ): Promise<IncomingMessage[]> {
    let messages: IncomingMessage[];
    try {
      const response = await this.sqsClient.send(
        new ReceiveMessageCommand({
          QueueUrl: dlqUrl,
          MaxNumberOfMessages: maxMessages,
          VisibilityTimeout: visibilityTimeoutSecs,
        }),
      );
      messages = (response.Messages ?? [])
        .filter((m) => m.Body !== undefined && m.ReceiptHandle !== undefined)
        .map((m) => new IncomingMessage(m.Body as string, m.ReceiptHandle as string));
    } catch (e) {
      throw PubSubError.receivingMessage(dlqUrl, e);
    }
    return messages;
  }

  async drainDlq(dlqUrl: string, targetUrl: string, maxMessages: number): Promise<number> {
    const logger = getLogger();
    const BATCH_SIZE = 10;
    const DRAIN_VISIBILITY_TIMEOUT_SECS = 30;

    let drained = 0;
    while (drained < maxMessages) {
      const remaining = maxMessages - drained;
      const batchSize = Math.min(BATCH_SIZE, remaining);

      let messages;
      try {
        const response = await this.sqsClient.send(
          new ReceiveMessageCommand({
            QueueUrl: dlqUrl,
            MaxNumberOfMessages: batchSize,
            VisibilityTimeout: DRAIN_VISIBILITY_TIMEOUT_SECS,
          }),
        );
        messages = response.Messages ?? [];
      } catch (e) {
        throw PubSubError.receivingMessage(dlqUrl, e);
      }

      if (messages.length === 0) {
        break;
      }

      for (const msg of messages) {
        if (msg.Body === undefined || msg.ReceiptHandle === undefined) {
          continue;
        }

        try {
          await this.sqsClient.send(
            new SendMessageCommand({ QueueUrl: targetUrl, MessageBody: msg.Body }),
          );
        } catch (e) {
          logger.error(
            "Failed to send drained message to target; leaving in DLQ for retry",
            { error: displaySource(e), targetUrl },
          );
          continue;
        }

        try {
          await this.sqsClient.send(
            new DeleteMessageCommand({ QueueUrl: dlqUrl, ReceiptHandle: msg.ReceiptHandle }),
          );
        } catch (e) {
          logger.error(
            "Sent to target but failed to delete from DLQ; message will be re-drained next call (duplicate possible)",
            { error: displaySource(e), dlqUrl },
          );
          continue;
        }

        drained += 1;
      }
    }

    logger.info("Drain complete", { drained, dlqUrl, targetUrl });
    return drained;
  }

  async deleteDlqMessage(dlqUrl: string, receiptHandle: string): Promise<void> {
    try {
      await this.sqsClient.send(
        new DeleteMessageCommand({ QueueUrl: dlqUrl, ReceiptHandle: receiptHandle }),
      );
    } catch (e) {
      throw PubSubError.deleteDlqMessage(dlqUrl, e);
    }
  }

  private async setSns(topicName: string): Promise<string> {
    const logger = getLogger();
    logger.info("Creating SNS topic");

    let snsArn: string;
    try {
      const response = await this.snsClient.send(
        new CreateTopicCommand({ Name: topicName }),
      );
      logger.info("SNS topic created successfully");
      if (response.TopicArn === undefined) {
        logger.error("Failed to get SNS topic arn");
        throw PubSubError.gettingSNSTopicArn(topicName);
      }
      snsArn = response.TopicArn;
    } catch (e) {
      if (e instanceof PubSubError) throw e;
      logger.error("Failed to create SNS topic", { source: displaySource(e) });
      throw PubSubError.snsTopicCreation(topicName, e);
    }

    const topicSettings = this.topicSettings();
    if (topicSettings) {
      try {
        await this.snsClient.send(
          new SetTopicAttributesCommand({
            TopicArn: snsArn,
            AttributeName: SnsTopicAttribute.DeliveryPolicy,
            AttributeValue: topicSettings.deliveryPolicyJson(),
          }),
        );
      } catch (e) {
        throw PubSubError.settingTopicAttributes(
          snsArn,
          SnsTopicAttribute.DeliveryPolicy,
          e,
        );
      }
      logger.info("Applied DeliveryPolicy to SNS topic");
    }

    return snsArn;
  }

  private async setSqs(queueName: string, snsArn: string): Promise<[string, string]> {
    const logger = getLogger();
    logger.info("Creating SQS queue");

    let sqsUrl: string;
    try {
      const response = await this.sqsClient.send(
        new CreateQueueCommand({ QueueName: queueName }),
      );
      if (response.QueueUrl === undefined) {
        throw PubSubError.gettingSQSQueueUrl(queueName);
      }
      sqsUrl = response.QueueUrl;
    } catch (e) {
      if (e instanceof PubSubError) throw e;
      logger.error("Failed to create the queue", { source: displaySource(e) });
      throw PubSubError.sqsQueueCreation(snsArn, queueName, e);
    }

    let sqsArn: string;
    try {
      const attrsResponse = await this.sqsClient.send(
        new GetQueueAttributesCommand({
          QueueUrl: sqsUrl,
          AttributeNames: [ATTR_QUEUE_ARN],
        }),
      );
      const attributes = attrsResponse.Attributes;
      if (attributes === undefined) {
        throw PubSubError.noQueueAttributes(queueName);
      }
      const queueArn = attributes[ATTR_QUEUE_ARN];
      if (queueArn === undefined) {
        throw PubSubError.queueArnNotFound(queueName);
      }
      sqsArn = queueArn;
    } catch (e) {
      if (e instanceof PubSubError) throw e;
      logger.error("Failed to get the attribute of the queue", {
        attribute: ATTR_QUEUE_ARN,
        source: displaySource(e),
      });
      throw PubSubError.gettingQueueAttributes(queueName, ATTR_QUEUE_ARN, e);
    }

    logger.info("SQS has been set successfully for the queue");

    return [sqsArn, sqsUrl];
  }

  private async setSqsAttributes(
    sqsArn: string,
    sqsUrl: string,
    snsArn: string,
    dlq: QueueDlq | null,
  ): Promise<void> {
    const logger = getLogger();
    const queueSettings = this.requireQueueSettings("add_queue");
    const policy = `{
                "Version": "2012-10-17",
                "Statement": [
                    {
                        "Sid": "AllowSNS",
                        "Effect": "Allow",
                        "Principal": "*",
                        "Action": "SQS:SendMessage",
                        "Resource": "${sqsArn}",
                        "Condition": {
                            "ArnEquals": {
                                "aws:SourceArn": "${snsArn}"
                            }
                        }
                    }
                ]
            }`;

    const attributes: Record<string, string> = {
      [ATTR_MESSAGE_RETENTION_PERIOD]: Math.floor(
        queueSettings.messageRetentionMs / 1000,
      ).toString(),
      [ATTR_VISIBILITY_TIMEOUT]: queueSettings.visibilityTimeoutSecs.toString(),
      [ATTR_POLICY]: policy,
    };

    if (dlq) {
      attributes[ATTR_REDRIVE_POLICY] = dlq.queueDlqJson();
    }

    try {
      await this.sqsClient.send(
        new SetQueueAttributesCommand({ QueueUrl: sqsUrl, Attributes: attributes }),
      );
    } catch (e) {
      throw PubSubError.settingQueueAttributes(sqsArn, ATTR_POLICY, e);
    }
    logger.info("Succeeded to set queue attributes");
  }

  private async ensureSubscription(topicArn: string, queueArn: string): Promise<void> {
    const logger = getLogger();
    let nextToken: string | undefined = undefined;

    for (;;) {
      let response;
      try {
        response = await this.snsClient.send(
          new ListSubscriptionsByTopicCommand({
            TopicArn: topicArn,
            NextToken: nextToken,
          }),
        );
      } catch (e) {
        logger.error("Failed to list SNS subscriptions", { source: displaySource(e) });
        throw PubSubError.listingSubscriptions(topicArn, e);
      }

      for (const subscription of response.Subscriptions ?? []) {
        if (subscription.Protocol === "sqs" && subscription.Endpoint === queueArn) {
          logger.info("Subscription already exists, skipping Subscribe", {
            topic: topicArn,
            queue: queueArn,
          });
          return;
        }
      }

      if (response.NextToken) {
        nextToken = response.NextToken;
      } else {
        break;
      }
    }

    try {
      await this.snsClient.send(
        new SubscribeCommand({
          TopicArn: topicArn,
          Protocol: "sqs",
          Endpoint: queueArn,
        }),
      );
    } catch (e) {
      throw PubSubError.subscribingQueue(topicArn, queueArn, e);
    }

    logger.info("Created new SNS subscription", { topic: topicArn, queue: queueArn });
  }

  async publish(topicName: string, msg: string): Promise<PublishCommandOutput> {
    const logger = getLogger();
    if (msg.length === 0) {
      throw PubSubError.emptyMessage();
    }

    const topic = this.topics.get(topicName);
    if (!topic) {
      throw PubSubError.topicNotExists(topicName);
    }
    const topicArn = topic.arn();

    let output: PublishCommandOutput;
    try {
      output = await this.snsClient.send(
        new PublishCommand({ TopicArn: topicArn, Message: msg }),
      );
    } catch (e) {
      throw PubSubError.publishMessage(topicName, msg, e);
    }

    logger.info("Successfully pushed the message to the topic");
    return output;
  }

  async subscribe(
    queueName: string,
    handlers: BaseMessageHandler[],
    handlerExecutionMode: HandlerExecutionMode,
    deleteMode: MessageDeleteMode,
    cancellationToken: CancellationToken,
  ): Promise<void> {
    const logger = getLogger();
    const queueSettings = this.requireQueueSettings("subscribe");

    const queue = this.queues.get(queueName);
    if (!queue) {
      throw PubSubError.queueNotExists(queueName);
    }

    if (!queue.trySubscribe()) {
      logger.error("Queue already subscribed");
      throw PubSubError.queueAlreadySubscribed(queueName);
    }

    const snsArn = queue.snsArn();
    const sqsArn = queue.arn();
    const sqsUrl = queue.url();

    try {
      await this.ensureSubscription(snsArn, sqsArn);
    } catch (e) {
      logger.error("Error ensuring SNS subscription", { source: displaySource(e) });
      queue.unsubscribe();
      throw e;
    }

    const buffer: IncomingMessage[] = [];

    try {
      for (;;) {
        if (cancellationToken.isCancelled()) {
          logger.info("Subscription ended for the topic");
          break;
        }

        const item = await this.poll(sqsUrl, queueSettings, buffer, cancellationToken);

        if (item.kind === "cancelled") {
          logger.info("Subscription ended for the topic");
          break;
        }

        if (item.kind === "err") {
          logger.error("Polling queue retries exhausted; will retry on next poll", {
            queue: item.error.context["queue"],
            source: displaySource(item.error.source),
          });
          continue;
        }

        const msg = item.message;
        logger.info("Got new message");

        const { allHandled, cancelled } = await this.runHandlers(
          handlers,
          msg,
          handlerExecutionMode,
          cancellationToken,
        );

        if (cancelled) {
          logger.info("Cancelled during message processing; skipping delete");
          break;
        }

        if (
          deleteMode === MessageDeleteMode.DeleteAllCalled ||
          (deleteMode === MessageDeleteMode.DeleteAllHandled && allHandled)
        ) {
          try {
            await msg.delete(this.sqsClient, sqsUrl);
            logger.info("Message deleted", { msg_len: byteLen(msg.body()) });
          } catch (e) {
            logger.error(
              "Failed to delete message; will redeliver after visibility timeout",
              { error: displaySource(e), queue: sqsUrl },
            );
          }
        }
      }
    } finally {
      queue.unsubscribe();
    }
  }

  private async poll(
    sqsUrl: string,
    queueSettings: QueueSettings,
    buffer: IncomingMessage[],
    cancellationToken: CancellationToken,
  ): Promise<PollItem> {
    const logger = getLogger();

    const buffered = buffer.shift();
    if (buffered) {
      return { kind: "ok", message: buffered };
    }

    for (;;) {
      if (cancellationToken.isCancelled()) {
        return { kind: "cancelled" };
      }

      const backoff = new ExponentialBackoff(
        queueSettings.retryIntervalMs,
        queueSettings.retryCount,
      );

      let response;
      try {
        response = await retry(
          backoff,
          () =>
            this.sqsClient.send(
              new ReceiveMessageCommand({
                QueueUrl: sqsUrl,
                MaxNumberOfMessages: queueSettings.maxMessageCount,
                WaitTimeSeconds: queueSettings.waitTimeSeconds,
              }),
              { abortSignal: cancellationToken.signal },
            ),
          cancellationToken.signal,
        );
      } catch (e) {
        if (isAbortError(e)) {
          return { kind: "cancelled" };
        }
        return { kind: "err", error: PubSubError.pollingQueue(sqsUrl, e) };
      }

      if (response.Messages) {
        const count = response.Messages.length;
        logger.debug("Messages pulled from the queue", { count });
        for (const m of response.Messages) {
          if (m.Body !== undefined && m.ReceiptHandle !== undefined) {
            buffer.push(new IncomingMessage(m.Body, m.ReceiptHandle));
          }
        }
      }

      const next = buffer.shift();
      if (next) {
        return { kind: "ok", message: next };
      }
    }
  }

  private async runHandlers(
    handlers: BaseMessageHandler[],
    msg: IncomingMessage,
    mode: HandlerExecutionMode,
    cancellationToken: CancellationToken,
  ): Promise<{ allHandled: boolean; cancelled: boolean }> {
    let allHandled = true;
    let cancelled = false;

    if (handlers.length === 0) {
      return { allHandled, cancelled };
    }

    if (mode === HandlerExecutionMode.Parallel) {
      const settle = Promise.all(handlers.map((h) => this.runOneHandler(h, msg))).then(
        (results) => ({ kind: "done" as const, results }),
      );
      const cancel = cancellationToken
        .cancelled()
        .then(() => ({ kind: "cancel" as const }));

      const outcome = await Promise.race([settle, cancel]);
      if (outcome.kind === "cancel") {
        return { allHandled, cancelled: true };
      }
      for (const result of outcome.results) {
        if (!this.applyHandlerResult(result)) {
          allHandled = false;
        }
      }
    } else {
      for (const handler of handlers) {
        if (cancellationToken.isCancelled()) {
          cancelled = true;
          break;
        }
        const run = this.runOneHandler(handler, msg).then((result) => ({
          kind: "done" as const,
          result,
        }));
        const cancel = cancellationToken
          .cancelled()
          .then(() => ({ kind: "cancel" as const }));

        const outcome = await Promise.race([run, cancel]);
        if (outcome.kind === "cancel") {
          cancelled = true;
          break;
        }
        if (!this.applyHandlerResult(outcome.result)) {
          allHandled = false;
        }
      }
    }

    return { allHandled, cancelled };
  }

  private async runOneHandler(
    handler: BaseMessageHandler,
    msg: IncomingMessage,
  ): Promise<HandlerResult> {
    const name = handler.handlerName();
    try {
      await handler.handle(msg);
      return { kind: "ok" };
    } catch (e) {
      if (e instanceof HandlerError) {
        if (e.kind === HandlerErrorKind.ProcessedAlready) {
          return {
            kind: "processedAlready",
            handler: e.handler,
            msgLen: byteLen(e.payload),
          };
        }
        return {
          kind: "processing",
          handler: e.handler,
          msgLen: byteLen(e.payload),
          source: e.source,
        };
      }
      return { kind: "panic", handler: name, error: e };
    }
  }

  private applyHandlerResult(result: HandlerResult): boolean {
    const logger = getLogger();
    switch (result.kind) {
      case "ok":
        return true;
      case "processedAlready":
        logger.warn("Skipped the message in handler", {
          msg_len: result.msgLen,
          handler: result.handler,
        });
        return true;
      case "processing":
        logger.error("Failed to process the message in the handler", {
          msg_len: result.msgLen,
          handler: result.handler,
          source: displaySource(result.source),
        });
        return false;
      case "panic":
        logger.error("Handler panicked; treating message as not handled", {
          handler: result.handler,
          error: displaySource(result.error),
        });
        return false;
    }
  }

  private requireQueueSettings(context: string): QueueSettings {
    if (!this.queueSettingsValue) {
      throw PubSubError.queueSettings(context);
    }
    return this.queueSettingsValue.clone();
  }

  private topicSettings(): TopicSettings | null {
    return this.topicSettingsValue ? this.topicSettingsValue.clone() : null;
  }

  setQueueSettings(queueSettings: QueueSettings | null): void {
    this.queueSettingsValue = queueSettings;
  }

  setTopicSettings(topicSettings: TopicSettings | null): void {
    this.topicSettingsValue = topicSettings;
  }
}
