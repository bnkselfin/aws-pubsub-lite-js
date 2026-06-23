export function getVar(key: string): string {
  const value = process.env[key];
  if (value === undefined) {
    throw new Error(`Variable: '${key}' is missing`);
  }
  return value;
}

export function parseIntStrict(value: string, varName: string): number {
  const trimmed = value.trim();
  if (!/^[+-]?\d+$/.test(trimmed)) {
    throw new Error(`Variable: '${varName}' is not a valid integer (got '${value}')`);
  }
  return Number(trimmed);
}
