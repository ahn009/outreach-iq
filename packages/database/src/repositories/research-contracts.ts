import type {
  Page,
  ResearchAttempt,
  ResearchAttemptStatus,
  ResearchDiscoveryMethod,
  ResearchError,
  ResearchErrorStage,
  ResearchEvidence,
  ResearchEvidenceType,
  ResearchExtractionMethod,
  ResearchFact,
  ResearchFactType,
  ResearchFetchMethod,
  ResearchJob,
  ResearchJobStatus,
  ResearchProfile,
  ResearchProfileStatus,
  ResearchSnapshot,
  ResearchSource,
  ResearchSourceType,
  SourceMetadata,
} from "../domain/index.js";
import type { Prisma } from "../generated/prisma/client.js";

export interface ResearchTenantScope {
  readonly organizationId: string;
  readonly workspaceId: string;
}

export interface ResearchJobListQuery {
  readonly companyId?: string | undefined;
  readonly page: number;
  readonly pageSize: number;
  readonly status?: ResearchJobStatus | undefined;
}

export interface CreateResearchJobInput extends ResearchTenantScope {
  readonly companyId: string;
  readonly correlationId: string;
  readonly maxSources: number;
  readonly requestedByUserId: string | null;
  readonly rootUrl: string;
}

export interface UpdateResearchJobInput {
  readonly errorsCount?: number;
  readonly factsCreated?: number;
  readonly finishedAt?: Date | null;
  readonly snapshotsCreated?: number;
  readonly sourcesDiscovered?: number;
  readonly sourcesProcessed?: number;
  readonly startedAt?: Date | null;
  readonly status?: ResearchJobStatus;
}

export interface ResearchJobRepository {
  create(input: CreateResearchJobInput): Promise<ResearchJob>;
  findById(scope: ResearchTenantScope, id: string): Promise<ResearchJob | null>;
  list(
    scope: ResearchTenantScope,
    query: ResearchJobListQuery,
  ): Promise<Page<ResearchJob>>;
  update(
    scope: ResearchTenantScope,
    id: string,
    expectedVersion: number,
    input: UpdateResearchJobInput,
  ): Promise<ResearchJob>;
}

export interface CreateResearchSourceInput extends ResearchTenantScope {
  readonly canonicalUrl: string;
  readonly companyId: string;
  readonly discoveryMethod: ResearchDiscoveryMethod;
  readonly normalizedCanonicalUrl: string;
  readonly normalizedHost: string;
  readonly originalUrl: string;
  readonly sourceType: ResearchSourceType;
}

export interface ResearchSourceRepository {
  createOrGet(input: CreateResearchSourceInput): Promise<ResearchSource>;
  findById(
    scope: ResearchTenantScope,
    id: string,
  ): Promise<ResearchSource | null>;
  listByCompany(
    scope: ResearchTenantScope,
    companyId: string,
  ): Promise<readonly ResearchSource[]>;
  markFetched(
    scope: ResearchTenantScope,
    id: string,
    fetchedAt: Date,
  ): Promise<void>;
}

export interface CreateResearchAttemptInput extends ResearchTenantScope {
  readonly attemptNumber: number;
  readonly fetchMethod: ResearchFetchMethod;
  readonly requestedUrl: string;
  readonly researchJobId: string;
  readonly sourceId: string | null;
}

export interface FinishResearchAttemptInput {
  readonly durationMs: number;
  readonly finishedAt: Date;
  readonly httpStatus: number | null;
  readonly retryable: boolean;
  readonly status: Exclude<ResearchAttemptStatus, "running">;
}

export interface CreateResearchSnapshotInput extends ResearchTenantScope {
  readonly attemptId: string;
  readonly canonicalUrl: string;
  readonly characterEncoding: string | null;
  readonly contentHash: string;
  readonly contentType: string;
  readonly duplicateOfSnapshotId: string | null;
  readonly extractedMarkdown: string;
  readonly extractionVersion: string;
  readonly fetchDurationMs: number;
  readonly fetchedAt: Date;
  readonly fetchMethod: ResearchFetchMethod;
  readonly httpStatus: number;
  readonly language: string | null;
  readonly originalUrl: string;
  readonly qualityScore: number;
  readonly rawByteLength: number;
  readonly rawStorageKey: string;
  readonly redirectChain: Prisma.JsonArray;
  readonly researchJobId: string;
  readonly responseHeaders: Prisma.JsonObject;
  readonly sourceId: string;
  readonly storedByteLength: number;
}

export interface CreateSourceMetadataInput extends ResearchTenantScope {
  readonly author: string | null;
  readonly canonicalUrl: string | null;
  readonly description: string | null;
  readonly headings: Prisma.JsonArray;
  readonly images: Prisma.JsonArray;
  readonly internalLinks: Prisma.JsonArray;
  readonly jsonLd: Prisma.JsonArray;
  readonly microdata: Prisma.JsonArray;
  readonly modifiedAt: Date | null;
  readonly navigation: Prisma.JsonArray;
  readonly openGraph: Prisma.JsonObject;
  readonly publishedAt: Date | null;
  readonly robots: readonly string[];
  readonly snapshotId: string;
  readonly socialLinks: Prisma.JsonArray;
  readonly title: string | null;
}

export interface CreateResearchFactInput extends ResearchTenantScope {
  readonly companyId: string;
  readonly confidence: number;
  readonly displayValue: string;
  readonly extractionMethod: ResearchExtractionMethod;
  readonly factType: ResearchFactType;
  readonly fingerprint: string;
  readonly observedAt: Date;
  readonly profileId: string;
  readonly researchJobId: string;
  readonly snapshotId: string;
  readonly sourceId: string;
  readonly value: Prisma.JsonValue;
}

export interface CreateResearchEvidenceInput extends ResearchTenantScope {
  readonly confidence: number;
  readonly evidenceType: ResearchEvidenceType;
  readonly excerpt: string;
  readonly extractionMethod: ResearchExtractionMethod;
  readonly factId: string;
  readonly fingerprint: string;
  readonly locator: Prisma.JsonObject;
  readonly observedAt: Date;
  readonly snapshotId: string;
  readonly sourceId: string;
  readonly sourceUrl: string;
}

export interface CreateResearchErrorInput extends ResearchTenantScope {
  readonly attemptId: string | null;
  readonly code: string;
  readonly details: Prisma.JsonObject;
  readonly message: string;
  readonly occurredAt: Date;
  readonly requestedUrl: string | null;
  readonly researchJobId: string;
  readonly retryable: boolean;
  readonly sourceId: string | null;
  readonly stage: ResearchErrorStage;
}

export interface ResearchRecordRepository {
  createAttempt(input: CreateResearchAttemptInput): Promise<ResearchAttempt>;
  finishAttempt(
    scope: ResearchTenantScope,
    id: string,
    input: FinishResearchAttemptInput,
  ): Promise<ResearchAttempt>;
  createSnapshot(input: CreateResearchSnapshotInput): Promise<ResearchSnapshot>;
  findSnapshotById(
    scope: ResearchTenantScope,
    id: string,
  ): Promise<ResearchSnapshot | null>;
  findLatestSnapshotByHash(
    scope: ResearchTenantScope,
    contentHash: string,
  ): Promise<ResearchSnapshot | null>;
  createMetadata(input: CreateSourceMetadataInput): Promise<SourceMetadata>;
  createFact(input: CreateResearchFactInput): Promise<ResearchFact>;
  createEvidence(input: CreateResearchEvidenceInput): Promise<ResearchEvidence>;
  findEvidenceById(
    scope: ResearchTenantScope,
    id: string,
  ): Promise<ResearchEvidence | null>;
  findFactById(
    scope: ResearchTenantScope,
    id: string,
  ): Promise<ResearchFact | null>;
  createError(input: CreateResearchErrorInput): Promise<ResearchError>;
  listAttemptsByJob(
    scope: ResearchTenantScope,
    researchJobId: string,
  ): Promise<readonly ResearchAttempt[]>;
  listErrorsByJob(
    scope: ResearchTenantScope,
    researchJobId: string,
  ): Promise<readonly ResearchError[]>;
  listEvidenceByJob(
    scope: ResearchTenantScope,
    researchJobId: string,
  ): Promise<readonly ResearchEvidence[]>;
  listSnapshotsByJob(
    scope: ResearchTenantScope,
    researchJobId: string,
  ): Promise<readonly ResearchSnapshot[]>;
}

export interface UpdateResearchProfileInput {
  readonly factCount: number;
  readonly lastResearchedAt: Date;
  readonly lastResearchJobId: string;
  readonly sourceCount: number;
  readonly status: ResearchProfileStatus;
}

export interface ResearchProfileRepository {
  getOrCreate(
    scope: ResearchTenantScope,
    companyId: string,
  ): Promise<ResearchProfile>;
  findByCompany(
    scope: ResearchTenantScope,
    companyId: string,
  ): Promise<ResearchProfile | null>;
  listFacts(
    scope: ResearchTenantScope,
    profileId: string,
  ): Promise<readonly ResearchFact[]>;
  update(
    scope: ResearchTenantScope,
    id: string,
    input: UpdateResearchProfileInput,
  ): Promise<ResearchProfile>;
}

export interface ResearchRepositories {
  readonly jobs: ResearchJobRepository;
  readonly profiles: ResearchProfileRepository;
  readonly records: ResearchRecordRepository;
  readonly sources: ResearchSourceRepository;
}
