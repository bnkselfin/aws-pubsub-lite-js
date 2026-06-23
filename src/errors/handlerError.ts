import { byteLen, displaySource } from "../internal.js";

export enum HandlerErrorKind {
  ProcessingMessage = "ProcessingMessage",
  ProcessedAlready = "ProcessedAlready",
}

export class HandlerError extends Error {
  readonly kind: HandlerErrorKind;
  readonly payload: string;
  readonly handler: string;
  readonly source?: unknown;

  private constructor(
    kind: HandlerErrorKind,
    message: string,
    payload: string,
    handler: string,
    source?: unknown,
  ) {
    super(message);
    this.name = "HandlerError";
    this.kind = kind;
    this.payload = payload;
    this.handler = handler;
    this.source = source;
    Object.setPrototypeOf(this, HandlerError.prototype);
  }

  static processingMessage(args: {
    message: string;
    handler: string;
    source: unknown;
  }): HandlerError {
    return new HandlerError(
      HandlerErrorKind.ProcessingMessage,
      `Error processing message (len=${byteLen(args.message)}) in handler '${args.handler}': ${displaySource(args.source)}`,
      args.message,
      args.handler,
      args.source,
    );
  }

  static processedAlready(args: {
    message: string;
    handler: string;
  }): HandlerError {
    return new HandlerError(
      HandlerErrorKind.ProcessedAlready,
      `Message (len=${byteLen(args.message)}) has already been processed by handler '${args.handler}'`,
      args.message,
      args.handler,
    );
  }
}
