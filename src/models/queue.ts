import type { ResourceName } from "./resourceName.js";
import { ResourceType } from "./resourceTypes.js";

export class Queue {
  private readonly _name: string;
  private readonly _arn: string;
  private readonly _url: string;
  private readonly _snsArn: string;
  private subscribed = false;

  constructor(queueName: ResourceName, arn: string, url: string, snsArn: string) {
    queueName.validateResourceType(ResourceType.Queue);
    this._name = queueName.toString();
    this._arn = arn;
    this._url = url;
    this._snsArn = snsArn;
  }

  name(): string {
    return this._name;
  }

  arn(): string {
    return this._arn;
  }

  url(): string {
    return this._url;
  }

  snsArn(): string {
    return this._snsArn;
  }

  isSubscribed(): boolean {
    return this.subscribed;
  }

  trySubscribe(): boolean {
    if (this.subscribed) {
      return false;
    }
    this.subscribed = true;
    return true;
  }

  unsubscribe(): void {
    this.subscribed = false;
  }
}
