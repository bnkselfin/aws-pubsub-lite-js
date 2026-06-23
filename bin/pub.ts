import "dotenv/config";
import { createInterface } from "node:readline";

import {
  AwsSettings,
  ConsoleLogger,
  newSdkConfig,
  PubSub,
  ResourceName,
  ResourceNamingOptions,
  ResourceType,
  SeparatorSymbol,
  setLogger,
} from "../src/index.js";

async function main(): Promise<void> {
  setLogger(new ConsoleLogger("info"));

  const awsSettings = AwsSettings.fromEnv();
  const awsConfig = newSdkConfig(awsSettings);

  const pubsub = await PubSub.create(null, null, awsConfig);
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

  const rl = createInterface({ input: process.stdin });
  for await (const line of rl) {
    await pubsub.publish(topic.name(), line.trim());
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
