export class QueueDlq {
  readonly arn: string;
  readonly maxReceiveCount: number;

  constructor(arn: string, maxReceiveCount: number) {
    this.arn = arn;
    this.maxReceiveCount = maxReceiveCount;
  }

  static new(arn: string, maxReceiveCount: number): QueueDlq {
    return new QueueDlq(arn, maxReceiveCount);
  }

  queueDlqJson(): string {
    return JSON.stringify({
      deadLetterTargetArn: this.arn,
      maxReceiveCount: this.maxReceiveCount.toString(),
    });
  }
}
