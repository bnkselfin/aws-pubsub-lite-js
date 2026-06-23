import type { ResourceName } from "./resourceName.js";
import { ResourceType } from "./resourceTypes.js";

export class DlqHandle {
  private readonly _name: string;
  private readonly _url: string;
  private readonly _arn: string;

  constructor(queueName: ResourceName, url: string, arn: string) {
    queueName.validateResourceType(ResourceType.Queue);
    this._name = queueName.toString();
    this._url = url;
    this._arn = arn;
  }

  name(): string {
    return this._name;
  }

  url(): string {
    return this._url;
  }

  arn(): string {
    return this._arn;
  }
}
