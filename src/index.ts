export { PubSub } from "./pubsub.js";

export * as models from "./models/index.js";
export * as settings from "./settings/index.js";
export * as utils from "./utils/index.js";
export * as errors from "./errors/index.js";

export {
  BackoffFunction,
  backoffFunctionFromStr,
  DlqHandle,
  HandlerExecutionMode,
  MessageDeleteMode,
  IncomingMessage,
  Queue,
  QueueDlq,
  ResourceName,
  ResourceNamingOptions,
  ResourceType,
  SeparatorSymbol,
  SnsTopicAttribute,
  Topic,
} from "./models/index.js";
export type { BaseMessageHandler } from "./models/index.js";

export { AwsSettings, QueueSettings, TopicSettings } from "./settings/index.js";

export { newSdkConfig, newSdkConfigFromEnv, getVar, parseIntStrict } from "./utils/index.js";
export type { SdkConfig } from "./utils/index.js";

export {
  HandlerError,
  HandlerErrorKind,
  PubSubError,
  PubSubErrorKind,
  ResourceErrors,
  ResourceErrorsKind,
  ResourceNameError,
  ResourceNameErrorKind,
} from "./errors/index.js";

export { CancellationToken } from "./cancellation.js";
export {
  type Logger,
  type LogFields,
  ConsoleLogger,
  NoopLogger,
  setLogger,
  getLogger,
} from "./logger.js";
