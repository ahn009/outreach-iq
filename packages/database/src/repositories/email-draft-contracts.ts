import type {
  AiTenantScope,
  EmailDraft,
  EmailDraftArtifactRole,
  EmailDraftLifecycleAction,
  EmailDraftLifecycleEvent,
  EmailDraftListQuery,
  EmailDraftStatus,
  EmailDraftVersion,
  EmailDraftVersionArtifact,
  EmailDraftVersionEvidence,
  EmailDraftVersionPrompt,
  Page,
} from "../domain/index.js";

export interface CreateEmailDraftInput extends AiTenantScope {
  readonly companyId: string;
  readonly contactId: string;
  readonly createdByUserId: string | null;
  readonly strategyArtifactId: string;
}

export interface UpdateEmailDraftStateInput {
  readonly currentVersionNumber?: number;
  readonly status?: EmailDraftStatus;
}

export interface EmailDraftRepository {
  create(input: CreateEmailDraftInput): Promise<EmailDraft>;
  findById(scope: AiTenantScope, id: string): Promise<EmailDraft | null>;
  list(
    scope: AiTenantScope,
    query: EmailDraftListQuery,
  ): Promise<Page<EmailDraft>>;
  updateState(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    input: UpdateEmailDraftStateInput,
  ): Promise<EmailDraft>;
}

export interface CreateEmailDraftVersionInput extends AiTenantScope {
  readonly cachedInputTokens: number;
  readonly completionTokens: number;
  readonly draftId: string;
  readonly estimatedCost: number;
  readonly promptTokens: number;
  readonly reasoningTokens: number;
  readonly selectedCtaRank: number;
  readonly selectedOpeningRank: number;
  readonly selectedSubjectRank: number;
  readonly totalLatencyMs: number;
  readonly totalTokens: number;
  readonly versionNumber: number;
}

export interface EmailDraftVersionRepository {
  create(input: CreateEmailDraftVersionInput): Promise<EmailDraftVersion>;
  findByNumber(
    scope: AiTenantScope,
    draftId: string,
    versionNumber: number,
  ): Promise<EmailDraftVersion | null>;
  linkArtifacts(
    scope: AiTenantScope,
    draftVersionId: string,
    links: ReadonlyArray<{
      readonly artifactId: string;
      readonly role: EmailDraftArtifactRole;
    }>,
  ): Promise<void>;
  linkEvidence(
    scope: AiTenantScope,
    draftVersionId: string,
    evidenceIds: readonly string[],
  ): Promise<void>;
  linkPrompts(
    scope: AiTenantScope,
    draftVersionId: string,
    links: ReadonlyArray<{
      readonly agentName: string;
      readonly promptVersionId: string;
    }>,
  ): Promise<void>;
  list(
    scope: AiTenantScope,
    draftId: string,
  ): Promise<readonly EmailDraftVersion[]>;
  listArtifacts(
    scope: AiTenantScope,
    draftVersionId: string,
  ): Promise<readonly EmailDraftVersionArtifact[]>;
  listEvidence(
    scope: AiTenantScope,
    draftVersionId: string,
  ): Promise<readonly EmailDraftVersionEvidence[]>;
  listPrompts(
    scope: AiTenantScope,
    draftVersionId: string,
  ): Promise<readonly EmailDraftVersionPrompt[]>;
}

export interface AppendEmailDraftLifecycleEventInput extends AiTenantScope {
  readonly action: EmailDraftLifecycleAction;
  readonly actorUserId: string | null;
  readonly draftId: string;
  readonly draftVersionId: string;
  readonly fromStatus: EmailDraftStatus | null;
  readonly notes: string | null;
  readonly toStatus: EmailDraftStatus;
}

export interface EmailDraftLifecycleRepository {
  append(
    input: AppendEmailDraftLifecycleEventInput,
  ): Promise<EmailDraftLifecycleEvent>;
  list(
    scope: AiTenantScope,
    draftId: string,
  ): Promise<readonly EmailDraftLifecycleEvent[]>;
}

export interface EmailDraftRepositories {
  readonly drafts: EmailDraftRepository;
  readonly lifecycle: EmailDraftLifecycleRepository;
  readonly versions: EmailDraftVersionRepository;
}
