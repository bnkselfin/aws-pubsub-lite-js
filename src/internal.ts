export function byteLen(s: string): number {
  return Buffer.byteLength(s, "utf8");
}

export function displaySource(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }
  return String(err);
}
