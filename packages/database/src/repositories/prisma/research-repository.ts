import {
  researchAttemptSchema,
  researchErrorSchema,
  researchEvidenceSchema,
  researchFactSchema,
  researchJobSchema,
  researchProfileSchema,
  researchSnapshotSchema,
  researchSourceSchema,
  sourceMetadataSchema,
  type Page,
  type ResearchAttempt,
  type ResearchError,
  type ResearchEvidence,
  type ResearchFact,
  type ResearchJob,
  type ResearchProfile,
  type ResearchSnapshot,
  type ResearchSource,
  type SourceMetadata,
} from "../../domain/index.js";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { OptimisticConcurrencyError } from "../../errors/optimistic-concurrency.js";
import type {
  CreateResearchAttemptInput,
  CreateResearchErrorInput,
  CreateResearchEvidenceInput,
  CreateResearchFactInput,
  CreateResearchJobInput,
  CreateResearchSnapshotInput,
  CreateResearchSourceInput,
  CreateSourceMetadataInput,
  FinishResearchAttemptInput,
  ResearchJobListQuery,
  ResearchJobRepository,
  ResearchProfileRepository,
  ResearchRecordRepository,
  ResearchSourceRepository,
  ResearchTenantScope,
  UpdateResearchJobInput,
  UpdateResearchProfileInput,
} from "../research-contracts.js";
import { toPrismaJson } from "./repository-helpers.js";

type ResearchPrismaClient = Prisma.TransactionClient | PrismaClient;

const parseJob = (value: unknown): ResearchJob =>
  researchJobSchema.parse(value);
const parseSource = (value: unknown): ResearchSource =>
  researchSourceSchema.parse(value);
const parseAttempt = (value: unknown): ResearchAttempt =>
  researchAttemptSchema.parse(value);
const parseSnapshot = (value: unknown): ResearchSnapshot =>
  researchSnapshotSchema.parse(value);
const parseMetadata = (value: unknown): SourceMetadata =>
  sourceMetadataSchema.parse(value);
const parseFact = (value: unknown): ResearchFact =>
  researchFactSchema.parse(value);
const parseEvidence = (value: unknown): ResearchEvidence =>
  researchEvidenceSchema.parse(value);
const parseProfile = (value: unknown): ResearchProfile =>
  researchProfileSchema.parse(value);
const parseError = (value: unknown): ResearchError =>
  researchErrorSchema.parse(value);

export class PrismaResearchJobRepository implements ResearchJobRepository {
  public constructor(private readonly client: ResearchPrismaClient) {}

  public async create(input: CreateResearchJobInput): Promise<ResearchJob> {
    return parseJob(await this.client.researchJob.create({ data: input }));
  }

  public async findById(
    scope: ResearchTenantScope,
    id: string,
  ): Promise<ResearchJob | null> {
    const job = await this.client.researchJob.findFirst({
      where: { ...scope, deletedAt: null, id },
    });
    return job === null ? null : parseJob(job);
  }

  public async list(
    scope: ResearchTenantScope,
    query: ResearchJobListQuery,
  ): Promise<Page<ResearchJob>> {
    const where: Prisma.ResearchJobWhereInput = {
      ...scope,
      deletedAt: null,
    };
    if (query.companyId !== undefined) where.companyId = query.companyId;
    if (query.status !== undefined) where.status = query.status;
    const [items, total] = await Promise.all([
      this.client.researchJob.findMany({
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        where,
      }),
      this.client.researchJob.count({ where }),
    ]);
    return {
      items: items.map(parseJob),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  public async update(
    scope: ResearchTenantScope,
    id: string,
    expectedVersion: number,
    input: UpdateResearchJobInput,
  ): Promise<ResearchJob> {
    const result = await this.client.researchJob.updateMany({
      data: { ...input, version: { increment: 1 } },
      where: { ...scope, deletedAt: null, id, version: expectedVersion },
    });
    if (result.count !== 1) {
      throw new OptimisticConcurrencyError("ResearchJob", id);
    }
    const job = await this.findById(scope, id);
    if (job === null) {
      throw new OptimisticConcurrencyError("ResearchJob", id);
    }
    return job;
  }
}

export class PrismaResearchSourceRepository implements ResearchSourceRepository {
  public constructor(private readonly client: ResearchPrismaClient) {}

  public async createOrGet(
    input: CreateResearchSourceInput,
  ): Promise<ResearchSource> {
    const existing = await this.client.researchSource.findFirst({
      where: {
        companyId: input.companyId,
        deletedAt: null,
        normalizedCanonicalUrl: input.normalizedCanonicalUrl,
        organizationId: input.organizationId,
        workspaceId: input.workspaceId,
      },
    });
    if (existing !== null) return parseSource(existing);
    try {
      return parseSource(
        await this.client.researchSource.create({ data: input }),
      );
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const concurrent = await this.client.researchSource.findFirst({
          where: {
            companyId: input.companyId,
            deletedAt: null,
            normalizedCanonicalUrl: input.normalizedCanonicalUrl,
            organizationId: input.organizationId,
            workspaceId: input.workspaceId,
          },
        });
        if (concurrent !== null) return parseSource(concurrent);
      }
      throw error;
    }
  }

  public async findById(
    scope: ResearchTenantScope,
    id: string,
  ): Promise<ResearchSource | null> {
    const source = await this.client.researchSource.findFirst({
      where: { ...scope, deletedAt: null, id },
    });
    return source === null ? null : parseSource(source);
  }

  public async listByCompany(
    scope: ResearchTenantScope,
    companyId: string,
  ): Promise<readonly ResearchSource[]> {
    const sources = await this.client.researchSource.findMany({
      orderBy: { firstDiscoveredAt: "asc" },
      where: { ...scope, companyId, deletedAt: null },
    });
    return sources.map(parseSource);
  }

  public async markFetched(
    scope: ResearchTenantScope,
    id: string,
    fetchedAt: Date,
  ): Promise<void> {
    await this.client.researchSource.updateMany({
      data: { lastFetchedAt: fetchedAt, version: { increment: 1 } },
      where: { ...scope, deletedAt: null, id },
    });
  }
}

export class PrismaResearchRecordRepository implements ResearchRecordRepository {
  public constructor(private readonly client: ResearchPrismaClient) {}

  public async createAttempt(
    input: CreateResearchAttemptInput,
  ): Promise<ResearchAttempt> {
    return parseAttempt(
      await this.client.researchAttempt.create({ data: input }),
    );
  }

  public async finishAttempt(
    scope: ResearchTenantScope,
    id: string,
    input: FinishResearchAttemptInput,
  ): Promise<ResearchAttempt> {
    const attempt = await this.client.researchAttempt.update({
      data: { ...input, version: { increment: 1 } },
      where: {
        id,
        organizationId: scope.organizationId,
        workspaceId: scope.workspaceId,
      },
    });
    return parseAttempt(attempt);
  }

  public async createSnapshot(
    input: CreateResearchSnapshotInput,
  ): Promise<ResearchSnapshot> {
    return parseSnapshot(
      await this.client.researchSnapshot.create({
        data: {
          ...input,
          redirectChain: toPrismaJson(input.redirectChain),
          responseHeaders: toPrismaJson(input.responseHeaders),
        },
      }),
    );
  }

  public async findSnapshotById(
    scope: ResearchTenantScope,
    id: string,
  ): Promise<ResearchSnapshot | null> {
    const snapshot = await this.client.researchSnapshot.findFirst({
      where: { ...scope, id },
    });
    return snapshot === null ? null : parseSnapshot(snapshot);
  }

  public async findLatestSnapshotByHash(
    scope: ResearchTenantScope,
    contentHash: string,
  ): Promise<ResearchSnapshot | null> {
    const snapshot = await this.client.researchSnapshot.findFirst({
      orderBy: { fetchedAt: "desc" },
      where: { ...scope, contentHash },
    });
    return snapshot === null ? null : parseSnapshot(snapshot);
  }

  public async createMetadata(
    input: CreateSourceMetadataInput,
  ): Promise<SourceMetadata> {
    return parseMetadata(
      await this.client.sourceMetadata.create({
        data: {
          ...input,
          headings: toPrismaJson(input.headings),
          images: toPrismaJson(input.images),
          internalLinks: toPrismaJson(input.internalLinks),
          jsonLd: toPrismaJson(input.jsonLd),
          microdata: toPrismaJson(input.microdata),
          navigation: toPrismaJson(input.navigation),
          openGraph: toPrismaJson(input.openGraph),
          robots: [...input.robots],
          socialLinks: toPrismaJson(input.socialLinks),
        },
      }),
    );
  }

  public async createFact(
    input: CreateResearchFactInput,
  ): Promise<ResearchFact> {
    return parseFact(
      await this.client.researchFact.create({
        data: { ...input, value: toPrismaJson(input.value) },
      }),
    );
  }

  public async createEvidence(
    input: CreateResearchEvidenceInput,
  ): Promise<ResearchEvidence> {
    return parseEvidence(
      await this.client.researchEvidence.create({
        data: { ...input, locator: toPrismaJson(input.locator) },
      }),
    );
  }

  public async findEvidenceById(
    scope: ResearchTenantScope,
    id: string,
  ): Promise<ResearchEvidence | null> {
    const evidence = await this.client.researchEvidence.findFirst({
      where: { ...scope, id },
    });
    return evidence === null ? null : parseEvidence(evidence);
  }

  public async findFactById(
    scope: ResearchTenantScope,
    id: string,
  ): Promise<ResearchFact | null> {
    const fact = await this.client.researchFact.findFirst({
      where: { ...scope, id },
    });
    return fact === null ? null : parseFact(fact);
  }

  public async createError(
    input: CreateResearchErrorInput,
  ): Promise<ResearchError> {
    return parseError(
      await this.client.researchError.create({
        data: { ...input, details: toPrismaJson(input.details) },
      }),
    );
  }

  public async listAttemptsByJob(
    scope: ResearchTenantScope,
    researchJobId: string,
  ): Promise<readonly ResearchAttempt[]> {
    const attempts = await this.client.researchAttempt.findMany({
      orderBy: { createdAt: "asc" },
      where: { ...scope, researchJobId },
    });
    return attempts.map(parseAttempt);
  }

  public async listErrorsByJob(
    scope: ResearchTenantScope,
    researchJobId: string,
  ): Promise<readonly ResearchError[]> {
    const errors = await this.client.researchError.findMany({
      orderBy: { occurredAt: "asc" },
      where: { ...scope, researchJobId },
    });
    return errors.map(parseError);
  }

  public async listEvidenceByJob(
    scope: ResearchTenantScope,
    researchJobId: string,
  ): Promise<readonly ResearchEvidence[]> {
    const evidence = await this.client.researchEvidence.findMany({
      orderBy: { createdAt: "asc" },
      where: { ...scope, fact: { researchJobId } },
    });
    return evidence.map(parseEvidence);
  }

  public async listSnapshotsByJob(
    scope: ResearchTenantScope,
    researchJobId: string,
  ): Promise<readonly ResearchSnapshot[]> {
    const snapshots = await this.client.researchSnapshot.findMany({
      orderBy: { fetchedAt: "asc" },
      where: { ...scope, researchJobId },
    });
    return snapshots.map(parseSnapshot);
  }
}

export class PrismaResearchProfileRepository implements ResearchProfileRepository {
  public constructor(private readonly client: ResearchPrismaClient) {}

  public async getOrCreate(
    scope: ResearchTenantScope,
    companyId: string,
  ): Promise<ResearchProfile> {
    const existing = await this.findByCompany(scope, companyId);
    if (existing !== null) return existing;
    try {
      return parseProfile(
        await this.client.researchProfile.create({
          data: { ...scope, companyId },
        }),
      );
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const concurrent = await this.findByCompany(scope, companyId);
        if (concurrent !== null) return concurrent;
      }
      throw error;
    }
  }

  public async findByCompany(
    scope: ResearchTenantScope,
    companyId: string,
  ): Promise<ResearchProfile | null> {
    const profile = await this.client.researchProfile.findFirst({
      where: { ...scope, companyId, deletedAt: null },
    });
    return profile === null ? null : parseProfile(profile);
  }

  public async listFacts(
    scope: ResearchTenantScope,
    profileId: string,
  ): Promise<readonly ResearchFact[]> {
    const facts = await this.client.researchFact.findMany({
      orderBy: { createdAt: "desc" },
      where: { ...scope, profileId },
    });
    return facts.map(parseFact);
  }

  public async update(
    scope: ResearchTenantScope,
    id: string,
    input: UpdateResearchProfileInput,
  ): Promise<ResearchProfile> {
    const profile = await this.client.researchProfile.update({
      data: { ...input, version: { increment: 1 } },
      where: {
        id,
        organizationId: scope.organizationId,
        workspaceId: scope.workspaceId,
      },
    });
    return parseProfile(profile);
  }
}
