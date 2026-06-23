import { DeleteMessageCommand, type SQSClient } from "@aws-sdk/client-sqs";
import { PubSubError } from "../errors/pubsubError.js";

export class IncomingMessage {
  private readonly _body: string;
  private readonly _receiptHandle: string;

  constructor(body: string, receiptHandle: string) {
    this._body = body;
    this._receiptHandle = receiptHandle;
  }

  body(): string {
    return this._body;
  }

  receiptHandle(): string {
    return this._receiptHandle;
  }

  async delete(client: SQSClient, queueUrl: string): Promise<void> {
    try {
      await client.send(
        new DeleteMessageCommand({
          QueueUrl: queueUrl,
          ReceiptHandle: this._receiptHandle,
        }),
      );
    } catch (e) {
      throw PubSubError.deleteMessage(this._body, queueUrl, e);
    }
  }
}
