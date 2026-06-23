const U64_MAX = 18446744073709551615;

function saturatingMul(a: number, b: number): number {
  const product = a * b;
  if (!Number.isFinite(product) || product > U64_MAX) {
    return U64_MAX;
  }
  return product;
}

export class ExponentialBackoff {
  private current: number;
  private readonly base: number;
  private readonly factor: number;
  private remaining: number;

  constructor(baseMillis: number, take: number) {
    this.current = baseMillis;
    this.base = baseMillis;
    this.factor = 1;
    this.remaining = take;
  }

  next(): number | null {
    if (this.remaining <= 0) {
      return null;
    }
    this.remaining -= 1;
    const duration = saturatingMul(this.current, this.factor);
    this.current = saturatingMul(this.current, this.base);
    return duration;
  }
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function abortError(): Error {
  const err = new Error("The operation was aborted");
  err.name = "AbortError";
  return err;
}

export function isAbortError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === "AbortError" || err.name === "TimeoutError")
  );
}

export async function retry<T>(
  backoff: ExponentialBackoff,
  action: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  for (;;) {
    try {
      return await action();
    } catch (err) {
      if (isAbortError(err)) {
        throw err;
      }
      const delay = backoff.next();
      if (delay === null) {
        throw err;
      }
      await sleep(delay, signal);
    }
  }
}
