import { getVar } from "../utils/variableUtil.js";

export class AwsSettings {
  readonly region: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;

  constructor(region: string, accessKeyId: string, secretAccessKey: string) {
    this.region = region;
    this.accessKeyId = accessKeyId;
    this.secretAccessKey = secretAccessKey;
  }

  static new(region: string, accessKeyId: string, secretAccessKey: string): AwsSettings {
    return new AwsSettings(region, accessKeyId, secretAccessKey);
  }

  static fromEnv(): AwsSettings {
    const accessKeyId = getVar("PUBSUB_AWS_ACCESS_KEY_ID");
    const secretAccessKey = getVar("PUBSUB_AWS_SECRET_ACCESS_KEY");
    const region = getVar("PUBSUB_AWS_REGION");
    return new AwsSettings(region, accessKeyId, secretAccessKey);
  }

  toString(): string {
    return `AwsSettings { region: ${this.region}, access_key_id: [REDACTED], secret_access_key: [REDACTED] }`;
  }

  [Symbol.for("nodejs.util.inspect.custom")](): string {
    return this.toString();
  }
}
