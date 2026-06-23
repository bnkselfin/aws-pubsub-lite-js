import type { AwsSettings } from "../settings/awsSettings.js";

export interface SdkConfig {
  region?: string;
  credentials?: {
    accessKeyId: string;
    secretAccessKey: string;
    sessionToken?: string;
  };
  [key: string]: unknown;
}

export function newSdkConfig(awsSettings: AwsSettings): SdkConfig {
  return {
    region: awsSettings.region,
    credentials: {
      accessKeyId: awsSettings.accessKeyId,
      secretAccessKey: awsSettings.secretAccessKey,
    },
  };
}

export function newSdkConfigFromEnv(): SdkConfig {
  return {};
}
