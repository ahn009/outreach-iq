import {
  type AiArtifact,
  type AiArtifactType,
  type AiRepositories,
  type AiTenantScope,
  type AiUnitOfWork,
} from "@outreach-iq/database";
import { z } from "zod";

import type {
  AuthenticatedRequestContext,
  RequestMetadata,
} from "../../authentication/authentication.types.js";
import type { AgentExecutionRequest } from "../agent-contracts.js";
import type { AgentExecutionResult, AgentRuntime } from "../agent-runtime.js";
import { ArtifactGraphPersistenceService } from "../artifact-graph-persistence.service.js";
import type { AiAuditService } from "../ai-audit.service.js";
import { AiRuntimeError } from "../ai.errors.js";
import type { ModelRouter } from "../model-router.js";
import type { PromptRegistry } from "../prompt-registry.js";
import type {
  BusinessIntelligenceAgentName,
  BusinessIntelligenceRunInput,
} from "./business-intelligence.schemas.js";

const artifactTypeByAgent = {
  "communication-style": "communication_style",
  "company-profile": "company_profile",
  "contact-persona": "contact_persona",
  "offer-matching": "offer_matching",
  "opportunity-detection": "opportunity_detection",
  "outreach-strategy": "outreach_strategy",
  "pain-point-analysis": "pain_point_analysis",
} as const satisfies Record<BusinessIntelligenceAgentName, AiArtifactType>;

const toScope = (context: AuthenticatedRequestContext): AiTenantScope => ({
  organizationId: context.organization.id,
  workspaceId: context.workspace.id,
});

const toArtifactResponse = (
  artifact: AiArtifact,
  evidenceIds: readonly string[],
  dependencyArtifactIds: readonly string[],
) => ({
  agentName: artifact.agentName,
  agentVersion: artifact.agentVersion,
  artifactType: artifact.artifactType,
  cachedInputTokens: artifact.cachedInputTokens,
  companyId: artifact.companyId,
  completionTokens: artifact.completionTokens,
  contactId: artifact.contactId,
  createdAt: artifact.createdAt,
  dependencyArtifactIds,
  estimatedCost: artifact.estimatedCost,
  evidenceIds,
  executionId: artifact.executionId,
  fallback: artifact.fallback,
  id: artifact.id,
  input: artifact.input,
  latencyMs: artifact.latencyMs,
  model: artifact.model,
  output: artifact.output,
  promptTokens: artifact.promptTokens,
  promptVersionId: artifact.promptVersionId,
  provider: artifact.provider,
  reasoningTokens: artifact.reasoningTokens,
  totalTokens: artifact.totalTokens,
});

export interface BusinessIntelligenceServiceOptions {
  readonly executionEnabled: boolean;
}

export class BusinessIntelligenceService {
  public constructor(
    private readonly runtime: AgentRuntime,
    private readonly prompts: PromptRegistry,
    private readonly models: ModelRouter,
    private readonly repositories: AiRepositories,
    private readonly unitOfWork: AiUnitOfWork,
    private readonly audit: AiAuditService,
    private readonly options: BusinessIntelligenceServiceOptions,
    private readonly graphPersistence = new ArtifactGraphPersistenceService(),
  ) {}

  public async run(
    agentName: BusinessIntelligenceAgentName,
    input: BusinessIntelligenceRunInput,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ) {
    if (!this.options.executionEnabled) {
      throw new AiRuntimeError(
        "AI_EXECUTION_DISABLED",
        "Live AI execution is disabled by configuration.",
        "configuration",
        false,
      );
    }
    const scope = toScope(context);
    const { routeKey, ...agentInput } = input;
    await this.prompts.synchronize(scope, context.user.id);
    await this.models.synchronize(scope);
    const executionRequest: AgentExecutionRequest = {
      agentName,
      correlationId: request.correlationId,
      input: agentInput,
      ...scope,
      requestedByUserId: context.user.id,
      ...(routeKey === undefined ? {} : { routeKey }),
    };
    try {
      const result = await this.runtime.execute(executionRequest);
      const artifact = await this.persistGraph(scope, result);
      await this.audit.record(
        {
          action: "ai.intelligence.created",
          entityId: artifact.id,
          entityType: "ai_artifact",
          metadata: {
            agentName,
            companyId: artifact.companyId,
            executionId: artifact.executionId,
          },
        },
        context,
        request,
      );
      return this.decorate(scope, artifact);
    } catch (error: unknown) {
      await this.audit.record(
        {
          action: "ai.intelligence.failed",
          entityId: null,
          entityType: "ai_artifact",
          metadata: { agentName },
          outcome: "failure",
        },
        context,
        request,
      );
      throw error;
    }
  }

  public async findLatest(
    companyId: string,
    artifactType: AiArtifactType,
    contactId: string | undefined,
    context: AuthenticatedRequestContext,
  ) {
    const scope = toScope(context);
    const artifact = await this.repositories.artifacts.findLatest(
      scope,
      companyId,
      artifactType,
      contactId,
    );
    return artifact === null ? null : this.decorate(scope, artifact);
  }

  public async findById(id: string, context: AuthenticatedRequestContext) {
    const scope = toScope(context);
    const artifact = await this.repositories.artifacts.findById(scope, id);
    return artifact === null ? null : this.decorate(scope, artifact);
  }

  public async listHistory(
    companyId: string,
    query: {
      readonly artifactType?: AiArtifactType | undefined;
      readonly contactId?: string | undefined;
      readonly page: number;
      readonly pageSize: number;
    },
    context: AuthenticatedRequestContext,
  ) {
    const page = await this.repositories.artifacts.list(toScope(context), {
      ...query,
      companyId,
    });
    return {
      ...page,
      items: await Promise.all(
        page.items.map((artifact) => this.decorate(toScope(context), artifact)),
      ),
    };
  }

  private async decorate(scope: AiTenantScope, artifact: AiArtifact) {
    const [evidenceIds, dependencyArtifactIds] = await Promise.all([
      this.repositories.artifacts.listEvidenceIds(scope, artifact.id),
      this.repositories.artifacts.listDependencyIds(scope, artifact.id),
    ]);
    return toArtifactResponse(artifact, evidenceIds, dependencyArtifactIds);
  }

  private persistGraph(
    scope: AiTenantScope,
    root: AgentExecutionResult,
  ): Promise<AiArtifact> {
    return this.unitOfWork.execute(scope, async (repositories) => {
      const graph = await this.graphPersistence.persist(
        scope,
        root,
        repositories,
        (agentName) =>
          artifactTypeByAgent[businessIntelligenceAgentNameFrom(agentName)],
      );
      return graph.root;
    });
  }
}

const businessIntelligenceAgentNameFrom = (
  value: string,
): BusinessIntelligenceAgentName => {
  const parsed = z
    .enum([
      "company-profile",
      "pain-point-analysis",
      "opportunity-detection",
      "offer-matching",
      "outreach-strategy",
      "contact-persona",
      "communication-style",
    ])
    .safeParse(value);
  if (!parsed.success) {
    throw new AiRuntimeError(
      "AI_ARTIFACT_AGENT_UNSUPPORTED",
      "The execution cannot be stored as a business intelligence artifact.",
      "configuration",
      false,
    );
  }
  return parsed.data;
};
