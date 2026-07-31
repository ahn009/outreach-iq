import { createHash, createHmac } from "node:crypto";

import {
  type AiExecution,
  type AiExecutionEventType,
  type AiExecutionStatus,
  type AiRepositories,
  type AiTenantScope,
  type AiUnitOfWork,
  type Prisma,
} from "@outreach-iq/database";
import { z, ZodError } from "zod";

import type {
  AgentExecutionRequest,
  AgentInvocation,
  AiAgent,
  ProviderUsage,
} from "./agent-contracts.js";
import type { AgentRegistry } from "./agent-registry.js";
import { AiRuntimeError } from "./ai.errors.js";
import type { CancellationRegistry } from "./cancellation-registry.js";
import {
  NoopCircuitBreakerHook,
  type CircuitBreakerHook,
} from "./circuit-breaker.js";
import { calculateExecutionCost } from "./cost-calculator.js";
import type { ExecutionMemory } from "./execution-memory.js";
import type { ModelRouter } from "./model-router.js";
import type { PromptRegistry } from "./prompt-registry.js";
import { renderPrompt } from "./prompt-renderer.js";
import type { ProviderRegistry } from "./providers/provider-registry.js";
import {
  calculateRetryDelay,
  shouldRetry,
  waitForRetry,
} from "./retry-policy.js";

const emptyUsage = (): ProviderUsage => ({
  cachedInputTokens: 0,
  completionTokens: 0,
  promptTokens: 0,
  reasoningTokens: 0,
  totalTokens: 0,
});

const addUsage = (
  left: ProviderUsage,
  right: ProviderUsage,
): ProviderUsage => ({
  cachedInputTokens: left.cachedInputTokens + right.cachedInputTokens,
  completionTokens: left.completionTokens + right.completionTokens,
  promptTokens: left.promptTokens + right.promptTokens,
  reasoningTokens: left.reasoningTokens + right.reasoningTokens,
  totalTokens: left.totalTokens + right.totalTokens,
});

const sortJsonValue = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortJsonValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, nested]) => [key, sortJsonValue(nested)]),
    );
  }
  return value;
};

const inputFingerprint = (input: unknown): string => {
  const serialized = JSON.stringify(sortJsonValue(input));
  if (serialized === undefined) {
    throw new AiRuntimeError(
      "AI_INPUT_NOT_SERIALIZABLE",
      "Agent input must be JSON-serializable.",
      "validation",
      false,
    );
  }
  return createHash("sha256").update(serialized, "utf8").digest("hex");
};

const safeRuntimeError = (error: unknown): AiRuntimeError => {
  if (error instanceof AiRuntimeError) return error;
  if (error instanceof ZodError) {
    return new AiRuntimeError(
      "AI_OUTPUT_VALIDATION_FAILED",
      "The AI response did not match the required structure.",
      "validation",
      true,
    );
  }
  return new AiRuntimeError(
    "AI_EXECUTION_FAILED",
    "The AI execution failed.",
    "provider",
    false,
  );
};

const terminalStatusFor = (
  error: AiRuntimeError,
  timedOut: boolean,
): AiExecutionStatus => {
  if (timedOut || error.kind === "timeout") return "timed_out";
  if (error.kind === "cancelled") return "cancelled";
  if (error.kind === "validation") return "validation_failed";
  return "failed";
};

export interface AgentExecutionResult {
  readonly dependencies: readonly AgentExecutionResult[];
  readonly evidenceIds: readonly string[];
  readonly execution: AiExecution;
  readonly fallback: boolean;
  readonly output: unknown;
  readonly validatedInput: unknown;
}

interface RootExecutionContext {
  readonly memo: Map<string, Promise<AgentExecutionResult>>;
}

export class AgentRuntime {
  public constructor(
    private readonly agents: AgentRegistry,
    private readonly prompts: PromptRegistry,
    private readonly models: ModelRouter,
    private readonly providers: ProviderRegistry,
    private readonly repositories: AiRepositories,
    private readonly unitOfWork: AiUnitOfWork,
    private readonly cancellation: CancellationRegistry,
    private readonly memory: ExecutionMemory,
    private readonly safetyIdentifierSecret: string,
    private readonly circuitBreaker: CircuitBreakerHook = new NoopCircuitBreakerHook(),
  ) {}

  public execute(
    request: AgentExecutionRequest,
  ): Promise<AgentExecutionResult> {
    return this.executeInContext(request, { memo: new Map() });
  }

  private executeInContext(
    request: AgentExecutionRequest,
    context: RootExecutionContext,
  ): Promise<AgentExecutionResult> {
    const agent = this.agents.get(request.agentName);
    const parsedInput = agent.inputSchema.parse(request.input);
    const memoKey = [
      agent.metadata.name,
      request.routeKey ?? "",
      inputFingerprint(parsedInput),
    ].join(":");
    const existing = context.memo.get(memoKey);
    if (existing !== undefined) return existing;
    const pending = this.executeRegistered(
      { ...request, input: parsedInput },
      context,
      agent,
      parsedInput,
    );
    context.memo.set(memoKey, pending);
    void pending.catch(() => context.memo.delete(memoKey));
    return pending;
  }

  private async executeRegistered(
    request: AgentExecutionRequest,
    context: RootExecutionContext,
    agent: AiAgent,
    parsedInput: unknown,
  ): Promise<AgentExecutionResult> {
    const scope = this.scope(request);
    await this.prompts.synchronize(scope, request.requestedByUserId);
    await this.models.synchronize(scope);

    let execution = await this.repositories.executions.create({
      ...scope,
      agentName: agent.metadata.name,
      agentVersion: agent.metadata.version,
      approvalStatus: agent.metadata.approvalStatus,
      correlationId: request.correlationId,
      inputHash: inputFingerprint(parsedInput),
      parentExecutionId: request.parentExecutionId ?? null,
      promptVersionId: null,
      requestedByUserId: request.requestedByUserId,
      rootExecutionId: request.rootExecutionId ?? null,
      timeoutMs: agent.metadata.timeoutMs,
    });
    execution = await this.transition(
      scope,
      execution,
      {
        startedAt: new Date(),
        status: "running",
      },
      "started",
      { agentVersion: agent.metadata.version },
    );
    this.progress(request, execution.id, "started", "Execution started.");

    const cancellationSignal = this.cancellation.register(
      execution.id,
      request.parentExecutionId ?? null,
    );
    const timeoutController = new AbortController();
    const timeout = setTimeout(
      () => timeoutController.abort(),
      agent.metadata.timeoutMs,
    );
    const signal = AbortSignal.any([
      cancellationSignal,
      timeoutController.signal,
    ]);
    let invocation: AgentInvocation | null = null;
    let accumulatedUsage = emptyUsage();
    let accumulatedLatencyMs = 0;
    let attempts = 0;
    const dependencyResults: AgentExecutionResult[] = [];

    try {
      const dependencyOutputs: Record<string, unknown> = {};
      for (const dependencyName of agent.metadata.dependencies) {
        execution = await this.transition(
          scope,
          execution,
          {},
          "dependency_started",
          { dependency: dependencyName },
        );
        const dependency = this.agents.get(dependencyName);
        const dependencyResult = await this.executeInContext(
          {
            ...request,
            agentName: dependencyName,
            input:
              agent.mapDependencyInput?.(dependencyName, parsedInput) ??
              dependency.inputSchema.parse(parsedInput),
            parentExecutionId: execution.id,
            rootExecutionId: request.rootExecutionId ?? execution.id,
          },
          context,
        );
        dependencyResults.push(dependencyResult);
        dependencyOutputs[dependencyName] = dependencyResult.output;
        await this.rememberJson(
          scope,
          execution.id,
          `dependency:${dependencyName}`,
          dependencyResult.output,
        );
      }

      invocation = await agent.prepare(parsedInput, {
        correlationId: request.correlationId,
        dependencyOutputs,
        ...scope,
        requestedByUserId: request.requestedByUserId,
      });
      const promptVersion = await this.prompts.getVersion(
        scope,
        invocation.promptKey,
        invocation.promptVersionTag,
      );
      const route = await this.models.select(
        scope,
        agent.metadata.name,
        request.routeKey ?? invocation.routeKey,
      );
      if (!agent.metadata.supportedModels.includes(route.model)) {
        throw new AiRuntimeError(
          "AI_AGENT_MODEL_UNSUPPORTED",
          "The selected model is not supported by this agent version.",
          "configuration",
          false,
        );
      }
      execution = await this.transition(
        scope,
        execution,
        {
          model: route.model,
          modelRouteKey: route.routeKey,
          promptVersionId: promptVersion.id,
          provider: route.provider,
        },
        "model_selected",
        {
          model: route.model,
          promptVersion: promptVersion.versionTag,
          provider: route.provider,
          routeKey: route.routeKey,
        },
      );
      await this.repositories.executions.linkEvidence(
        scope,
        execution.id,
        invocation.evidenceIds,
      );
      const rendered = renderPrompt(promptVersion, invocation.variables);
      const provider = this.providers.get(route.provider);
      let validationFailures = 0;

      for (
        attempts = 1;
        attempts <= agent.metadata.retryPolicy.maxAttempts;
        attempts += 1
      ) {
        execution = await this.transition(
          scope,
          execution,
          { status: "running" },
          "provider_requested",
          { attempt: attempts },
          attempts,
        );
        this.progress(
          request,
          execution.id,
          "provider",
          `Provider attempt ${attempts} started.`,
        );
        try {
          const breakerContext = {
            model: route.model,
            provider: route.provider,
          };
          await this.circuitBreaker.beforeRequest(breakerContext);
          const providerResponse = await provider.generateStructured({
            maxOutputTokens: route.maxOutputTokens,
            model: route.model,
            reasoningEffort: route.reasoningEffort,
            responseSchema: agent.outputSchema,
            responseSchemaName: invocation.responseSchemaName,
            safetyIdentifier: this.safetyIdentifier(request),
            signal,
            systemPrompt: rendered.system,
            timeoutMs: agent.metadata.timeoutMs,
            userPrompt:
              validationFailures === 0
                ? rendered.user
                : `${rendered.user}\n\nThe previous response failed structural validation. Return a corrected response matching the required schema.`,
          });
          accumulatedUsage = addUsage(accumulatedUsage, providerResponse.usage);
          accumulatedLatencyMs += providerResponse.latencyMs;
          await this.circuitBreaker.recordSuccess(breakerContext);
          execution = await this.transition(
            scope,
            execution,
            {},
            "provider_completed",
            {
              attempt: attempts,
              latencyMs: providerResponse.latencyMs,
              model: providerResponse.model,
            },
            attempts,
          );
          const output = agent.outputSchema.parse(providerResponse.output);
          await agent.validateOutput?.(output, invocation);
          const cost = calculateExecutionCost(route, accumulatedUsage);
          execution = await this.transition(
            scope,
            execution,
            {
              cachedInputTokens: accumulatedUsage.cachedInputTokens,
              completionTokens: accumulatedUsage.completionTokens,
              estimatedCost: cost.estimatedCost,
              finishedAt: new Date(),
              latencyMs: accumulatedLatencyMs,
              output: z.json().parse(output),
              pricingSnapshot: { ...cost.pricingSnapshot },
              promptTokens: accumulatedUsage.promptTokens,
              reasoningTokens: accumulatedUsage.reasoningTokens,
              retryCount: attempts - 1,
              status: "succeeded",
              totalTokens: accumulatedUsage.totalTokens,
            },
            "completed",
            {
              attempts,
              model: providerResponse.model,
              providerResponseId: providerResponse.providerResponseId,
            },
            attempts,
          );
          await this.rememberJson(scope, execution.id, "final-output", output);
          this.progress(
            request,
            execution.id,
            "completed",
            "Execution completed.",
          );
          return {
            dependencies: dependencyResults,
            evidenceIds: invocation.evidenceIds,
            execution,
            fallback: false,
            output,
            validatedInput: parsedInput,
          };
        } catch (error: unknown) {
          const runtimeError = safeRuntimeError(error);
          await this.circuitBreaker.recordFailure(
            { model: route.model, provider: route.provider },
            runtimeError.kind,
          );
          if (runtimeError.kind === "validation") validationFailures += 1;
          if (
            !shouldRetry(
              runtimeError,
              attempts,
              agent.metadata.retryPolicy,
              validationFailures,
            )
          ) {
            throw runtimeError;
          }
          const delayMs = calculateRetryDelay(
            agent.metadata.retryPolicy,
            attempts,
          );
          execution = await this.transition(
            scope,
            execution,
            {
              retryCount: attempts,
              status: "retrying",
            },
            runtimeError.kind === "validation"
              ? "validation_failed"
              : "retry_scheduled",
            {
              attempt: attempts,
              delayMs,
              failureKind: runtimeError.kind,
            },
            attempts,
          );
          await waitForRetry(delayMs, signal);
        }
      }
      throw new AiRuntimeError(
        "AI_RETRY_EXHAUSTED",
        "The AI execution exhausted its retry policy.",
        "provider",
        false,
      );
    } catch (error: unknown) {
      const runtimeError = safeRuntimeError(error);
      const latest =
        (await this.repositories.executions.findById(scope, execution.id)) ??
        execution;
      execution = latest;
      if (
        invocation !== null &&
        agent.fallback !== undefined &&
        runtimeError.kind !== "cancelled" &&
        runtimeError.kind !== "timeout"
      ) {
        const fallback = await agent.fallback(runtimeError, invocation);
        if (fallback !== null) {
          const output = agent.outputSchema.parse(fallback);
          await agent.validateOutput?.(output, invocation);
          execution = await this.transition(
            scope,
            execution,
            {
              cachedInputTokens: accumulatedUsage.cachedInputTokens,
              completionTokens: accumulatedUsage.completionTokens,
              errorCode: runtimeError.code,
              errorMessage: runtimeError.message,
              finishedAt: new Date(),
              latencyMs: accumulatedLatencyMs,
              output: z.json().parse(output),
              promptTokens: accumulatedUsage.promptTokens,
              reasoningTokens: accumulatedUsage.reasoningTokens,
              retryCount: Math.max(0, attempts - 1),
              status: "succeeded_with_fallback",
              totalTokens: accumulatedUsage.totalTokens,
            },
            "completed",
            { fallback: true, failureKind: runtimeError.kind },
            attempts,
          );
          return {
            dependencies: dependencyResults,
            evidenceIds: invocation.evidenceIds,
            execution,
            fallback: true,
            output,
            validatedInput: parsedInput,
          };
        }
      }
      const timedOut = timeoutController.signal.aborted;
      const status = terminalStatusFor(runtimeError, timedOut);
      execution = await this.transition(
        scope,
        execution,
        {
          errorCode: runtimeError.code,
          errorMessage: runtimeError.message,
          finishedAt: new Date(),
          retryCount: Math.max(0, attempts - 1),
          status,
        },
        status === "cancelled" ? "cancelled" : "failed",
        { failureKind: timedOut ? "timeout" : runtimeError.kind },
        attempts,
      );
      throw runtimeError;
    } finally {
      clearTimeout(timeout);
      this.cancellation.release(execution.id);
    }
  }

  public async cancel(
    scope: AiTenantScope,
    executionId: string,
  ): Promise<AiExecution | null> {
    const execution = await this.repositories.executions.findById(
      scope,
      executionId,
    );
    if (execution === null) return null;
    if (
      [
        "cancelled",
        "failed",
        "succeeded",
        "succeeded_with_fallback",
        "timed_out",
        "validation_failed",
      ].includes(execution.status)
    ) {
      return execution;
    }
    const active = this.cancellation.cancel(executionId);
    return this.transition(
      scope,
      execution,
      {
        cancellationRequestedAt: new Date(),
        ...(!active
          ? { finishedAt: new Date(), status: "cancelled" as const }
          : { status: "cancelling" as const }),
      },
      active ? "cancellation_requested" : "cancelled",
      { active },
    );
  }

  private scope(request: AgentExecutionRequest): AiTenantScope {
    return {
      organizationId: request.organizationId,
      workspaceId: request.workspaceId,
    };
  }

  private progress(
    request: AgentExecutionRequest,
    executionId: string,
    stage: string,
    message: string,
  ): void {
    request.onProgress?.({
      agentName: request.agentName,
      executionId,
      message,
      stage,
    });
  }

  private safetyIdentifier(request: AgentExecutionRequest): string {
    return createHmac("sha256", this.safetyIdentifierSecret)
      .update(
        `${request.organizationId}:${request.workspaceId}:${request.requestedByUserId}`,
      )
      .digest("hex");
  }

  private async rememberJson(
    scope: AiTenantScope,
    executionId: string,
    key: string,
    value: unknown,
  ): Promise<void> {
    const parsed = z.json().parse(value);
    if (parsed === null) {
      throw new AiRuntimeError(
        "AI_MEMORY_VALUE_INVALID",
        "Execution memory values must be non-null JSON values.",
        "validation",
        false,
      );
    }
    const jsonValue: Prisma.InputJsonValue = parsed;
    await this.memory.remember(scope, executionId, key, jsonValue);
  }

  private transition(
    scope: AiTenantScope,
    execution: AiExecution,
    update: Parameters<AiRepositories["executions"]["update"]>[3],
    type: AiExecutionEventType,
    metadata: Prisma.JsonObject,
    attempt = 0,
  ): Promise<AiExecution> {
    return this.unitOfWork.execute(scope, async (repositories) => {
      const updated = await repositories.executions.update(
        scope,
        execution.id,
        execution.version,
        update,
      );
      await repositories.executions.appendEvent({
        ...scope,
        attempt,
        executionId: execution.id,
        metadata,
        occurredAt: new Date(),
        type,
      });
      return updated;
    });
  }
}
