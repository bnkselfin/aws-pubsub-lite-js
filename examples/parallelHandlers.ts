import "dotenv/config";
import { setTimeout as sleep } from "node:timers/promises";

import {
  AwsSettings,
  type BaseMessageHandler,
  CancellationToken,
  ConsoleLogger,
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

class SlowHandler implements BaseMessageHandler {
  constructor(
    private readonly name: string,
    private readonly delayMs: number,
  ) {}

  handlerName(): string {
    return this.name;
  }

  async handle(_message: IncomingMessage): Promise<void> {
    const started = Date.now();
    await sleep(this.delayMs);
    console.log(`[${this.name}] done in ${Date.now() - started}ms`);
  }
}

async function main(): Promise<void> {
  setLogger(new ConsoleLogger("info"));

  const mode =
    process.env.HANDLER_MODE === "parallel"
      ? HandlerExecutionMode.Parallel
      : HandlerExecutionMode.Sequential;
  console.log(`Running with mode: ${mode}`);

  const awsSettings = AwsSettings.fromEnv();
  const queueSettings = QueueSettings.fromEnv();
  const awsConfig = newSdkConfig(awsSettings);

  const pubsub = await PubSub.create(queueSettings, null, awsConfig);

  const naming = () =>
    ResourceNamingOptions.new(
      "examples",
      "parallel",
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

  await pubsub.publish(topic.name(), "trigger");
  console.log("Published 1 message");

  const cancel = new CancellationToken();
  setTimeout(() => cancel.cancel(), 20_000);

  const handlers: BaseMessageHandler[] = [
    new SlowHandler("Slow-A", 200),
    new SlowHandler("Slow-B", 200),
    new SlowHandler("Slow-C", 200),
  ];

  await pubsub.subscribe(
    queue.name(),
    handlers,
    mode,
    MessageDeleteMode.DeleteAllCalled,
    cancel,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
