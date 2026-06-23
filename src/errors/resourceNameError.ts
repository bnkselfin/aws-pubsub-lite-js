export enum ResourceNameErrorKind {
  Empty = "Empty",
  TooLong = "TooLong",
  InvalidPattern = "InvalidPattern",
}

export class ResourceNameError extends Error {
  readonly kind: ResourceNameErrorKind;
  readonly resourceName?: string;
  readonly max?: number;

  private constructor(
    kind: ResourceNameErrorKind,
    message: string,
    resourceName?: string,
    max?: number,
  ) {
    super(message);
    this.name = "ResourceNameError";
    this.kind = kind;
    this.resourceName = resourceName;
    this.max = max;
    Object.setPrototypeOf(this, ResourceNameError.prototype);
  }

  static empty(): ResourceNameError {
    return new ResourceNameError(
      ResourceNameErrorKind.Empty,
      "Resource name is empty",
    );
  }

  static tooLong(name: string, max: number): ResourceNameError {
    return new ResourceNameError(
      ResourceNameErrorKind.TooLong,
      `Resource name '${name}' exceeds ${max} characters`,
      name,
      max,
    );
  }

  static invalidPattern(name: string): ResourceNameError {
    return new ResourceNameError(
      ResourceNameErrorKind.InvalidPattern,
      `Resource name '${name}' contains invalid characters (must match [a-zA-Z0-9_-]+)`,
      name,
    );
  }
}
