export type ProviderFailureKind =
  | "authentication"
  | "quota"
  | "rate_limit"
  | "recipient"
  | "policy"
  | "provider"
  | "network"
  | "unknown";

export interface ProviderErrorOptions {
  readonly ambiguous: boolean;
  readonly code: string;
  readonly kind: ProviderFailureKind;
  readonly retryAfterMs?: number;
  readonly retryable: boolean;
}

export class ProviderError extends Error {
  public readonly ambiguous: boolean;
  public readonly code: string;
  public readonly kind: ProviderFailureKind;
  public readonly retryAfterMs: number | null;
  public readonly retryable: boolean;

  public constructor(message: string, options: ProviderErrorOptions) {
    super(message);
    this.name = "ProviderError";
    this.ambiguous = options.ambiguous;
    this.code = options.code;
    this.kind = options.kind;
    this.retryAfterMs = options.retryAfterMs ?? null;
    this.retryable = options.retryable;
  }
}
