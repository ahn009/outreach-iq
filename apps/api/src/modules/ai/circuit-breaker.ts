import type { AiProvider } from "@outreach-iq/database";

import type { AiFailureKind } from "./ai.errors.js";

export interface CircuitBreakerContext {
  readonly model: string;
  readonly provider: AiProvider;
}

export interface CircuitBreakerHook {
  beforeRequest(context: CircuitBreakerContext): Promise<void>;
  recordFailure(
    context: CircuitBreakerContext,
    failureKind: AiFailureKind,
  ): Promise<void>;
  recordSuccess(context: CircuitBreakerContext): Promise<void>;
}

export class NoopCircuitBreakerHook implements CircuitBreakerHook {
  public beforeRequest(): Promise<void> {
    return Promise.resolve();
  }

  public recordFailure(): Promise<void> {
    return Promise.resolve();
  }

  public recordSuccess(): Promise<void> {
    return Promise.resolve();
  }
}
