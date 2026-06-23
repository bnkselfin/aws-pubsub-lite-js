import "dotenv/config";

import {
  AwsSettings,
  type BaseMessageHandler,
  CancellationToken,
  ConsoleLogger,
  HandlerError,
  HandlerExecutionMode,
  type IncomingMessage,
  MessageDeleteMode,
  newSdkConfig,
  PubSub,
  QueueDlq,
  QueueSettings,
  ResourceName,
  ResourceNamingOptions,
  ResourceType,
  SeparatorSymbol,
  setLogger,
} from "../src/index.js";

const MAX_RECEIVE_COUNT = 3;

class FailingHandler implements BaseMessageHandler {
  handlerName(): string {
    return "FailingHandler";
  }

  async handle(message: IncomingMessage): Promise<void> {
    let envelope: Record<string, unknown>;
    try {
      envelope = JSON.parse(message.body());
    } catch (e) {
      throw HandlerError.processingMessage({
        message: "malformed envelope",
        handler: "FailingHandler",
        source: e,
      });
    }
    const inner = typeof envelope["Message"] === "string" ? (envelope["Message"] as string) : "";

    if (inner.includes("fail")) {
      throw HandlerError.processingMessage({
        message: `intentionally failing on '${inner}'`,
        handler: "FailingHandler",
        source: new Error("intentional failure"),
      });
    }

    console.log(`[OK] processed: ${inner}`);
  }
}

async function main(): Promise<void> {
  setLogger(new ConsoleLogger("info"));

  const awsSettings = AwsSettings.fromEnv();
  const queueSettings = QueueSettings.fromEnv();
  const awsConfig = newSdkConfig(awsSettings);

  const pubsub = await PubSub.create(queueSettings, null, awsConfig);

  const naming = () =>
    ResourceNamingOptions.new(
      "examples",
      "dlq-wired",
      SeparatorSymbol.Hyphen,
      SeparatorSymbol.Underscore,
    );

  const topic = await pubsub.addTopic(
    ResourceName.new("topic", ResourceType.Topic, naming()),
  );

  const dlq = await pubsub.addDlq(ResourceName.new("dlq", ResourceType.Queue, naming()));

  const queue = await pubsub.addQueue(
    ResourceName.new("queue", ResourceType.Queue, naming()),
    topic.arn(),
    QueueDlq.new(dlq.arn(), MAX_RECEIVE_COUNT),
  );

  console.log(`Topic ARN: ${topic.arn()}`);
  console.log(`Queue URL: ${queue.url()}`);
  console.log(`DLQ URL:   ${dlq.url()}`);

  for (const msg of ["hello-1", "hello-2", "fail-this", "hello-3", "fail-that"]) {
    await pubsub.publish(topic.name(), msg);
  }
  console.log("Published 5 messages (3 ok, 2 'fail-*')");

  const cancel = new CancellationToken();
  setTimeout(() => cancel.cancel(), 90_000);

  const handlers: BaseMessageHandler[] = [new FailingHandler()];
  await pubsub.subscribe(
    queue.name(),
    handlers,
    HandlerExecutionMode.Sequential,
    MessageDeleteMode.DeleteAllHandled,
    cancel,
  );

  console.log("Subscribe loop ended. Inspect DLQ depth:");
  console.log(
    `  aws sqs get-queue-attributes --queue-url ${dlq.url()} --attribute-names ApproximateNumberOfMessages`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
