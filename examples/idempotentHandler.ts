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
  QueueSettings,
  ResourceName,
  ResourceNamingOptions,
  ResourceType,
  SeparatorSymbol,
  setLogger,
} from "../src/index.js";

class DedupHandler implements BaseMessageHandler {
  private readonly seen = new Set<string>();

  handlerName(): string {
    return "DedupHandler";
  }

  async handle(message: IncomingMessage): Promise<void> {
    let envelope: Record<string, unknown>;
    try {
      envelope = JSON.parse(message.body());
    } catch (e) {
      throw HandlerError.processingMessage({
        message: "malformed envelope",
        handler: "DedupHandler",
        source: e,
      });
    }
    const innerStr = typeof envelope["Message"] === "string" ? (envelope["Message"] as string) : "";

    let inner: Record<string, unknown>;
    try {
      inner = JSON.parse(innerStr);
    } catch (e) {
      throw HandlerError.processingMessage({
        message: "inner payload not JSON",
        handler: "DedupHandler",
        source: e,
      });
    }

    const id = typeof inner["id"] === "string" ? (inner["id"] as string) : "";
    if (id.length === 0) {
      throw HandlerError.processingMessage({
        message: "missing 'id' field",
        handler: "DedupHandler",
        source: new Error("missing id"),
      });
    }

    if (this.seen.has(id)) {
      throw HandlerError.processedAlready({
        message: `id=${id}`,
        handler: "DedupHandler",
      });
    }
    this.seen.add(id);

    console.log(`[OK] first-time processing: id=${id}`);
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
      "idempotent",
      SeparatorSymbol.Hyphen,
      SeparatorSymbol.Underscore,
    );

  const topic = await pubsub.addTopic(
    ResourceName.new("topic", ResourceType.Topic, naming()),
  );
  const queue = await pubsub.addQueue(
    ResourceName.new("queue", ResourceType.Queue, naming()),
    topic.arn(),
    null,
  );

  const payloads = [
    '{"id":"order-42","amount":100}',
    '{"id":"order-43","amount":200}',
    '{"id":"order-42","amount":100}',
  ];
  for (const p of payloads) {
    await pubsub.publish(topic.name(), p);
  }
  console.log("Published 3 messages (2 unique, 1 duplicate)");

  const cancel = new CancellationToken();
  setTimeout(() => cancel.cancel(), 45_000);

  const handlers: BaseMessageHandler[] = [new DedupHandler()];
  await pubsub.subscribe(
    queue.name(),
    handlers,
    HandlerExecutionMode.Sequential,
    MessageDeleteMode.DeleteAllHandled,
    cancel,
  );

  console.log("Subscribe loop ended. The duplicate message should have produced a WARN log.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
