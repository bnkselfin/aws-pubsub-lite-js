import { byteLen, displaySource } from "../internal.js";
import type { ResourceErrors } from "./resourceErrors.js";

export enum PubSubErrorKind {
  TopicNotExists = "TopicNotExists",
  QueueNotExists = "QueueNotExists",
  PollingQueue = "PollingQueue",
  Resource = "Resource",
  SNSTopicCreation = "SNSTopicCreation",
  GettingSNSTopicArn = "GettingSNSTopicArn",
  SQSQueueCreation = "SQSQueueCreation",
  DlqQueueCreation = "DlqQueueCreation",
  GettingSQSQueueUrl = "GettingSQSQueueUrl",
  GettingQueueAttributes = "GettingQueueAttributes",
  SettingQueueAttributes = "SettingQueueAttributes",
  NoQueueAttributes = "NoQueueAttributes",
  QueueArnNotFound = "QueueArnNotFound",
  EmptyMessage = "EmptyMessage",
  PublishMessage = "PublishMessage",
  QueueAlreadySubscribed = "QueueAlreadySubscribed",
  SubscribingQueue = "SubscribingQueue",
  ListingSubscriptions = "ListingSubscriptions",
  DeleteMessage = "DeleteMessage",
  DeleteDlqMessage = "DeleteDlqMessage",
  ReceivingMessage = "ReceivingMessage",
  SendingToQueue = "SendingToQueue",
  UnexpectedCompletion = "UnexpectedCompletion",
  QueueSettings = "QueueSettings",
  LockPoisoned = "LockPoisoned",
  SettingTopicAttributes = "SettingTopicAttributes",
}

export class PubSubError extends Error {
  readonly kind: PubSubErrorKind;
  readonly source?: unknown;
  readonly context: Readonly<Record<string, unknown>>;

  private constructor(
    kind: PubSubErrorKind,
    message: string,
    context: Record<string, unknown> = {},
    source?: unknown,
  ) {
    super(message);
    this.name = "PubSubError";
    this.kind = kind;
    this.context = context;
    this.source = source;
    Object.setPrototypeOf(this, PubSubError.prototype);
  }

  static topicNotExists(topic: string): PubSubError {
    return new PubSubError(
      PubSubErrorKind.TopicNotExists,
      `Topic '${topic}' not exists`,
      { topic },
    );
  }

  static queueNotExists(queue: string): PubSubError {
    return new PubSubError(
      PubSubErrorKind.QueueNotExists,
      `Queue '${queue}' not exists`,
      { queue },
    );
  }

  static pollingQueue(queue: string, source: unknown): PubSubError {
    return new PubSubError(
      PubSubErrorKind.PollingQueue,
      `Error polling queue '${queue}': ${displaySource(source)}`,
      { queue },
      source,
    );
  }

  static resource(source: ResourceErrors): PubSubError {
    return new PubSubError(PubSubErrorKind.Resource, source.message, {}, source);
  }

  static snsTopicCreation(topic: string, source: unknown): PubSubError {
    return new PubSubError(
      PubSubErrorKind.SNSTopicCreation,
      `Error creating sns topic '${topic}': ${displaySource(source)}`,
      { topic },
      source,
    );
  }

  static gettingSNSTopicArn(topic: string): PubSubError {
    return new PubSubError(
      PubSubErrorKind.GettingSNSTopicArn,
      `Error getting SNS topic '${topic}' arn`,
      { topic },
    );
  }

  static sqsQueueCreation(snsArn: string, queue: string, source: unknown): PubSubError {
    return new PubSubError(
      PubSubErrorKind.SQSQueueCreation,
      `Error creating sqs queue '${queue}' for sns topic(arn) '${snsArn}': ${displaySource(source)}`,
      { snsArn, queue },
      source,
    );
  }

  static dlqQueueCreation(queue: string, source: unknown): PubSubError {
    return new PubSubError(
      PubSubErrorKind.DlqQueueCreation,
      `Error creating DLQ '${queue}': ${displaySource(source)}`,
      { queue },
      source,
    );
  }

  static gettingSQSQueueUrl(queue: string): PubSubError {
    return new PubSubError(
      PubSubErrorKind.GettingSQSQueueUrl,
      `Error getting SQS queue '${queue}' url`,
      { queue },
    );
  }

  static gettingQueueAttributes(
    queue: string,
    attribute: string,
    source: unknown,
  ): PubSubError {
    return new PubSubError(
      PubSubErrorKind.GettingQueueAttributes,
      `Error getting attribute '${attribute}' of SQS queue '${queue}': ${displaySource(source)}`,
      { queue, attribute },
      source,
    );
  }

  static settingQueueAttributes(
    queueArn: string,
    attribute: string,
    source: unknown,
  ): PubSubError {
    return new PubSubError(
      PubSubErrorKind.SettingQueueAttributes,
      `Error setting attribute '${attribute}' of SQS queue '${queueArn}': ${displaySource(source)}`,
      { queueArn, attribute },
      source,
    );
  }

  static noQueueAttributes(queue: string): PubSubError {
    return new PubSubError(
      PubSubErrorKind.NoQueueAttributes,
      `No attributes found for SQS queue '${queue}'`,
      { queue },
    );
  }

  static queueArnNotFound(queue: string): PubSubError {
    return new PubSubError(
      PubSubErrorKind.QueueArnNotFound,
      `Arn was not found for SQS queue '${queue}'`,
      { queue },
    );
  }

  static emptyMessage(): PubSubError {
    return new PubSubError(PubSubErrorKind.EmptyMessage, "Empty message");
  }

  static publishMessage(topic: string, message: string, source: unknown): PubSubError {
    return new PubSubError(
      PubSubErrorKind.PublishMessage,
      `Error pushing message (len=${byteLen(message)}) to topic '${topic}': ${displaySource(source)}`,
      { topic, message },
      source,
    );
  }

  static queueAlreadySubscribed(queue: string): PubSubError {
    return new PubSubError(
      PubSubErrorKind.QueueAlreadySubscribed,
      `Queue '${queue}' already subscribed`,
      { queue },
    );
  }

  static subscribingQueue(
    topic: string,
    queueArn: string,
    source: unknown,
  ): PubSubError {
    return new PubSubError(
      PubSubErrorKind.SubscribingQueue,
      `Error subscribing queue(arn) '${queueArn}' to topic '${topic}': ${displaySource(source)}`,
      { topic, queueArn },
      source,
    );
  }

  static listingSubscriptions(topic: string, source: unknown): PubSubError {
    return new PubSubError(
      PubSubErrorKind.ListingSubscriptions,
      `Error listing subscriptions for SNS topic '${topic}': ${displaySource(source)}`,
      { topic },
      source,
    );
  }

  static deleteMessage(
    message: string,
    queueUrl: string,
    source: unknown,
  ): PubSubError {
    return new PubSubError(
      PubSubErrorKind.DeleteMessage,
      `Error deleting message (len=${byteLen(message)}) in queue(url) '${queueUrl}'`,
      { message, queueUrl },
      source,
    );
  }

  static deleteDlqMessage(queueUrl: string, source: unknown): PubSubError {
    return new PubSubError(
      PubSubErrorKind.DeleteDlqMessage,
      `Error deleting DLQ message in queue(url) '${queueUrl}': ${displaySource(source)}`,
      { queueUrl },
      source,
    );
  }

  static receivingMessage(queueUrl: string, source: unknown): PubSubError {
    return new PubSubError(
      PubSubErrorKind.ReceivingMessage,
      `Error receiving from queue(url) '${queueUrl}': ${displaySource(source)}`,
      { queueUrl },
      source,
    );
  }

  static sendingToQueue(queueUrl: string, source: unknown): PubSubError {
    return new PubSubError(
      PubSubErrorKind.SendingToQueue,
      `Error sending message to queue(url) '${queueUrl}': ${displaySource(source)}`,
      { queueUrl },
      source,
    );
  }

  static unexpectedCompletion(queue: string): PubSubError {
    return new PubSubError(
      PubSubErrorKind.UnexpectedCompletion,
      `Poll stream for queue '${queue}' completed unexpectedly`,
      { queue },
    );
  }

  static queueSettings(context: string): PubSubError {
    return new PubSubError(
      PubSubErrorKind.QueueSettings,
      `Queue settings are not set (required for ${context})`,
      { context },
    );
  }

  static lockPoisoned(resource: string): PubSubError {
    return new PubSubError(
      PubSubErrorKind.LockPoisoned,
      `Lock for '${resource}' is poisoned`,
      { resource },
    );
  }

  static settingTopicAttributes(
    topicArn: string,
    attribute: string,
    source: unknown,
  ): PubSubError {
    return new PubSubError(
      PubSubErrorKind.SettingTopicAttributes,
      `Error setting attribute '${attribute}' of SNS topic '${topicArn}': ${displaySource(source)}`,
      { topicArn, attribute },
      source,
    );
  }
}
