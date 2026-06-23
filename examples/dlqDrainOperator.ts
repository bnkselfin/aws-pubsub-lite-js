import "dotenv/config";

import {
  AwsSettings,
  ConsoleLogger,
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
const MAX_DRAIN_PER_RUN = 1000;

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

  console.log(`DLQ URL:        ${dlq.url()}`);
  console.log(`Target queue:   ${queue.url()}`);
  console.log(`Max per run:    ${MAX_DRAIN_PER_RUN}`);
  console.log();

  const drained = await pubsub.drainDlq(dlq.url(), queue.url(), MAX_DRAIN_PER_RUN);
  console.log(`Drained ${drained} message(s) from DLQ -> main queue.`);

  if (drained > 0) {
    console.log();
    console.log(
      "Next: run a subscriber against the main queue to consume the drained messages.",
    );
    console.log("If your handler is fixed, they should process successfully this time.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
