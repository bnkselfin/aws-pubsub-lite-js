export type LogFields = Record<string, unknown>;

export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
}

export class NoopLogger implements Logger {
  debug(): void {}
  info(): void {}
  warn(): void {}
  error(): void {}
}

export class ConsoleLogger implements Logger {
  constructor(private readonly minLevel: "debug" | "info" | "warn" | "error" = "info") {}

  private static readonly order = { debug: 10, info: 20, warn: 30, error: 40 } as const;

  private enabled(level: "debug" | "info" | "warn" | "error"): boolean {
    return ConsoleLogger.order[level] >= ConsoleLogger.order[this.minLevel];
  }

  private write(
    level: "debug" | "info" | "warn" | "error",
    message: string,
    fields?: LogFields,
  ): void {
    if (!this.enabled(level)) return;
    const suffix =
      fields && Object.keys(fields).length > 0 ? " " + JSON.stringify(fields) : "";
    const line = `[${level.toUpperCase()}] ${message}${suffix}`;
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  }

  debug(message: string, fields?: LogFields): void {
    this.write("debug", message, fields);
  }
  info(message: string, fields?: LogFields): void {
    this.write("info", message, fields);
  }
  warn(message: string, fields?: LogFields): void {
    this.write("warn", message, fields);
  }
  error(message: string, fields?: LogFields): void {
    this.write("error", message, fields);
  }
}

let current: Logger = new NoopLogger();

export function setLogger(logger: Logger): void {
  current = logger;
}

export function getLogger(): Logger {
  return current;
}
