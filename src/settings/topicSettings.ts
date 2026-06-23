import { BackoffFunction, backoffFunctionFromStr } from "../models/backoffFunction.js";
import { getVar, parseIntStrict } from "../utils/variableUtil.js";

export class TopicSettings {
  minDelayTargetSecs: number;
  maxDelayTargetSecs: number;
  numRetries: number;
  numMaxDelayRetries: number;
  numNoDelayRetries: number;
  numMinDelayRetries: number;
  backoffFunction: BackoffFunction;

  constructor(
    minDelayTargetSecs: number,
    maxDelayTargetSecs: number,
    numRetries: number,
    numMaxDelayRetries: number,
    numNoDelayRetries: number,
    numMinDelayRetries: number,
    backoffFunction: BackoffFunction,
  ) {
    this.minDelayTargetSecs = minDelayTargetSecs;
    this.maxDelayTargetSecs = maxDelayTargetSecs;
    this.numRetries = numRetries;
    this.numMaxDelayRetries = numMaxDelayRetries;
    this.numNoDelayRetries = numNoDelayRetries;
    this.numMinDelayRetries = numMinDelayRetries;
    this.backoffFunction = backoffFunction;
  }

  static new(
    minDelayTargetSecs: number,
    maxDelayTargetSecs: number,
    numRetries: number,
    numMaxDelayRetries: number,
    numNoDelayRetries: number,
    numMinDelayRetries: number,
    backoffFunction: BackoffFunction,
  ): TopicSettings {
    return new TopicSettings(
      minDelayTargetSecs,
      maxDelayTargetSecs,
      numRetries,
      numMaxDelayRetries,
      numNoDelayRetries,
      numMinDelayRetries,
      backoffFunction,
    );
  }

  static fromEnv(): TopicSettings {
    const minDelayTargetSecs = parseIntStrict(
      getVar("PUBSUB_TOPIC_MIN_DELAY_TARGET_SECS"),
      "PUBSUB_TOPIC_MIN_DELAY_TARGET_SECS",
    );
    const maxDelayTargetSecs = parseIntStrict(
      getVar("PUBSUB_TOPIC_MAX_DELAY_TARGET_SECS"),
      "PUBSUB_TOPIC_MAX_DELAY_TARGET_SECS",
    );
    const numRetries = parseIntStrict(
      getVar("PUBSUB_TOPIC_NUM_RETRIES"),
      "PUBSUB_TOPIC_NUM_RETRIES",
    );
    const numMaxDelayRetries = parseIntStrict(
      getVar("PUBSUB_TOPIC_NUM_MAX_DELAY_RETRIES"),
      "PUBSUB_TOPIC_NUM_MAX_DELAY_RETRIES",
    );
    const numNoDelayRetries = parseIntStrict(
      getVar("PUBSUB_TOPIC_NUM_NO_DELAY_RETRIES"),
      "PUBSUB_TOPIC_NUM_NO_DELAY_RETRIES",
    );
    const numMinDelayRetries = parseIntStrict(
      getVar("PUBSUB_TOPIC_NUM_MIN_DELAY_RETRIES"),
      "PUBSUB_TOPIC_NUM_MIN_DELAY_RETRIES",
    );
    const backoffFunction = backoffFunctionFromStr(getVar("PUBSUB_TOPIC_BACKOFF_FUNCTION"));

    return new TopicSettings(
      minDelayTargetSecs,
      maxDelayTargetSecs,
      numRetries,
      numMaxDelayRetries,
      numNoDelayRetries,
      numMinDelayRetries,
      backoffFunction,
    );
  }

  deliveryPolicyJson(): string {
    return JSON.stringify({
      http: {
        defaultHealthyRetryPolicy: {
          minDelayTarget: this.minDelayTargetSecs,
          maxDelayTarget: this.maxDelayTargetSecs,
          numRetries: this.numRetries,
          numMaxDelayRetries: this.numMaxDelayRetries,
          numMinDelayRetries: this.numMinDelayRetries,
          numNoDelayRetries: this.numNoDelayRetries,
          backoffFunction: this.backoffFunction,
        },
        disableSubscriptionOverrides: false,
      },
    });
  }

  clone(): TopicSettings {
    return new TopicSettings(
      this.minDelayTargetSecs,
      this.maxDelayTargetSecs,
      this.numRetries,
      this.numMaxDelayRetries,
      this.numNoDelayRetries,
      this.numMinDelayRetries,
      this.backoffFunction,
    );
  }
}
