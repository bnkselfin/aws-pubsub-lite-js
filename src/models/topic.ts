import type { ResourceName } from "./resourceName.js";
import { ResourceType } from "./resourceTypes.js";

export class Topic {
  private readonly _name: string;
  private readonly _arn: string;

  constructor(topicName: ResourceName, arn: string) {
    topicName.validateResourceType(ResourceType.Topic);
    this._name = topicName.toString();
    this._arn = arn;
  }

  name(): string {
    return this._name;
  }

  arn(): string {
    return this._arn;
  }
}
