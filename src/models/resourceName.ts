import { ResourceErrors } from "../errors/resourceErrors.js";
import { ResourceNameError } from "../errors/resourceNameError.js";
import type { ResourceNamingOptions } from "./resourceNamingOptions.js";
import { ResourceType } from "./resourceTypes.js";

const AWS_NAME_PATTERN = /^[a-zA-Z0-9_-]+$/;

export class ResourceName {
  private readonly baseName: string;
  private readonly _resourceType: ResourceType;
  private readonly namingOptions: ResourceNamingOptions;

  private constructor(
    baseName: string,
    resourceType: ResourceType,
    namingOptions: ResourceNamingOptions,
  ) {
    this.baseName = baseName;
    this._resourceType = resourceType;
    this.namingOptions = namingOptions;
  }

  static new(
    baseName: string,
    resourceType: ResourceType,
    namingOptions: ResourceNamingOptions,
  ): ResourceName {
    const resourceName = new ResourceName(baseName, resourceType, namingOptions);

    const name = resourceName.toString();
    const maxLen = resourceType === ResourceType.Topic ? 256 : 80;

    ResourceName.validateAwsResourceName(name, maxLen);
    return resourceName;
  }

  private static validateAwsResourceName(name: string, maxLen: number): void {
    if (name.length === 0) {
      throw ResourceNameError.empty();
    }
    if (Buffer.byteLength(name, "utf8") > maxLen) {
      throw ResourceNameError.tooLong(name, maxLen);
    }
    if (!AWS_NAME_PATTERN.test(name)) {
      throw ResourceNameError.invalidPattern(name);
    }
  }

  resourceType(): ResourceType {
    return this._resourceType;
  }

  validateResourceType(targetResourceType: ResourceType): void {
    if (this._resourceType !== targetResourceType) {
      throw ResourceErrors.invalidResourceType(
        this.toString(),
        targetResourceType,
        this._resourceType,
      );
    }
  }

  toString(): string {
    let out = "";

    const prefix = this.namingOptions.prefix();
    if (prefix !== undefined) {
      out += prefix;
      const sep = this.namingOptions.prefixSeparator();
      if (sep !== undefined) {
        out += sep;
      }
    }

    out += this.baseName;

    const suffix = this.namingOptions.suffix();
    if (suffix !== undefined) {
      const sep = this.namingOptions.suffixSeparator();
      if (sep !== undefined) {
        out += sep;
      }
      out += suffix;
    }

    return out;
  }
}
