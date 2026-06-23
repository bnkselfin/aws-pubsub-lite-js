export class CancellationToken {
  private readonly controller: AbortController;
  private resolveCancelled!: () => void;
  private readonly cancelledPromise: Promise<void>;

  constructor(controller?: AbortController) {
    this.controller = controller ?? new AbortController();
    this.cancelledPromise = new Promise<void>((resolve) => {
      this.resolveCancelled = resolve;
    });
    if (this.controller.signal.aborted) {
      this.resolveCancelled();
    } else {
      this.controller.signal.addEventListener(
        "abort",
        () => this.resolveCancelled(),
        { once: true },
      );
    }
  }

  cancel(): void {
    if (!this.controller.signal.aborted) {
      this.controller.abort();
    }
  }

  isCancelled(): boolean {
    return this.controller.signal.aborted;
  }

  cancelled(): Promise<void> {
    return this.cancelledPromise;
  }

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  clone(): CancellationToken {
    return this;
  }
}
