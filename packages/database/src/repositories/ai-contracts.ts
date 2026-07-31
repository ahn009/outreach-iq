import type {
  AiArtifact,
  AiArtifactReview,
  AiArtifactReviewDecision,
  AiArtifactType,
  AiApprovalStatus,
  AiExecution,
  AiExecutionEvent,
  AiExecutionEventType,
  AiExecutionMemory,
  AiExecutionStatus,
  AiModelRoute,
  AiPrompt,
  AiPromptVariable,
  AiPromptVersion,
  AiProvider,
  AiReasoningEffort,
  AiTenantScope,
  Page,
} from "../domain/index.js";
import type { Prisma } from "../generated/prisma/client.js";

export interface CreateAiPromptInput extends AiTenantScope {
  readonly active: boolean;
  readonly description: string;
  readonly key: string;
  readonly name: string;
}

export interface CreateAiPromptVersionInput extends AiTenantScope {
  readonly content: string;
  readonly contentHash: string;
  readonly createdByUserId: string | null;
  readonly metadata: Prisma.JsonObject;
  readonly outputSchema: Prisma.JsonObject;
  readonly promptId: string;
  readonly variables: readonly AiPromptVariable[];
  readonly versionTag: string;
}

export interface AiPromptRepository {
  create(input: CreateAiPromptInput): Promise<AiPrompt>;
  createVersion(input: CreateAiPromptVersionInput): Promise<AiPromptVersion>;
  findByKey(scope: AiTenantScope, key: string): Promise<AiPrompt | null>;
  findVersionById(
    scope: AiTenantScope,
    id: string,
  ): Promise<AiPromptVersion | null>;
  findVersionByTag(
    scope: AiTenantScope,
    promptId: string,
    versionTag: string,
  ): Promise<AiPromptVersion | null>;
  list(scope: AiTenantScope): Promise<readonly AiPrompt[]>;
  listVersions(
    scope: AiTenantScope,
    promptId: string,
  ): Promise<readonly AiPromptVersion[]>;
}

export interface CreateAiArtifactInput extends AiTenantScope {
  readonly agentName: string;
  readonly agentVersion: string;
  readonly artifactType: AiArtifactType;
  readonly cachedInputTokens: number;
  readonly companyId: string;
  readonly completionTokens: number;
  readonly contactId: string | null;
  readonly estimatedCost: number;
  readonly executionId: string;
  readonly fallback: boolean;
  readonly input: Prisma.InputJsonValue;
  readonly latencyMs: number | null;
  readonly model: string;
  readonly output: Prisma.InputJsonValue;
  readonly promptTokens: number;
  readonly promptVersionId: string;
  readonly provider: AiProvider;
  readonly reasoningTokens: number;
  readonly totalTokens: number;
}

export interface AiArtifactListQuery {
  readonly artifactType?: AiArtifactType | undefined;
  readonly companyId: string;
  readonly contactId?: string | null | undefined;
  readonly page: number;
  readonly pageSize: number;
}

export interface AiArtifactRepository {
  create(input: CreateAiArtifactInput): Promise<AiArtifact>;
  findByIds(
    scope: AiTenantScope,
    ids: readonly string[],
  ): Promise<readonly AiArtifact[]>;
  findById(scope: AiTenantScope, id: string): Promise<AiArtifact | null>;
  findByExecutionId(
    scope: AiTenantScope,
    executionId: string,
  ): Promise<AiArtifact | null>;
  findLatest(
    scope: AiTenantScope,
    companyId: string,
    artifactType: AiArtifactType,
    contactId?: string | null,
  ): Promise<AiArtifact | null>;
  linkDependencies(
    scope: AiTenantScope,
    artifactId: string,
    dependencyArtifactIds: readonly string[],
  ): Promise<void>;
  linkEvidence(
    scope: AiTenantScope,
    artifactId: string,
    evidenceIds: readonly string[],
  ): Promise<void>;
  list(
    scope: AiTenantScope,
    query: AiArtifactListQuery,
  ): Promise<Page<AiArtifact>>;
  listDependencyIds(
    scope: AiTenantScope,
    artifactId: string,
  ): Promise<readonly string[]>;
  listEvidenceIds(
    scope: AiTenantScope,
    artifactId: string,
  ): Promise<readonly string[]>;
}

export interface AppendAiArtifactReviewInput extends AiTenantScope {
  readonly artifactId: string;
  readonly decision: AiArtifactReviewDecision;
  readonly notes: string | null;
  readonly reviewerUserId: string | null;
}

export interface AiArtifactReviewRepository {
  append(input: AppendAiArtifactReviewInput): Promise<AiArtifactReview>;
  findLatest(
    scope: AiTenantScope,
    artifactId: string,
  ): Promise<AiArtifactReview | null>;
  list(
    scope: AiTenantScope,
    artifactId: string,
  ): Promise<readonly AiArtifactReview[]>;
}

export interface CreateAiModelRouteInput extends AiTenantScope {
  readonly agentName: string;
  readonly cachedInputCostPerMillion: number;
  readonly enabled: boolean;
  readonly inputCostPerMillion: number;
  readonly isDefault: boolean;
  readonly maxOutputTokens: number;
  readonly model: string;
  readonly outputCostPerMillion: number;
  readonly provider: AiProvider;
  readonly reasoningEffort: AiReasoningEffort;
  readonly routeKey: string;
}

export interface UpdateAiModelRouteInput {
  readonly cachedInputCostPerMillion?: number;
  readonly enabled?: boolean;
  readonly inputCostPerMillion?: number;
  readonly isDefault?: boolean;
  readonly maxOutputTokens?: number;
  readonly model?: string;
  readonly outputCostPerMillion?: number;
  readonly provider?: AiProvider;
  readonly reasoningEffort?: AiReasoningEffort;
}

export interface AiModelRouteRepository {
  create(input: CreateAiModelRouteInput): Promise<AiModelRoute>;
  findByKey(
    scope: AiTenantScope,
    routeKey: string,
  ): Promise<AiModelRoute | null>;
  list(scope: AiTenantScope): Promise<readonly AiModelRoute[]>;
  listForAgent(
    scope: AiTenantScope,
    agentName: string,
  ): Promise<readonly AiModelRoute[]>;
  update(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    input: UpdateAiModelRouteInput,
  ): Promise<AiModelRoute>;
}

export interface CreateAiExecutionInput extends AiTenantScope {
  readonly agentName: string;
  readonly agentVersion: string;
  readonly approvalStatus: AiApprovalStatus;
  readonly correlationId: string;
  readonly inputHash: string;
  readonly parentExecutionId: string | null;
  readonly promptVersionId: string | null;
  readonly requestedByUserId: string | null;
  readonly rootExecutionId: string | null;
  readonly timeoutMs: number;
}

export interface UpdateAiExecutionInput {
  readonly cachedInputTokens?: number;
  readonly cancellationRequestedAt?: Date | null;
  readonly completionTokens?: number;
  readonly errorCode?: string | null;
  readonly errorMessage?: string | null;
  readonly estimatedCost?: number;
  readonly finishedAt?: Date | null;
  readonly latencyMs?: number | null;
  readonly model?: string | null;
  readonly modelRouteKey?: string | null;
  readonly output?: Prisma.InputJsonValue | null;
  readonly pricingSnapshot?: Prisma.JsonObject;
  readonly promptTokens?: number;
  readonly promptVersionId?: string | null;
  readonly provider?: AiProvider | null;
  readonly reasoningTokens?: number;
  readonly retryCount?: number;
  readonly startedAt?: Date | null;
  readonly status?: AiExecutionStatus;
  readonly totalTokens?: number;
}

export interface AiExecutionListQuery {
  readonly agentName?: string | undefined;
  readonly page: number;
  readonly pageSize: number;
  readonly status?: AiExecutionStatus | undefined;
}

export interface AppendAiExecutionEventInput extends AiTenantScope {
  readonly attempt: number;
  readonly executionId: string;
  readonly metadata: Prisma.JsonObject;
  readonly occurredAt: Date;
  readonly type: AiExecutionEventType;
}

export interface UpsertAiExecutionMemoryInput extends AiTenantScope {
  readonly executionId: string;
  readonly expiresAt: Date;
  readonly key: string;
  readonly value: Prisma.InputJsonValue;
}

export interface AiCostSummary {
  readonly completionTokens: number;
  readonly estimatedCost: number;
  readonly executionCount: number;
  readonly promptTokens: number;
  readonly totalTokens: number;
}

export interface AiExecutionRepository {
  appendEvent(input: AppendAiExecutionEventInput): Promise<AiExecutionEvent>;
  create(input: CreateAiExecutionInput): Promise<AiExecution>;
  findById(scope: AiTenantScope, id: string): Promise<AiExecution | null>;
  linkEvidence(
    scope: AiTenantScope,
    executionId: string,
    evidenceIds: readonly string[],
  ): Promise<void>;
  list(
    scope: AiTenantScope,
    query: AiExecutionListQuery,
  ): Promise<Page<AiExecution>>;
  listChildren(
    scope: AiTenantScope,
    parentExecutionId: string,
  ): Promise<readonly AiExecution[]>;
  listEvents(
    scope: AiTenantScope,
    executionId: string,
  ): Promise<readonly AiExecutionEvent[]>;
  listEvidenceIds(
    scope: AiTenantScope,
    executionId: string,
  ): Promise<readonly string[]>;
  summarizeCost(scope: AiTenantScope): Promise<AiCostSummary>;
  update(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    input: UpdateAiExecutionInput,
  ): Promise<AiExecution>;
}

export interface AiMemoryRepository {
  deleteExpired(scope: AiTenantScope, before: Date): Promise<number>;
  list(
    scope: AiTenantScope,
    executionId: string,
    now: Date,
  ): Promise<readonly AiExecutionMemory[]>;
  upsert(input: UpsertAiExecutionMemoryInput): Promise<AiExecutionMemory>;
}

export interface AiRepositories {
  readonly artifacts: AiArtifactRepository;
  readonly artifactReviews: AiArtifactReviewRepository;
  readonly executions: AiExecutionRepository;
  readonly memory: AiMemoryRepository;
  readonly modelRoutes: AiModelRouteRepository;
  readonly prompts: AiPromptRepository;
}
