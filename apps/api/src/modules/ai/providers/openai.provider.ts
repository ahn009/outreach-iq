import { performance } from "node:perf_hooks";

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";

import type {
  ProviderStructuredRequest,
  ProviderStructuredResponse,
} from "../agent-contracts.js";
import { AiRuntimeError } from "../ai.errors.js";
import type { AiProviderAdapter } from "./provider-contracts.js";

export class OpenAiProvider implements AiProviderAdapter {
  public readonly provider = "openai" as const;
  public readonly ready: boolean;
  private readonly client: OpenAI | null;

  public constructor(apiKey: string | undefined) {
    this.ready = apiKey !== undefined && apiKey.length > 0;
    this.client = this.ready
      ? new OpenAI({
          apiKey,
          maxRetries: 0,
        })
      : null;
  }

  public async generateStructured(
    request: ProviderStructuredRequest,
  ): Promise<ProviderStructuredResponse> {
    if (this.client === null) {
      throw new AiRuntimeError(
        "AI_OPENAI_KEY_MISSING",
        "OpenAI execution is not configured.",
        "configuration",
        false,
      );
    }
    const startedAt = performance.now();
    try {
      const response = await this.client.responses.parse(
        {
          input: [
            { content: request.systemPrompt, role: "system" },
            { content: request.userPrompt, role: "user" },
          ],
          max_output_tokens: request.maxOutputTokens,
          model: request.model,
          reasoning: { effort: request.reasoningEffort },
          safety_identifier: request.safetyIdentifier,
          store: false,
          text: {
            format: zodTextFormat(
              request.responseSchema,
              request.responseSchemaName,
            ),
          },
        },
        {
          signal: request.signal,
          timeout: request.timeoutMs,
        },
      );
      if (response.output_parsed === null) {
        throw new AiRuntimeError(
          "AI_PROVIDER_REFUSAL",
          "The provider did not return a structured result.",
          "refusal",
          false,
        );
      }
      const usage = response.usage;
      return {
        latencyMs: Math.round(performance.now() - startedAt),
        model: response.model,
        output: response.output_parsed,
        provider: "openai",
        providerResponseId: response.id,
        usage: {
          cachedInputTokens: usage?.input_tokens_details.cached_tokens ?? 0,
          completionTokens: usage?.output_tokens ?? 0,
          promptTokens: usage?.input_tokens ?? 0,
          reasoningTokens: usage?.output_tokens_details.reasoning_tokens ?? 0,
          totalTokens: usage?.total_tokens ?? 0,
        },
      };
    } catch (error: unknown) {
      if (error instanceof AiRuntimeError) throw error;
      if (request.signal.aborted) {
        throw new AiRuntimeError(
          "AI_EXECUTION_CANCELLED",
          "The AI execution was cancelled.",
          "cancelled",
          false,
        );
      }
      if (error instanceof OpenAI.APIConnectionTimeoutError) {
        throw new AiRuntimeError(
          "AI_PROVIDER_TIMEOUT",
          "The AI provider request timed out.",
          "timeout",
          true,
        );
      }
      if (error instanceof OpenAI.APIError) {
        const rateLimited = error.status === 429;
        const retryable =
          rateLimited || error.status === undefined || error.status >= 500;
        throw new AiRuntimeError(
          rateLimited ? "AI_PROVIDER_RATE_LIMITED" : "AI_PROVIDER_FAILED",
          rateLimited
            ? "The AI provider rate limit was reached."
            : "The AI provider request failed.",
          rateLimited ? "rate_limit" : "provider",
          retryable,
        );
      }
      throw new AiRuntimeError(
        "AI_PROVIDER_FAILED",
        "The AI provider request failed.",
        "provider",
        true,
      );
    }
  }
}
