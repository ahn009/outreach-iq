import type {
  AiArtifact as PrismaAiArtifact,
  AiArtifactReview as PrismaAiArtifactReview,
  AiExecution as PrismaAiExecution,
  AiExecutionEvent as PrismaAiExecutionEvent,
  AiExecutionMemory as PrismaAiExecutionMemory,
  AiModelRoute as PrismaAiModelRoute,
  AiPrompt as PrismaAiPrompt,
  AiPromptVersion as PrismaAiPromptVersion,
  PrismaClient,
} from "../../generated/prisma/client.js";
import { Prisma } from "../../generated/prisma/client.js";
import {
  aiArtifactSchema,
  aiArtifactReviewSchema,
  aiExecutionEventSchema,
  aiExecutionMemorySchema,
  aiExecutionSchema,
  aiModelRouteSchema,
  aiPromptSchema,
  aiPromptVersionSchema,
  type AiArtifact,
  type AiArtifactReview,
  type AiArtifactType,
  type AiExecution,
  type AiExecutionEvent,
  type AiExecutionMemory,
  type AiModelRoute,
  type AiPrompt,
  type AiPromptVersion,
  type AiTenantScope,
  type Page,
} from "../../domain/index.js";
import { RecordNotFoundError } from "../../errors/record-not-found.js";
import type {
  AiArtifactListQuery,
  AiArtifactRepository,
  AiArtifactReviewRepository,
  AiExecutionListQuery,
  AiExecutionRepository,
  AiCostSummary,
  AiMemoryRepository,
  AiModelRouteRepository,
  AiPromptRepository,
  AppendAiExecutionEventInput,
  AppendAiArtifactReviewInput,
  CreateAiArtifactInput,
  CreateAiExecutionInput,
  CreateAiModelRouteInput,
  CreateAiPromptInput,
  CreateAiPromptVersionInput,
  UpdateAiExecutionInput,
  UpdateAiModelRouteInput,
  UpsertAiExecutionMemoryInput,
} from "../ai-contracts.js";
import { assertVersionedWrite } from "./repository-helpers.js";

type DatabaseClient = Prisma.TransactionClient | PrismaClient;

const toArtifact = (record: PrismaAiArtifact): AiArtifact =>
  aiArtifactSchema.parse({
    ...record,
    estimatedCost: Number(record.estimatedCost),
  });

const toArtifactReview = (record: PrismaAiArtifactReview): AiArtifactReview =>
  aiArtifactReviewSchema.parse(record);

const toPrompt = (record: PrismaAiPrompt): AiPrompt =>
  aiPromptSchema.parse(record);

const toPromptVersion = (record: PrismaAiPromptVersion): AiPromptVersion =>
  aiPromptVersionSchema.parse(record);

const toModelRoute = (record: PrismaAiModelRoute): AiModelRoute =>
  aiModelRouteSchema.parse({
    ...record,
    cachedInputCostPerMillion: Number(record.cachedInputCostPerMillion),
    inputCostPerMillion: Number(record.inputCostPerMillion),
    outputCostPerMillion: Number(record.outputCostPerMillion),
  });

const toExecution = (record: PrismaAiExecution): AiExecution =>
  aiExecutionSchema.parse({
    ...record,
    estimatedCost: Number(record.estimatedCost),
    output: record.output ?? null,
  });

const toEvent = (record: PrismaAiExecutionEvent): AiExecutionEvent =>
  aiExecutionEventSchema.parse(record);

const toMemory = (record: PrismaAiExecutionMemory): AiExecutionMemory =>
  aiExecutionMemorySchema.parse(record);

export class PrismaAiArtifactRepository implements AiArtifactRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async create(input: CreateAiArtifactInput): Promise<AiArtifact> {
    return toArtifact(
      await this.client.aiArtifact.create({
        data: input,
      }),
    );
  }

  public async findByIds(
    scope: AiTenantScope,
    ids: readonly string[],
  ): Promise<readonly AiArtifact[]> {
    if (ids.length === 0) return [];
    const records = await this.client.aiArtifact.findMany({
      orderBy: { createdAt: "asc" },
      where: { ...scope, id: { in: [...new Set(ids)] } },
    });
    return records.map(toArtifact);
  }

  public async findById(
    scope: AiTenantScope,
    id: string,
  ): Promise<AiArtifact | null> {
    const record = await this.client.aiArtifact.findFirst({
      where: { ...scope, id },
    });
    return record === null ? null : toArtifact(record);
  }

  public async findByExecutionId(
    scope: AiTenantScope,
    executionId: string,
  ): Promise<AiArtifact | null> {
    const record = await this.client.aiArtifact.findFirst({
      where: { ...scope, executionId },
    });
    return record === null ? null : toArtifact(record);
  }

  public async findLatest(
    scope: AiTenantScope,
    companyId: string,
    artifactType: AiArtifactType,
    contactId?: string | null,
  ): Promise<AiArtifact | null> {
    const record = await this.client.aiArtifact.findFirst({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      where: {
        ...scope,
        artifactType,
        companyId,
        ...(contactId === undefined ? {} : { contactId }),
      },
    });
    return record === null ? null : toArtifact(record);
  }

  public async linkDependencies(
    scope: AiTenantScope,
    artifactId: string,
    dependencyArtifactIds: readonly string[],
  ): Promise<void> {
    if (dependencyArtifactIds.length === 0) return;
    await this.client.aiArtifactDependency.createMany({
      data: [...new Set(dependencyArtifactIds)].map((dependencyArtifactId) => ({
        ...scope,
        artifactId,
        dependencyArtifactId,
      })),
      skipDuplicates: true,
    });
  }

  public async linkEvidence(
    scope: AiTenantScope,
    artifactId: string,
    evidenceIds: readonly string[],
  ): Promise<void> {
    if (evidenceIds.length === 0) return;
    await this.client.aiArtifactEvidence.createMany({
      data: [...new Set(evidenceIds)].map((evidenceId) => ({
        ...scope,
        artifactId,
        evidenceId,
      })),
      skipDuplicates: true,
    });
  }

  public async list(
    scope: AiTenantScope,
    query: AiArtifactListQuery,
  ): Promise<Page<AiArtifact>> {
    const where: Prisma.AiArtifactWhereInput = {
      ...scope,
      companyId: query.companyId,
      ...(query.artifactType === undefined
        ? {}
        : { artifactType: query.artifactType }),
      ...(query.contactId === undefined ? {} : { contactId: query.contactId }),
    };
    const [records, total] = await Promise.all([
      this.client.aiArtifact.findMany({
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        where,
      }),
      this.client.aiArtifact.count({ where }),
    ]);
    return {
      items: records.map(toArtifact),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  public async listDependencyIds(
    scope: AiTenantScope,
    artifactId: string,
  ): Promise<readonly string[]> {
    const records = await this.client.aiArtifactDependency.findMany({
      orderBy: { createdAt: "asc" },
      select: { dependencyArtifactId: true },
      where: { ...scope, artifactId },
    });
    return records.map(({ dependencyArtifactId }) => dependencyArtifactId);
  }

  public async listEvidenceIds(
    scope: AiTenantScope,
    artifactId: string,
  ): Promise<readonly string[]> {
    const records = await this.client.aiArtifactEvidence.findMany({
      orderBy: { createdAt: "asc" },
      select: { evidenceId: true },
      where: { ...scope, artifactId },
    });
    return records.map(({ evidenceId }) => evidenceId);
  }
}

export class PrismaAiArtifactReviewRepository implements AiArtifactReviewRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async append(
    input: AppendAiArtifactReviewInput,
  ): Promise<AiArtifactReview> {
    return toArtifactReview(
      await this.client.aiArtifactReview.create({ data: input }),
    );
  }

  public async findLatest(
    scope: AiTenantScope,
    artifactId: string,
  ): Promise<AiArtifactReview | null> {
    const record = await this.client.aiArtifactReview.findFirst({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      where: { ...scope, artifactId },
    });
    return record === null ? null : toArtifactReview(record);
  }

  public async list(
    scope: AiTenantScope,
    artifactId: string,
  ): Promise<readonly AiArtifactReview[]> {
    const records = await this.client.aiArtifactReview.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      where: { ...scope, artifactId },
    });
    return records.map(toArtifactReview);
  }
}

export class PrismaAiPromptRepository implements AiPromptRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async create(input: CreateAiPromptInput): Promise<AiPrompt> {
    return toPrompt(
      await this.client.aiPrompt.create({
        data: input,
      }),
    );
  }

  public async createVersion(
    input: CreateAiPromptVersionInput,
  ): Promise<AiPromptVersion> {
    return toPromptVersion(
      await this.client.aiPromptVersion.create({
        data: {
          ...input,
          variables: input.variables,
        },
      }),
    );
  }

  public async findByKey(
    scope: AiTenantScope,
    key: string,
  ): Promise<AiPrompt | null> {
    const record = await this.client.aiPrompt.findFirst({
      where: {
        ...scope,
        deletedAt: null,
        key,
      },
    });
    return record === null ? null : toPrompt(record);
  }

  public async findVersionById(
    scope: AiTenantScope,
    id: string,
  ): Promise<AiPromptVersion | null> {
    const record = await this.client.aiPromptVersion.findFirst({
      where: { ...scope, id },
    });
    return record === null ? null : toPromptVersion(record);
  }

  public async findVersionByTag(
    scope: AiTenantScope,
    promptId: string,
    versionTag: string,
  ): Promise<AiPromptVersion | null> {
    const record = await this.client.aiPromptVersion.findFirst({
      where: { ...scope, promptId, versionTag },
    });
    return record === null ? null : toPromptVersion(record);
  }

  public async list(scope: AiTenantScope): Promise<readonly AiPrompt[]> {
    const records = await this.client.aiPrompt.findMany({
      orderBy: { key: "asc" },
      where: { ...scope, deletedAt: null },
    });
    return records.map(toPrompt);
  }

  public async listVersions(
    scope: AiTenantScope,
    promptId: string,
  ): Promise<readonly AiPromptVersion[]> {
    const records = await this.client.aiPromptVersion.findMany({
      orderBy: { createdAt: "desc" },
      where: { ...scope, promptId },
    });
    return records.map(toPromptVersion);
  }
}

export class PrismaAiModelRouteRepository implements AiModelRouteRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async create(input: CreateAiModelRouteInput): Promise<AiModelRoute> {
    return toModelRoute(
      await this.client.aiModelRoute.create({
        data: input,
      }),
    );
  }

  public async findByKey(
    scope: AiTenantScope,
    routeKey: string,
  ): Promise<AiModelRoute | null> {
    const record = await this.client.aiModelRoute.findFirst({
      where: { ...scope, deletedAt: null, routeKey },
    });
    return record === null ? null : toModelRoute(record);
  }

  public async list(scope: AiTenantScope): Promise<readonly AiModelRoute[]> {
    const records = await this.client.aiModelRoute.findMany({
      orderBy: [{ agentName: "asc" }, { routeKey: "asc" }],
      where: { ...scope, deletedAt: null },
    });
    return records.map(toModelRoute);
  }

  public async listForAgent(
    scope: AiTenantScope,
    agentName: string,
  ): Promise<readonly AiModelRoute[]> {
    const records = await this.client.aiModelRoute.findMany({
      orderBy: [{ isDefault: "desc" }, { routeKey: "asc" }],
      where: {
        ...scope,
        agentName,
        deletedAt: null,
        enabled: true,
      },
    });
    return records.map(toModelRoute);
  }

  public async update(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    input: UpdateAiModelRouteInput,
  ): Promise<AiModelRoute> {
    const result = await this.client.aiModelRoute.updateMany({
      data: {
        ...input,
        version: { increment: 1 },
      },
      where: {
        ...scope,
        deletedAt: null,
        id,
        version: expectedVersion,
      },
    });
    assertVersionedWrite(result.count, "AI model route", id);
    const updated = await this.client.aiModelRoute.findFirst({
      where: { ...scope, id },
    });
    if (updated === null) throw new RecordNotFoundError("AI model route", id);
    return toModelRoute(updated);
  }
}

export class PrismaAiExecutionRepository implements AiExecutionRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async appendEvent(
    input: AppendAiExecutionEventInput,
  ): Promise<AiExecutionEvent> {
    for (let retry = 0; retry < 3; retry += 1) {
      const latest = await this.client.aiExecutionEvent.aggregate({
        _max: { sequence: true },
        where: {
          executionId: input.executionId,
          organizationId: input.organizationId,
          workspaceId: input.workspaceId,
        },
      });
      try {
        return toEvent(
          await this.client.aiExecutionEvent.create({
            data: {
              ...input,
              sequence: (latest._max.sequence ?? 0) + 1,
            },
          }),
        );
      } catch (error: unknown) {
        if (
          retry === 2 ||
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          error.code !== "P2002"
        ) {
          throw error;
        }
      }
    }
    throw new Error("Unable to append AI execution event.");
  }

  public async create(input: CreateAiExecutionInput): Promise<AiExecution> {
    return toExecution(
      await this.client.aiExecution.create({
        data: input,
      }),
    );
  }

  public async findById(
    scope: AiTenantScope,
    id: string,
  ): Promise<AiExecution | null> {
    const record = await this.client.aiExecution.findFirst({
      where: { ...scope, id },
    });
    return record === null ? null : toExecution(record);
  }

  public async linkEvidence(
    scope: AiTenantScope,
    executionId: string,
    evidenceIds: readonly string[],
  ): Promise<void> {
    if (evidenceIds.length === 0) return;
    await this.client.aiExecutionEvidence.createMany({
      data: evidenceIds.map((evidenceId) => ({
        ...scope,
        evidenceId,
        executionId,
      })),
      skipDuplicates: true,
    });
  }

  public async list(
    scope: AiTenantScope,
    query: AiExecutionListQuery,
  ): Promise<Page<AiExecution>> {
    const where: Prisma.AiExecutionWhereInput = {
      ...scope,
      ...(query.agentName === undefined ? {} : { agentName: query.agentName }),
      ...(query.status === undefined ? {} : { status: query.status }),
    };
    const [records, total] = await Promise.all([
      this.client.aiExecution.findMany({
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        where,
      }),
      this.client.aiExecution.count({ where }),
    ]);
    return {
      items: records.map(toExecution),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  public async listChildren(
    scope: AiTenantScope,
    parentExecutionId: string,
  ): Promise<readonly AiExecution[]> {
    const records = await this.client.aiExecution.findMany({
      orderBy: { createdAt: "asc" },
      where: { ...scope, parentExecutionId },
    });
    return records.map(toExecution);
  }

  public async listEvents(
    scope: AiTenantScope,
    executionId: string,
  ): Promise<readonly AiExecutionEvent[]> {
    const records = await this.client.aiExecutionEvent.findMany({
      orderBy: { sequence: "asc" },
      where: { ...scope, executionId },
    });
    return records.map(toEvent);
  }

  public async listEvidenceIds(
    scope: AiTenantScope,
    executionId: string,
  ): Promise<readonly string[]> {
    const records = await this.client.aiExecutionEvidence.findMany({
      orderBy: { createdAt: "asc" },
      select: { evidenceId: true },
      where: { ...scope, executionId },
    });
    return records.map(({ evidenceId }) => evidenceId);
  }

  public async summarizeCost(scope: AiTenantScope): Promise<AiCostSummary> {
    const aggregate = await this.client.aiExecution.aggregate({
      _count: { id: true },
      _sum: {
        completionTokens: true,
        estimatedCost: true,
        promptTokens: true,
        totalTokens: true,
      },
      where: {
        ...scope,
        status: { in: ["succeeded", "succeeded_with_fallback"] },
      },
    });
    return {
      completionTokens: aggregate._sum.completionTokens ?? 0,
      estimatedCost: Number(aggregate._sum.estimatedCost ?? 0),
      executionCount: aggregate._count.id,
      promptTokens: aggregate._sum.promptTokens ?? 0,
      totalTokens: aggregate._sum.totalTokens ?? 0,
    };
  }

  public async update(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    input: UpdateAiExecutionInput,
  ): Promise<AiExecution> {
    const { output, ...updates } = input;
    const data: Prisma.AiExecutionUpdateManyMutationInput = {
      ...updates,
      ...(output === undefined
        ? {}
        : { output: output === null ? Prisma.DbNull : output }),
      version: { increment: 1 },
    };
    const result = await this.client.aiExecution.updateMany({
      data,
      where: { ...scope, id, version: expectedVersion },
    });
    assertVersionedWrite(result.count, "AI execution", id);
    const updated = await this.client.aiExecution.findFirst({
      where: { ...scope, id },
    });
    if (updated === null) throw new RecordNotFoundError("AI execution", id);
    return toExecution(updated);
  }
}

export class PrismaAiMemoryRepository implements AiMemoryRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async deleteExpired(
    scope: AiTenantScope,
    before: Date,
  ): Promise<number> {
    const result = await this.client.aiExecutionMemory.deleteMany({
      where: { ...scope, expiresAt: { lte: before } },
    });
    return result.count;
  }

  public async list(
    scope: AiTenantScope,
    executionId: string,
    now: Date,
  ): Promise<readonly AiExecutionMemory[]> {
    const records = await this.client.aiExecutionMemory.findMany({
      orderBy: { key: "asc" },
      where: { ...scope, executionId, expiresAt: { gt: now } },
    });
    return records.map(toMemory);
  }

  public async upsert(
    input: UpsertAiExecutionMemoryInput,
  ): Promise<AiExecutionMemory> {
    return toMemory(
      await this.client.aiExecutionMemory.upsert({
        create: input,
        update: {
          expiresAt: input.expiresAt,
          value: input.value,
        },
        where: {
          executionId_key: {
            executionId: input.executionId,
            key: input.key,
          },
        },
      }),
    );
  }
}
