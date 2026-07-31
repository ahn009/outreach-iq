export type AiFailureKind =
  | "cancelled"
  | "configuration"
  | "provider"
  | "rate_limit"
  | "refusal"
  | "timeout"
  | "validation";

export class AiRuntimeError extends Error {
  public constructor(
    public readonly code: string,
    message: string,
    public readonly kind: AiFailureKind,
    public readonly retryable: boolean,
  ) {
    super(message);
    this.name = "AiRuntimeError";
  }
}
