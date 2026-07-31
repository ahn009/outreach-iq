import type {
  AiExecution,
  AiRepositories,
  AiTenantScope,
} from "@outreach-iq/database";

import type { RequestMetadata } from "../authentication/authentication.types.js";
import type { AuthenticatedRequestContext } from "../authentication/authentication.types.js";
import type { AgentExecutionRequest } from "./agent-contracts.js";
import type { AgentRegistry } from "./agent-registry.js";
import type { AgentRuntime } from "./agent-runtime.js";
import { AiRuntimeError } from "./ai.errors.js";
import type { AiAuditService } from "./ai-audit.service.js";
import type { AiTestInput, UpdateAiModelRouteInput } from "./ai.schemas.js";
import type { ExecutionMemory } from "./execution-memory.js";
import type { ModelRouter } from "./model-router.js";
import type { PromptRegistry } from "./prompt-registry.js";
import { renderPrompt } from "./prompt-renderer.js";
import type { ProviderRegistry } from "./providers/provider-registry.js";

const toScope = (context: AuthenticatedRequestContext): AiTenantScope => ({
  organizationId: context.organization.id,
  workspaceId: context.workspace.id,
});

const toExecutionResponse = (execution: AiExecution) => ({
  agentName: execution.agentName,
  agentVersion: execution.agentVersion,
  approvalStatus: execution.approvalStatus,
  cachedInputTokens: execution.cachedInputTokens,
  cancellationRequestedAt: execution.cancellationRequestedAt,
  completionTokens: execution.completionTokens,
  correlationId: execution.correlationId,
  createdAt: execution.createdAt,
  errorCode: execution.errorCode,
  errorMessage: execution.errorMessage,
  estimatedCost: execution.estimatedCost,
  finishedAt: execution.finishedAt,
  id: execution.id,
  latencyMs: execution.latencyMs,
  model: execution.model,
  modelRouteKey: execution.modelRouteKey,
  output: execution.output,
  parentExecutionId: execution.parentExecutionId,
  promptTokens: execution.promptTokens,
  promptVersionId: execution.promptVersionId,
  provider: execution.provider,
  reasoningTokens: execution.reasoningTokens,
  retryCount: execution.retryCount,
  rootExecutionId: execution.rootExecutionId,
  startedAt: execution.startedAt,
  status: execution.status,
  timeoutMs: execution.timeoutMs,
  totalTokens: execution.totalTokens,
  updatedAt: execution.updatedAt,
});

export interface AiServiceOptions {
  readonly executionEnabled: boolean;
}

export class AiService {
  public constructor(
    private readonly agents: AgentRegistry,
    private readonly prompts: PromptRegistry,
    private readonly models: ModelRouter,
    private readonly providers: ProviderRegistry,
    private readonly runtime: AgentRuntime,
    private readonly repositories: AiRepositories,
    private readonly memory: ExecutionMemory,
    private readonly audit: AiAuditService,
    private readonly options: AiServiceOptions,
  ) {}

  public listAgents() {
    return {
      agents: this.agents.list(),
      providers: this.providers.status(),
    };
  }

  public async listPrompts(context: AuthenticatedRequestContext) {
    const scope = toScope(context);
    await this.prompts.synchronize(scope, context.user.id);
    const prompts = await this.prompts.list(scope);
    return prompts.map(({ prompt, versions }) => ({
      active: prompt.active,
      description: prompt.description,
      id: prompt.id,
      key: prompt.key,
      name: prompt.name,
      versions: versions.map((version) => ({
        contentHash: version.contentHash,
        createdAt: version.createdAt,
        id: version.id,
        metadata: version.metadata,
        outputSchema: version.outputSchema,
        variables: version.variables,
        versionTag: version.versionTag,
      })),
    }));
  }

  public async previewPrompt(
    promptVersionId: string,
    variables: Readonly<Record<string, unknown>>,
    context: AuthenticatedRequestContext,
  ) {
    const version = await this.prompts.findVersionById(
      toScope(context),
      promptVersionId,
    );
    if (version === null) return null;
    return {
      promptVersionId: version.id,
      rendered: renderPrompt(version, variables),
      versionTag: version.versionTag,
    };
  }

  public async test(
    input: AiTestInput,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ) {
    const scope = toScope(context);
    await this.prompts.synchronize(scope, context.user.id);
    await this.models.synchronize(scope);
    const agent = this.agents.get(input.agentName);
    const parsedInput = agent.inputSchema.parse(input.input);

    if (input.mode === "preview") {
      if (agent.metadata.dependencies.length > 0) {
        throw new AiRuntimeError(
          "AI_PREVIEW_DEPENDENCIES_UNSUPPORTED",
          "Preview is unavailable for agents with unresolved dependencies.",
          "configuration",
          false,
        );
      }
      const invocation = await agent.prepare(parsedInput, {
        correlationId: request.correlationId,
        dependencyOutputs: {},
        ...scope,
        requestedByUserId: context.user.id,
      });
      const version = await this.prompts.getVersion(
        scope,
        invocation.promptKey,
        invocation.promptVersionTag,
      );
      const route = await this.models.select(
        scope,
        agent.metadata.name,
        input.routeKey ?? invocation.routeKey,
      );
      return {
        agent: agent.metadata,
        mode: "preview" as const,
        prompt: renderPrompt(version, invocation.variables),
        promptVersionId: version.id,
        route,
      };
    }

    if (!this.options.executionEnabled) {
      throw new AiRuntimeError(
        "AI_EXECUTION_DISABLED",
        "Live AI execution is disabled by configuration.",
        "configuration",
        false,
      );
    }
    const executionRequest: AgentExecutionRequest = {
      agentName: input.agentName,
      correlationId: request.correlationId,
      input: parsedInput,
      ...scope,
      requestedByUserId: context.user.id,
      ...(input.routeKey === undefined ? {} : { routeKey: input.routeKey }),
    };
    try {
      const result = await this.runtime.execute(executionRequest);
      await this.audit.record(
        {
          action: "ai.execution.completed",
          entityId: result.execution.id,
          entityType: "ai_execution",
          metadata: {
            agentName: input.agentName,
            fallback: result.fallback,
            status: result.execution.status,
          },
        },
        context,
        request,
      );
      return {
        execution: toExecutionResponse(result.execution),
        fallback: result.fallback,
        mode: "execute" as const,
        output: result.output,
      };
    } catch (error: unknown) {
      await this.audit.record(
        {
          action: "ai.execution.failed",
          entityId: null,
          entityType: "ai_execution",
          metadata: { agentName: input.agentName },
          outcome: "failure",
        },
        context,
        request,
      );
      throw error;
    }
  }

  public async listExecutions(
    query: Parameters<AiRepositories["executions"]["list"]>[1],
    context: AuthenticatedRequestContext,
  ) {
    const page = await this.repositories.executions.list(
      toScope(context),
      query,
    );
    return {
      ...page,
      items: page.items.map(toExecutionResponse),
    };
  }

  public async getExecution(id: string, context: AuthenticatedRequestContext) {
    const scope = toScope(context);
    const execution = await this.repositories.executions.findById(scope, id);
    if (execution === null) return null;
    const [children, events, evidenceIds, memory] = await Promise.all([
      this.repositories.executions.listChildren(scope, id),
      this.repositories.executions.listEvents(scope, id),
      this.repositories.executions.listEvidenceIds(scope, id),
      this.memory.list(scope, id),
    ]);
    return {
      children: children.map(toExecutionResponse),
      events,
      evidenceIds,
      execution: toExecutionResponse(execution),
      memory,
    };
  }

  public async cancelExecution(
    id: string,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ) {
    const execution = await this.runtime.cancel(toScope(context), id);
    if (execution !== null) {
      await this.audit.record(
        {
          action: "ai.execution.cancelled",
          entityId: id,
          entityType: "ai_execution",
          metadata: { status: execution.status },
        },
        context,
        request,
      );
    }
    return execution === null ? null : toExecutionResponse(execution);
  }

  public async listModels(context: AuthenticatedRequestContext) {
    const scope = toScope(context);
    await this.models.synchronize(scope);
    return this.models.list(scope);
  }

  public async updateModel(
    id: string,
    input: UpdateAiModelRouteInput,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ) {
    const { expectedVersion } = input;
    const update = {
      ...(input.cachedInputCostPerMillion === undefined
        ? {}
        : {
            cachedInputCostPerMillion: input.cachedInputCostPerMillion,
          }),
      ...(input.enabled === undefined ? {} : { enabled: input.enabled }),
      ...(input.inputCostPerMillion === undefined
        ? {}
        : { inputCostPerMillion: input.inputCostPerMillion }),
      ...(input.isDefault === undefined ? {} : { isDefault: input.isDefault }),
      ...(input.maxOutputTokens === undefined
        ? {}
        : { maxOutputTokens: input.maxOutputTokens }),
      ...(input.model === undefined ? {} : { model: input.model }),
      ...(input.outputCostPerMillion === undefined
        ? {}
        : { outputCostPerMillion: input.outputCostPerMillion }),
      ...(input.provider === undefined ? {} : { provider: input.provider }),
      ...(input.reasoningEffort === undefined
        ? {}
        : { reasoningEffort: input.reasoningEffort }),
    };
    const route = await this.repositories.modelRoutes.update(
      toScope(context),
      id,
      expectedVersion,
      update,
    );
    await this.audit.record(
      {
        action: "ai.model_route.updated",
        entityId: route.id,
        entityType: "ai_model_route",
        metadata: {
          model: route.model,
          provider: route.provider,
          routeKey: route.routeKey,
        },
      },
      context,
      request,
    );
    return route;
  }

  public costSummary(context: AuthenticatedRequestContext) {
    return this.repositories.executions.summarizeCost(toScope(context));
  }
}
