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

const PEEK_BATCH = 10;
const PEEK_VISIBILITY_SECS = 30;
const MAX_RECEIVE_COUNT = 3;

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
  await pubsub.addQueue(
    ResourceName.new("queue", ResourceType.Queue, naming()),
    topic.arn(),
    QueueDlq.new(dlq.arn(), MAX_RECEIVE_COUNT),
  );

  console.log(`DLQ URL: ${dlq.url()}`);
  console.log();
  console.log(
    `Peeking up to ${PEEK_BATCH} messages (visibility window: ${PEEK_VISIBILITY_SECS}s)...`,
  );

  const messages = await pubsub.peekDlq(dlq.url(), PEEK_BATCH, PEEK_VISIBILITY_SECS);

  if (messages.length === 0) {
    console.log("DLQ is empty.");
    return;
  }

  console.log(`Found ${messages.length} message(s):`);
  console.log();

  let deleted = 0;
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i]!;
    let preview: string;
    try {
      const env = JSON.parse(msg.body());
      preview = typeof env.Message === "string" ? env.Message : "<no Message field>";
    } catch {
      preview = `<non-JSON body, len=${Buffer.byteLength(msg.body(), "utf8")}>`;
    }
    console.log(`  [${i}] ${preview}`);

    if (preview.includes("fail-this")) {
      console.log("       -> deleting (matched 'fail-this')");
      await pubsub.deleteDlqMessage(dlq.url(), msg.receiptHandle());
      deleted += 1;
    }
  }

  console.log();
  console.log(`Deleted ${deleted} message(s) from the DLQ.`);
  if (deleted < messages.length) {
    const remaining = messages.length - deleted;
    console.log(
      `${remaining} message(s) left visible after the ${PEEK_VISIBILITY_SECS}s window expires.`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
