export enum BackoffFunction {
  Linear = "linear",
  Arithmetic = "arithmetic",
  Geometric = "geometric",
  Exponential = "exponential",
}

export function backoffFunctionFromStr(s: string): BackoffFunction {
  switch (s.trim().toLowerCase()) {
    case "linear":
      return BackoffFunction.Linear;
    case "arithmetic":
      return BackoffFunction.Arithmetic;
    case "geometric":
      return BackoffFunction.Geometric;
    case "exponential":
      return BackoffFunction.Exponential;
    default:
      throw new Error(
        `Unknown backoff function '${s.trim().toLowerCase()}' (expected linear|arithmetic|geometric|exponential)`,
      );
  }
}
