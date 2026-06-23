import { getVar, parseIntStrict } from "../utils/variableUtil.js";

export class QueueSettings {
  maxMessageCount: number;
  retryCount: number;
  retryIntervalMs: number;
  messageRetentionMs: number;
  waitTimeSeconds: number;
  visibilityTimeoutSecs: number;
  dlqMessageRetentionMs: number;

  constructor(
    maxMessageCount: number,
    retryCount: number,
    retryIntervalMs: number,
    messageRetentionMs: number,
    waitTimeSeconds: number,
    visibilityTimeoutSecs: number,
    dlqMessageRetentionMs: number,
  ) {
    this.maxMessageCount = maxMessageCount;
    this.retryCount = retryCount;
    this.retryIntervalMs = retryIntervalMs;
    this.messageRetentionMs = messageRetentionMs;
    this.waitTimeSeconds = waitTimeSeconds;
    this.visibilityTimeoutSecs = visibilityTimeoutSecs;
    this.dlqMessageRetentionMs = dlqMessageRetentionMs;
  }

  static new(
    maxMessageCount: number,
    retryCount: number,
    retryIntervalMs: number,
    messageRetentionMs: number,
    waitTimeSeconds: number,
    visibilityTimeoutSecs: number,
    dlqMessageRetentionMs: number,
  ): QueueSettings {
    return new QueueSettings(
      maxMessageCount,
      retryCount,
      retryIntervalMs,
      messageRetentionMs,
      waitTimeSeconds,
      visibilityTimeoutSecs,
      dlqMessageRetentionMs,
    );
  }

  static fromEnv(): QueueSettings {
    const messageRetentionMs = parseIntStrict(
      getVar("PUBSUB_QUEUE_MESSAGE_RETENTION_PERIOD_MS"),
      "PUBSUB_QUEUE_MESSAGE_RETENTION_PERIOD_MS",
    );
    const retryIntervalMs = parseIntStrict(
      getVar("PUBSUB_QUEUE_RETRY_INTERVAL_MS"),
      "PUBSUB_QUEUE_RETRY_INTERVAL_MS",
    );
    const maxMessageCount = parseIntStrict(
      getVar("PUBSUB_QUEUE_MAX_MESSAGE_COUNT"),
      "PUBSUB_QUEUE_MAX_MESSAGE_COUNT",
    );
    const retryCount = parseIntStrict(
      getVar("PUBSUB_QUEUE_RETRY_COUNT"),
      "PUBSUB_QUEUE_RETRY_COUNT",
    );
    const waitTimeSeconds = parseIntStrict(
      getVar("PUBSUB_QUEUE_WAIT_TIME_SECONDS"),
      "PUBSUB_QUEUE_WAIT_TIME_SECONDS",
    );
    const visibilityTimeoutSecs = parseIntStrict(
      getVar("PUBSUB_QUEUE_VISIBILITY_TIMEOUT_SECS"),
      "PUBSUB_QUEUE_VISIBILITY_TIMEOUT_SECS",
    );
    const dlqMessageRetentionMs = parseIntStrict(
      getVar("PUBSUB_QUEUE_DLQ_MESSAGE_RETENTION_PERIOD_MS"),
      "PUBSUB_QUEUE_DLQ_MESSAGE_RETENTION_PERIOD_MS",
    );

    return new QueueSettings(
      maxMessageCount,
      retryCount,
      retryIntervalMs,
      messageRetentionMs,
      waitTimeSeconds,
      visibilityTimeoutSecs,
      dlqMessageRetentionMs,
    );
  }

  clone(): QueueSettings {
    return new QueueSettings(
      this.maxMessageCount,
      this.retryCount,
      this.retryIntervalMs,
      this.messageRetentionMs,
      this.waitTimeSeconds,
      this.visibilityTimeoutSecs,
      this.dlqMessageRetentionMs,
    );
  }
}
