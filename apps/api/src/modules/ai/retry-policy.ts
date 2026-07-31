import type { AgentRetryPolicy } from "./agent-contracts.js";
import { AiRuntimeError } from "./ai.errors.js";

export const calculateRetryDelay = (
  policy: AgentRetryPolicy,
  attempt: number,
  random: () => number = Math.random,
): number => {
  const exponential = Math.min(
    policy.maxDelayMs,
    policy.baseDelayMs * 2 ** Math.max(0, attempt - 1),
  );
  const jitter = 0.75 + random() * 0.5;
  return Math.round(exponential * jitter);
};

export const shouldRetry = (
  error: unknown,
  attempt: number,
  policy: AgentRetryPolicy,
  validationFailures: number,
): boolean => {
  if (!(error instanceof AiRuntimeError)) return false;
  if (attempt >= policy.maxAttempts) return false;
  if (error.kind === "validation") {
    return validationFailures <= policy.validationRetries;
  }
  return error.retryable;
};

export const waitForRetry = (
  delayMs: number,
  signal: AbortSignal,
): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(
        new AiRuntimeError(
          "AI_EXECUTION_CANCELLED",
          "The AI execution was cancelled.",
          "cancelled",
          false,
        ),
      );
      return;
    }
    const timer = setTimeout(resolve, delayMs);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(
          new AiRuntimeError(
            "AI_EXECUTION_CANCELLED",
            "The AI execution was cancelled.",
            "cancelled",
            false,
          ),
        );
      },
      { once: true },
    );
  });
