import "dotenv/config";
import { writeFile } from "node:fs/promises";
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

class PrintHandler implements BaseMessageHandler {
  handlerName(): string {
    return "PrintHandler";
  }

  async handle(message: IncomingMessage): Promise<void> {
    const bodyObj = JSON.parse(message.body());
    const text = String(bodyObj.Message).replace(/"/g, "");
    await sleep(2000);
    console.log(text.trim());
  }
}

class FileHandler implements BaseMessageHandler {
  handlerName(): string {
    return "FileHandler";
  }

  async handle(message: IncomingMessage): Promise<void> {
    const bodyObj = JSON.parse(message.body());
    const text = String(bodyObj.Message).replace(/"/g, "");
    await writeFile("./main.txt", text.trim());
  }
}

async function main(): Promise<void> {
  setLogger(new ConsoleLogger("info"));

  const awsSettings = AwsSettings.fromEnv();
  const queueSettings = QueueSettings.fromEnv();
  const awsConfig = newSdkConfig(awsSettings);

  const pubsub = await PubSub.create(queueSettings, null, awsConfig);
  const topic = await pubsub.addTopic(
    ResourceName.new(
      "test",
      ResourceType.Topic,
      ResourceNamingOptions.new(
        "v1",
        "topic",
        SeparatorSymbol.Hyphen,
        SeparatorSymbol.Underscore,
      ),
    ),
  );

  const queue = await pubsub.addQueue(
    ResourceName.new(
      "test",
      ResourceType.Queue,
      ResourceNamingOptions.new(
        "v1",
        "queue",
        SeparatorSymbol.Hyphen,
        SeparatorSymbol.Underscore,
      ),
    ),
    topic.arn(),
    null,
  );

  const handlers: BaseMessageHandler[] = [new PrintHandler(), new FileHandler()];
  const cancellation = new CancellationToken();

  await pubsub.subscribe(
    queue.name(),
    handlers,
    HandlerExecutionMode.Parallel,
    MessageDeleteMode.DeleteAllCalled,
    cancellation,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
