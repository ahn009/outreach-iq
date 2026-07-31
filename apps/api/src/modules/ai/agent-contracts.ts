import type {
  AiApprovalStatus,
  AiProvider,
  AiReasoningEffort,
} from "@outreach-iq/database";
import type { z } from "zod";

export interface AgentRetryPolicy {
  readonly baseDelayMs: number;
  readonly maxAttempts: number;
  readonly maxDelayMs: number;
  readonly validationRetries: number;
}

export interface AgentMetadata {
  readonly approvalStatus: AiApprovalStatus;
  readonly dependencies: readonly string[];
  readonly description: string;
  readonly estimatedCostUsd: number;
  readonly name: string;
  readonly producedOutputs: readonly string[];
  readonly requiredInputs: readonly string[];
  readonly retryPolicy: AgentRetryPolicy;
  readonly supportedModels: readonly string[];
  readonly timeoutMs: number;
  readonly version: string;
}

export interface AgentPreparationContext {
  readonly correlationId: string;
  readonly dependencyOutputs: Readonly<Record<string, unknown>>;
  readonly organizationId: string;
  readonly requestedByUserId: string;
  readonly workspaceId: string;
}

export interface AgentInvocation {
  readonly evidenceIds: readonly string[];
  readonly promptKey: string;
  readonly promptVersionTag: string;
  readonly responseSchemaName: string;
  readonly routeKey?: string | undefined;
  readonly variables: Readonly<Record<string, unknown>>;
}

export interface AiAgent {
  readonly inputSchema: z.ZodType<unknown>;
  readonly metadata: AgentMetadata;
  readonly outputSchema: z.ZodType<unknown>;
  prepare(
    input: unknown,
    context: AgentPreparationContext,
  ): Promise<AgentInvocation>;
  fallback?(error: Error, invocation: AgentInvocation): unknown;
  mapDependencyInput?(dependencyName: string, input: unknown): unknown;
  validateOutput?(
    output: unknown,
    invocation: AgentInvocation,
  ): Promise<void> | void;
}

export interface AgentExecutionRequest {
  readonly agentName: string;
  readonly correlationId: string;
  readonly input: unknown;
  readonly organizationId: string;
  readonly parentExecutionId?: string | undefined;
  readonly requestedByUserId: string;
  readonly rootExecutionId?: string | undefined;
  readonly routeKey?: string | undefined;
  readonly workspaceId: string;
  readonly onProgress?: ((progress: AgentProgress) => void) | undefined;
}

export interface AgentProgress {
  readonly agentName: string;
  readonly executionId: string;
  readonly message: string;
  readonly stage: string;
}

export interface ProviderStructuredRequest {
  readonly maxOutputTokens: number;
  readonly model: string;
  readonly reasoningEffort: AiReasoningEffort;
  readonly responseSchema: z.ZodType<unknown>;
  readonly responseSchemaName: string;
  readonly safetyIdentifier: string;
  readonly signal: AbortSignal;
  readonly systemPrompt: string;
  readonly timeoutMs: number;
  readonly userPrompt: string;
}

export interface ProviderUsage {
  readonly cachedInputTokens: number;
  readonly completionTokens: number;
  readonly promptTokens: number;
  readonly reasoningTokens: number;
  readonly totalTokens: number;
}

export interface ProviderStructuredResponse {
  readonly latencyMs: number;
  readonly model: string;
  readonly output: unknown;
  readonly provider: AiProvider;
  readonly providerResponseId: string;
  readonly usage: ProviderUsage;
}
