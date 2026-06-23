import type { ResourceType } from "../models/resourceTypes.js";

export enum ResourceErrorsKind {
  InvalidResourceType = "InvalidResourceType",
}

export class ResourceErrors extends Error {
  readonly kind: ResourceErrorsKind;
  readonly resourceName: string;
  readonly requiredType: ResourceType;
  readonly invalidType: ResourceType;

  private constructor(
    kind: ResourceErrorsKind,
    message: string,
    resourceName: string,
    requiredType: ResourceType,
    invalidType: ResourceType,
  ) {
    super(message);
    this.name = "ResourceErrors";
    this.kind = kind;
    this.resourceName = resourceName;
    this.requiredType = requiredType;
    this.invalidType = invalidType;
    Object.setPrototypeOf(this, ResourceErrors.prototype);
  }

  static invalidResourceType(
    name: string,
    requiredType: ResourceType,
    invalidType: ResourceType,
  ): ResourceErrors {
    return new ResourceErrors(
      ResourceErrorsKind.InvalidResourceType,
      `Invalid resource type '${invalidType}' provided for '${name}' with type '${requiredType}'`,
      name,
      requiredType,
      invalidType,
    );
  }
}
