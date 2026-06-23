import type { SeparatorSymbol } from "./separatorSymbol.js";

export class ResourceNamingOptions {
  private readonly _prefix?: string;
  private readonly _suffix?: string;
  private readonly _prefixSeparator?: SeparatorSymbol;
  private readonly _suffixSeparator?: SeparatorSymbol;

  constructor(
    prefix?: string | null,
    suffix?: string | null,
    prefixSeparator?: SeparatorSymbol | null,
    suffixSeparator?: SeparatorSymbol | null,
  ) {
    this._prefix = prefix ?? undefined;
    this._suffix = suffix ?? undefined;
    this._prefixSeparator = prefixSeparator ?? undefined;
    this._suffixSeparator = suffixSeparator ?? undefined;
  }

  static new(
    prefix?: string | null,
    suffix?: string | null,
    prefixSeparator?: SeparatorSymbol | null,
    suffixSeparator?: SeparatorSymbol | null,
  ): ResourceNamingOptions {
    return new ResourceNamingOptions(prefix, suffix, prefixSeparator, suffixSeparator);
  }

  prefix(): string | undefined {
    return this._prefix;
  }

  suffix(): string | undefined {
    return this._suffix;
  }

  prefixSeparator(): SeparatorSymbol | undefined {
    return this._prefixSeparator;
  }

  suffixSeparator(): SeparatorSymbol | undefined {
    return this._suffixSeparator;
  }
}
