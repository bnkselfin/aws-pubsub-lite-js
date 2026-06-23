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
  handlerName(): string {
    return "SlowHandler";
  }

  async handle(_message: IncomingMessage): Promise<void> {
    console.log("[SlowHandler] starting (will take 5s)");
    await sleep(5000);
    console.log("[SlowHandler] done");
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
      "graceful",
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

  for (let i = 0; i < 5; i++) {
    await pubsub.publish(topic.name(), `msg-${i}`);
  }
  console.log("Published 5 messages. Press Ctrl-C to trigger graceful shutdown.");

  const cancel = new CancellationToken();

  process.once("SIGINT", () => {
    console.log("\nCtrl-C received. Cancelling subscription...");
    cancel.cancel();
  });

  const handlers: BaseMessageHandler[] = [new SlowHandler()];
  await pubsub.subscribe(
    queue.name(),
    handlers,
    HandlerExecutionMode.Sequential,
    MessageDeleteMode.DeleteAllHandled,
    cancel,
  );

  console.log("Subscribe loop ended cleanly. Exiting.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
