# aws-pubsub-lite-js

A small TypeScript library that puts AWS SNS and SQS behind one simple pub/sub
API. This is a 1:1 port of the Rust crate
[`aws-pubsub-lite`](../aws-pubsub-lite) — same model, same resource lifecycle,
same delete and execution semantics, ported to Node.js on top of the AWS SDK
for JavaScript v3.

Topics are SNS. Queues are SQS. Dead-letter queues are SQS queues wired with a
redrive policy. One class, `PubSub`, creates these resources and handles
publishing and consuming for you.

## What you get

- Creates topics, queues and DLQs for you. It is safe to run on every start.
- Many queues can listen to one topic.
- DLQ support, with helpers to peek, drain and delete messages.
- Long polling with retries.
- Your own message handlers through the `BaseMessageHandler` interface.
- Clean shutdown with a `CancellationToken`.
- Typed errors and pluggable structured logging.

## Install

```bash
npm install github.com/bnkselfin/aws-pubsub-lite-js
# peer runtime deps are the AWS SDK v3 SNS and SQS clients (installed automatically)
```

Requires Node.js 18+ (uses the global `AbortController`/`AbortSignal`).

## Configuration

Settings are read from environment variables. The easiest way is a `.env` file
loaded with `dotenv`. Every variable starts with `PUBSUB_`.

```
PUBSUB_AWS_ACCESS_KEY_ID=...
PUBSUB_AWS_SECRET_ACCESS_KEY=...
PUBSUB_AWS_REGION=eu-north-1

PUBSUB_QUEUE_MAX_MESSAGE_COUNT=1
PUBSUB_QUEUE_RETRY_COUNT=15
PUBSUB_QUEUE_RETRY_INTERVAL_MS=2000
PUBSUB_QUEUE_MESSAGE_RETENTION_PERIOD_MS=600000
PUBSUB_QUEUE_DLQ_MESSAGE_RETENTION_PERIOD_MS=1209600000
PUBSUB_QUEUE_WAIT_TIME_SECONDS=20
PUBSUB_QUEUE_VISIBILITY_TIMEOUT_SECS=60
```

Topic delivery settings are optional. If you need them:

```
PUBSUB_TOPIC_MIN_DELAY_TARGET_SECS=5
PUBSUB_TOPIC_MAX_DELAY_TARGET_SECS=60
PUBSUB_TOPIC_NUM_RETRIES=3
PUBSUB_TOPIC_NUM_MAX_DELAY_RETRIES=0
PUBSUB_TOPIC_NUM_NO_DELAY_RETRIES=0
PUBSUB_TOPIC_NUM_MIN_DELAY_RETRIES=0
PUBSUB_TOPIC_BACKOFF_FUNCTION=linear
```

Keep `.env` out of git. Never commit real AWS keys.

## Publish

See the `examples/` folder for full programs. A small publisher looks like this:

```ts
import {
  PubSub,
  AwsSettings,
  newSdkConfig,
  ResourceName,
  ResourceType,
  ResourceNamingOptions,
} from "aws-pubsub-lite-js";
import "dotenv/config";

const aws = AwsSettings.fromEnv();
const cfg = newSdkConfig(aws);
const ps = await PubSub.create(null, null, cfg);

const topic = await ps.addTopic(
  ResourceName.new("orders", ResourceType.Topic, ResourceNamingOptions.new()),
);

await ps.publish(topic.name(), "hello");
```

## Subscribe

Implement the `BaseMessageHandler` interface and hand a list of handlers to
`subscribe`. Throw `HandlerError.processingMessage(...)` for real failures and
`HandlerError.processedAlready(...)` for detected duplicates.

```ts
import {
  PubSub,
  AwsSettings,
  QueueSettings,
  newSdkConfig,
  ResourceName,
  ResourceType,
  ResourceNamingOptions,
  HandlerExecutionMode,
  MessageDeleteMode,
  CancellationToken,
  type BaseMessageHandler,
  type IncomingMessage,
} from "aws-pubsub-lite-js";
import "dotenv/config";

class PrintHandler implements BaseMessageHandler {
  handlerName() {
    return "PrintHandler";
  }
  async handle(message: IncomingMessage) {
    const { Message } = JSON.parse(message.body());
    console.log(Message);
  }
}

const cfg = newSdkConfig(AwsSettings.fromEnv());
const ps = await PubSub.create(QueueSettings.fromEnv(), null, cfg);

const topic = await ps.addTopic(
  ResourceName.new("orders", ResourceType.Topic, ResourceNamingOptions.new()),
);
const queue = await ps.addQueue(
  ResourceName.new("orders", ResourceType.Queue, ResourceNamingOptions.new()),
  topic.arn(),
  null,
);

const cancel = new CancellationToken();
process.once("SIGINT", () => cancel.cancel());

await ps.subscribe(
  queue.name(),
  [new PrintHandler()],
  HandlerExecutionMode.Parallel,
  MessageDeleteMode.DeleteAllCalled,
  cancel,
);
```

## Logging

Like the Rust crate's use of `tracing`, the library is silent until you install
a logger:

```ts
import { setLogger, ConsoleLogger } from "aws-pubsub-lite-js";

setLogger(new ConsoleLogger("info")); // "debug" | "info" | "warn" | "error"
```

Implement the `Logger` interface to forward records to pino, winston, etc.

## A note on DLQ size

For the DLQ to work, this must be true:

```
(PUBSUB_QUEUE_MESSAGE_RETENTION_PERIOD_MS / 1000) / PUBSUB_QUEUE_VISIBILITY_TIMEOUT_SECS >= maxReceiveCount
```

If not, messages can be dropped before AWS moves them to the DLQ. With the
defaults that is 600 / 60 = 10, so a maxReceiveCount up to 10 is fine.

## Mapping from the Rust crate

| Rust | TypeScript |
| --- | --- |
| `PubSub::new(qs, ts, cfg)` | `PubSub.create(qs, ts, cfg)` |
| `Arc<dyn BaseMessageHandler>` | `BaseMessageHandler` (interface) |
| `trait` method `handler_name` / `handle` | `handlerName()` / `handle()` |
| `ResourceName::new(...)` | `ResourceName.new(...)` |
| `Option<T>` arguments | `T \| null` (or omitted) |
| snake_case methods (`add_topic`) | camelCase (`addTopic`) |
| `tokio_util::sync::CancellationToken` | `CancellationToken` |
| `tracing` | `Logger` / `setLogger` |
| `tokio-retry` `ExponentialBackoff` | `ExponentialBackoff` (identical sequence) |
| `thiserror` enums | error classes with a `kind` discriminant |

The enum-style errors (`PubSubError`, `HandlerError`, `ResourceErrors`,
`ResourceNameError`) carry a `kind` field plus the same contextual data the Rust
variants did, and their `.message` strings match the Rust `Display` output.

### Behavioral differences worth knowing

- **Handler cancellation.** Rust aborts in-flight handler tasks via
  `JoinSet::shutdown`. JavaScript cannot forcibly abort a running promise, so on
  cancellation the consume loop stops awaiting handlers and skips the message
  delete (the message redelivers after its visibility timeout). In-flight AWS
  receive calls *are* aborted promptly via `AbortSignal`.
- **Retry backoff.** `ExponentialBackoff` reproduces `tokio-retry`'s
  `from_millis(base)` sequence exactly: emitted delays are `base^1, base^2,
  base^3, …` ms (saturating). Very large delays are clamped by the host timer.

## License

MIT. See the LICENSE file.
