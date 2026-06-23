import type { HandlerError } from "../errors/handlerError.js";
import type { IncomingMessage } from "./incomingMessage.js";

export interface BaseMessageHandler {
  handlerName(): string;

  handle(message: IncomingMessage): Promise<void>;
}
