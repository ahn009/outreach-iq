import {
  type AiArtifact,
  type AiArtifactType,
  type AiTenantScope,
  type EmailDraft,
  type EmailDraftArtifactRole,
  type EmailDraftRepositories,
  type EmailDraftUnitOfWork,
} from "@outreach-iq/database";

import type {
  AuthenticatedRequestContext,
  RequestMetadata,
} from "../../authentication/authentication.types.js";
import type { AgentExecutionRequest } from "../agent-contracts.js";
import type { AgentRuntime } from "../agent-runtime.js";
import { ArtifactGraphPersistenceService } from "../artifact-graph-persistence.service.js";
import type { AiAuditService } from "../ai-audit.service.js";
import { AiRuntimeError } from "../ai.errors.js";
import type { ModelRouter } from "../model-router.js";
import type { PromptRegistry } from "../prompt-registry.js";
import type { EmailIntelligenceContextService } from "./email-intelligence-context.service.js";

const artifactTypeByAgent = {
  "cta-generator": "cta_options",
  "deliverability-review": "deliverability_review",
  "email-planning": "email_plan",
  "email-writer": "email_body",
  "fact-verification": "fact_verification",
  "opening-line": "opening_lines",
  "quality-review": "quality_review",
  "subject-line": "subject_lines",
} as const satisfies Record<string, AiArtifactType>;

const artifactRoleByAgent = {
  "cta-generator": "cta",
  "deliverability-review": "deliverability",
  "email-planning": "plan",
  "email-writer": "email",
  "fact-verification": "verification",
  "opening-line": "opening",
  "quality-review": "quality",
  "subject-line": "subject",
} as const satisfies Record<string, EmailDraftArtifactRole>;

const resolveArtifactType = (agentName: string): AiArtifactType => {
  const type =
    artifactTypeByAgent[agentName as keyof typeof artifactTypeByAgent];
  if (type === undefined) {
    throw new AiRuntimeError(
      "EMAIL_ARTIFACT_AGENT_UNSUPPORTED",
      "The execution cannot be stored as an email intelligence artifact.",
      "configuration",
      false,
    );
  }
  return type;
};

const resolveArtifactRole = (agentName: string): EmailDraftArtifactRole => {
  const role =
    artifactRoleByAgent[agentName as keyof typeof artifactRoleByAgent];
  if (role === undefined) {
    throw new AiRuntimeError(
      "EMAIL_ARTIFACT_ROLE_UNSUPPORTED",
      "The execution has no draft artifact role.",
      "configuration",
      false,
    );
  }
  return role;
};

const toScope = (context: AuthenticatedRequestContext): AiTenantScope => ({
  organizationId: context.organization.id,
  workspaceId: context.workspace.id,
});

export interface EmailDraftGenerationOptions {
  readonly executionEnabled: boolean;
}

interface GenerateInput {
  readonly routeKey?: string | undefined;
  readonly strategyArtifactId: string;
}

export class EmailDraftGenerationService {
  public constructor(
    private readonly runtime: AgentRuntime,
    private readonly prompts: PromptRegistry,
    private readonly models: ModelRouter,
    private readonly contextService: EmailIntelligenceContextService,
    private readonly repositories: EmailDraftRepositories,
    private readonly unitOfWork: EmailDraftUnitOfWork,
    private readonly audit: AiAuditService,
    private readonly options: EmailDraftGenerationOptions,
    private readonly graphPersistence = new ArtifactGraphPersistenceService(),
  ) {}

  public async generate(
    input: GenerateInput,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<EmailDraft> {
    const scope = toScope(context);
    const target = await this.contextService.load(
      scope,
      input.strategyArtifactId,
    );
    const result = await this.execute(target, input.routeKey, context, request);
    const draft = await this.unitOfWork.execute(
      scope,
      async ({ ai, emailDrafts }) => {
        const graph = await this.graphPersistence.persist(
          scope,
          result,
          ai,
          resolveArtifactType,
        );
        const created = await emailDrafts.drafts.create({
          ...scope,
          companyId: target.companyId,
          contactId: target.contactId,
          createdByUserId: context.user.id,
          strategyArtifactId: target.strategyArtifactId,
        });
        const version = await this.persistVersion(
          scope,
          created,
          graph.orderedResults.map((item) => ({
            artifact: graph.artifactsByExecution.get(item.execution.id),
            result: item,
          })),
          emailDrafts,
        );
        await emailDrafts.lifecycle.append({
          ...scope,
          action: "generated",
          actorUserId: context.user.id,
          draftId: created.id,
          draftVersionId: version.id,
          fromStatus: null,
          notes: null,
          toStatus: "draft",
        });
        return created;
      },
      { isolationLevel: "Serializable" },
    );
    await this.audit.record(
      {
        action: "email_draft.generated",
        entityId: draft.id,
        entityType: "email_draft",
        metadata: { strategyArtifactId: input.strategyArtifactId },
      },
      context,
      request,
    );
    return draft;
  }

  public async regenerate(
    draftId: string,
    expectedVersion: number,
    routeKey: string | undefined,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<EmailDraft> {
    const scope = toScope(context);
    const existing = await this.repositories.drafts.findById(scope, draftId);
    if (existing === null) {
      throw new AiRuntimeError(
        "EMAIL_DRAFT_NOT_FOUND",
        "The email draft was not found.",
        "validation",
        false,
      );
    }
    if (
      existing.version !== expectedVersion ||
      existing.status === "approved" ||
      existing.status === "archived"
    ) {
      throw new AiRuntimeError(
        "EMAIL_DRAFT_REGENERATION_NOT_ALLOWED",
        "Only a current, non-approved draft can be regenerated.",
        "validation",
        false,
      );
    }
    const target = await this.contextService.load(
      scope,
      existing.strategyArtifactId,
    );
    const result = await this.execute(target, routeKey, context, request);
    const updated = await this.unitOfWork.execute(
      scope,
      async ({ ai, emailDrafts }) => {
        const current = await emailDrafts.drafts.findById(scope, draftId);
        if (
          current === null ||
          current.version !== expectedVersion ||
          current.status === "approved" ||
          current.status === "archived"
        ) {
          throw new AiRuntimeError(
            "EMAIL_DRAFT_CONFLICT",
            "The draft changed while regeneration was running.",
            "validation",
            false,
          );
        }
        const graph = await this.graphPersistence.persist(
          scope,
          result,
          ai,
          resolveArtifactType,
        );
        const nextNumber = current.currentVersionNumber + 1;
        const version = await this.persistVersion(
          scope,
          { ...current, currentVersionNumber: nextNumber },
          graph.orderedResults.map((item) => ({
            artifact: graph.artifactsByExecution.get(item.execution.id),
            result: item,
          })),
          emailDrafts,
        );
        const next = await emailDrafts.drafts.updateState(
          scope,
          current.id,
          current.version,
          { currentVersionNumber: nextNumber, status: "draft" },
        );
        await emailDrafts.lifecycle.append({
          ...scope,
          action: "regenerated",
          actorUserId: context.user.id,
          draftId: current.id,
          draftVersionId: version.id,
          fromStatus: current.status,
          notes: null,
          toStatus: "draft",
        });
        return next;
      },
      { isolationLevel: "Serializable" },
    );
    await this.audit.record(
      {
        action: "email_draft.regenerated",
        entityId: updated.id,
        entityType: "email_draft",
        metadata: { versionNumber: updated.currentVersionNumber },
      },
      context,
      request,
    );
    return updated;
  }

  private async execute(
    target: Awaited<ReturnType<EmailIntelligenceContextService["load"]>>,
    routeKey: string | undefined,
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
    await this.prompts.synchronize(scope, context.user.id);
    await this.models.synchronize(scope);
    const executionRequest: AgentExecutionRequest = {
      agentName: "quality-review",
      correlationId: request.correlationId,
      input: {
        companyId: target.companyId,
        contactId: target.contactId,
        strategyArtifactId: target.strategyArtifactId,
      },
      ...scope,
      requestedByUserId: context.user.id,
      ...(routeKey === undefined ? {} : { routeKey }),
    };
    return this.runtime.execute(executionRequest);
  }

  private async persistVersion(
    scope: AiTenantScope,
    draft: EmailDraft,
    records: ReadonlyArray<{
      readonly artifact: AiArtifact | undefined;
      readonly result: Awaited<ReturnType<AgentRuntime["execute"]>>;
    }>,
    repositories: EmailDraftRepositories,
  ) {
    const artifacts = records.map(({ artifact }) => {
      if (artifact === undefined) {
        throw new AiRuntimeError(
          "EMAIL_ARTIFACT_PERSISTENCE_FAILED",
          "An email artifact was not persisted.",
          "configuration",
          false,
        );
      }
      return artifact;
    });
    const executions = records.map(({ result }) => result.execution);
    const version = await repositories.versions.create({
      ...scope,
      cachedInputTokens: executions.reduce(
        (total, execution) => total + execution.cachedInputTokens,
        0,
      ),
      completionTokens: executions.reduce(
        (total, execution) => total + execution.completionTokens,
        0,
      ),
      draftId: draft.id,
      estimatedCost: executions.reduce(
        (total, execution) => total + execution.estimatedCost,
        0,
      ),
      promptTokens: executions.reduce(
        (total, execution) => total + execution.promptTokens,
        0,
      ),
      reasoningTokens: executions.reduce(
        (total, execution) => total + execution.reasoningTokens,
        0,
      ),
      selectedCtaRank: 1,
      selectedOpeningRank: 1,
      selectedSubjectRank: 1,
      totalLatencyMs: executions.reduce(
        (total, execution) => total + (execution.latencyMs ?? 0),
        0,
      ),
      totalTokens: executions.reduce(
        (total, execution) => total + execution.totalTokens,
        0,
      ),
      versionNumber: draft.currentVersionNumber,
    });
    await repositories.versions.linkArtifacts(
      scope,
      version.id,
      artifacts.map((artifact) => ({
        artifactId: artifact.id,
        role: resolveArtifactRole(artifact.agentName),
      })),
    );
    await repositories.versions.linkEvidence(scope, version.id, [
      ...new Set(records.flatMap(({ result }) => [...result.evidenceIds])),
    ]);
    await repositories.versions.linkPrompts(
      scope,
      version.id,
      artifacts.map((artifact) => ({
        agentName: artifact.agentName,
        promptVersionId: artifact.promptVersionId,
      })),
    );
    return version;
  }
}
