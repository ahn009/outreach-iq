import type {
  EmailDraft as PrismaEmailDraft,
  EmailDraftLifecycleEvent as PrismaEmailDraftLifecycleEvent,
  EmailDraftVersion as PrismaEmailDraftVersion,
  EmailDraftVersionArtifact as PrismaEmailDraftVersionArtifact,
  EmailDraftVersionEvidence as PrismaEmailDraftVersionEvidence,
  EmailDraftVersionPrompt as PrismaEmailDraftVersionPrompt,
  Prisma,
  PrismaClient,
} from "../../generated/prisma/client.js";
import {
  emailDraftLifecycleEventSchema,
  emailDraftSchema,
  emailDraftVersionArtifactSchema,
  emailDraftVersionEvidenceSchema,
  emailDraftVersionPromptSchema,
  emailDraftVersionSchema,
  type AiTenantScope,
  type EmailDraft,
  type EmailDraftLifecycleEvent,
  type EmailDraftListQuery,
  type EmailDraftVersion,
  type EmailDraftVersionArtifact,
  type EmailDraftVersionEvidence,
  type EmailDraftVersionPrompt,
  type Page,
} from "../../domain/index.js";
import { RecordNotFoundError } from "../../errors/record-not-found.js";
import type {
  AppendEmailDraftLifecycleEventInput,
  CreateEmailDraftInput,
  CreateEmailDraftVersionInput,
  EmailDraftLifecycleRepository,
  EmailDraftRepository,
  EmailDraftVersionRepository,
  UpdateEmailDraftStateInput,
} from "../email-draft-contracts.js";
import { assertVersionedWrite } from "./repository-helpers.js";

type DatabaseClient = Prisma.TransactionClient | PrismaClient;

const toDraft = (record: PrismaEmailDraft): EmailDraft =>
  emailDraftSchema.parse(record);

const toVersion = (record: PrismaEmailDraftVersion): EmailDraftVersion =>
  emailDraftVersionSchema.parse({
    ...record,
    estimatedCost: Number(record.estimatedCost),
  });

const toArtifact = (
  record: PrismaEmailDraftVersionArtifact,
): EmailDraftVersionArtifact => emailDraftVersionArtifactSchema.parse(record);

const toEvidence = (
  record: PrismaEmailDraftVersionEvidence,
): EmailDraftVersionEvidence => emailDraftVersionEvidenceSchema.parse(record);

const toPrompt = (
  record: PrismaEmailDraftVersionPrompt,
): EmailDraftVersionPrompt => emailDraftVersionPromptSchema.parse(record);

const toLifecycleEvent = (
  record: PrismaEmailDraftLifecycleEvent,
): EmailDraftLifecycleEvent => emailDraftLifecycleEventSchema.parse(record);

export class PrismaEmailDraftRepository implements EmailDraftRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async create(input: CreateEmailDraftInput): Promise<EmailDraft> {
    return toDraft(await this.client.emailDraft.create({ data: input }));
  }

  public async findById(
    scope: AiTenantScope,
    id: string,
  ): Promise<EmailDraft | null> {
    const record = await this.client.emailDraft.findFirst({
      where: { ...scope, id },
    });
    return record === null ? null : toDraft(record);
  }

  public async list(
    scope: AiTenantScope,
    query: EmailDraftListQuery,
  ): Promise<Page<EmailDraft>> {
    const where: Prisma.EmailDraftWhereInput = {
      ...scope,
      ...(query.companyId === undefined ? {} : { companyId: query.companyId }),
      ...(query.contactId === undefined ? {} : { contactId: query.contactId }),
      ...(query.status === undefined ? {} : { status: query.status }),
    };
    const [records, total] = await Promise.all([
      this.client.emailDraft.findMany({
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        where,
      }),
      this.client.emailDraft.count({ where }),
    ]);
    return {
      items: records.map(toDraft),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  public async updateState(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    input: UpdateEmailDraftStateInput,
  ): Promise<EmailDraft> {
    const result = await this.client.emailDraft.updateMany({
      data: { ...input, version: { increment: 1 } },
      where: { ...scope, id, version: expectedVersion },
    });
    assertVersionedWrite(result.count, "EmailDraft", id);
    const updated = await this.findById(scope, id);
    if (updated === null) throw new RecordNotFoundError("EmailDraft", id);
    return updated;
  }
}

export class PrismaEmailDraftVersionRepository implements EmailDraftVersionRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async create(
    input: CreateEmailDraftVersionInput,
  ): Promise<EmailDraftVersion> {
    return toVersion(
      await this.client.emailDraftVersion.create({ data: input }),
    );
  }

  public async findByNumber(
    scope: AiTenantScope,
    draftId: string,
    versionNumber: number,
  ): Promise<EmailDraftVersion | null> {
    const record = await this.client.emailDraftVersion.findFirst({
      where: { ...scope, draftId, versionNumber },
    });
    return record === null ? null : toVersion(record);
  }

  public async linkArtifacts(
    scope: AiTenantScope,
    draftVersionId: string,
    links: Parameters<EmailDraftVersionRepository["linkArtifacts"]>[2],
  ): Promise<void> {
    if (links.length === 0) return;
    await this.client.emailDraftVersionArtifact.createMany({
      data: links.map((link) => ({ ...scope, draftVersionId, ...link })),
      skipDuplicates: true,
    });
  }

  public async linkEvidence(
    scope: AiTenantScope,
    draftVersionId: string,
    evidenceIds: readonly string[],
  ): Promise<void> {
    if (evidenceIds.length === 0) return;
    await this.client.emailDraftVersionEvidence.createMany({
      data: [...new Set(evidenceIds)].map((evidenceId) => ({
        ...scope,
        draftVersionId,
        evidenceId,
      })),
      skipDuplicates: true,
    });
  }

  public async linkPrompts(
    scope: AiTenantScope,
    draftVersionId: string,
    links: Parameters<EmailDraftVersionRepository["linkPrompts"]>[2],
  ): Promise<void> {
    if (links.length === 0) return;
    await this.client.emailDraftVersionPrompt.createMany({
      data: links.map((link) => ({ ...scope, draftVersionId, ...link })),
      skipDuplicates: true,
    });
  }

  public async list(
    scope: AiTenantScope,
    draftId: string,
  ): Promise<readonly EmailDraftVersion[]> {
    const records = await this.client.emailDraftVersion.findMany({
      orderBy: { versionNumber: "desc" },
      where: { ...scope, draftId },
    });
    return records.map(toVersion);
  }

  public async listArtifacts(
    scope: AiTenantScope,
    draftVersionId: string,
  ): Promise<readonly EmailDraftVersionArtifact[]> {
    const records = await this.client.emailDraftVersionArtifact.findMany({
      orderBy: { role: "asc" },
      where: { ...scope, draftVersionId },
    });
    return records.map(toArtifact);
  }

  public async listEvidence(
    scope: AiTenantScope,
    draftVersionId: string,
  ): Promise<readonly EmailDraftVersionEvidence[]> {
    const records = await this.client.emailDraftVersionEvidence.findMany({
      orderBy: { createdAt: "asc" },
      where: { ...scope, draftVersionId },
    });
    return records.map(toEvidence);
  }

  public async listPrompts(
    scope: AiTenantScope,
    draftVersionId: string,
  ): Promise<readonly EmailDraftVersionPrompt[]> {
    const records = await this.client.emailDraftVersionPrompt.findMany({
      orderBy: { agentName: "asc" },
      where: { ...scope, draftVersionId },
    });
    return records.map(toPrompt);
  }
}

export class PrismaEmailDraftLifecycleRepository implements EmailDraftLifecycleRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async append(
    input: AppendEmailDraftLifecycleEventInput,
  ): Promise<EmailDraftLifecycleEvent> {
    return toLifecycleEvent(
      await this.client.emailDraftLifecycleEvent.create({ data: input }),
    );
  }

  public async list(
    scope: AiTenantScope,
    draftId: string,
  ): Promise<readonly EmailDraftLifecycleEvent[]> {
    const records = await this.client.emailDraftLifecycleEvent.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      where: { ...scope, draftId },
    });
    return records.map(toLifecycleEvent);
  }
}
