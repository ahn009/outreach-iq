import {
  columnMappingSchema,
  duplicateRuleSetSchema,
  importJobSchema,
  importRowSchema,
  type ColumnMapping,
  type DuplicateRuleSet,
  type ImportJob,
  type ImportRow,
  type LeadEntityType,
  type Page,
} from "../../domain/index.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type {
  CreateColumnMappingInput,
  CreateImportJobInput,
  CreateImportErrorInput,
  CreateImportRowInput,
  ImportedTarget,
  ImportRepository,
  TenantScope,
  UpdateImportJobInput,
} from "../lead-contracts.js";
import { normalizeComparableText } from "./lead-normalization.js";
import { toPrismaJson } from "./repository-helpers.js";

const parseJob = (value: unknown): ImportJob => importJobSchema.parse(value);
const parseRow = (value: unknown): ImportRow => importRowSchema.parse(value);

export class PrismaImportRepository implements ImportRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async createJob(input: CreateImportJobInput): Promise<ImportJob> {
    const job = await this.client.importJob.create({
      data: {
        ...input,
        columnMapping: toPrismaJson(input.columnMapping),
        sourceMetadata: toPrismaJson(input.sourceMetadata),
      },
    });
    return parseJob(job);
  }

  public async findJobById(
    scope: TenantScope,
    id: string,
  ): Promise<ImportJob | null> {
    const job = await this.client.importJob.findFirst({
      where: { ...scope, id },
    });
    return job === null ? null : parseJob(job);
  }

  public async listJobs(
    scope: TenantScope,
    page: number,
    pageSize: number,
  ): Promise<Page<ImportJob>> {
    const [jobs, total] = await Promise.all([
      this.client.importJob.findMany({
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        where: scope,
      }),
      this.client.importJob.count({ where: scope }),
    ]);
    return {
      items: jobs.map(parseJob),
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  public async replacePreviewRows(
    scope: TenantScope,
    importJobId: string,
    rows: readonly CreateImportRowInput[],
  ): Promise<void> {
    await this.client.importRow.deleteMany({
      where: { ...scope, importJobId },
    });
    if (rows.length === 0) {
      return;
    }
    await this.client.importRow.createMany({
      data: rows.map((row) => ({
        ...scope,
        duplicateMatches: toPrismaJson(row.duplicateMatches),
        importJobId,
        normalizedData: toPrismaJson(row.normalizedData),
        originalData: toPrismaJson(row.originalData),
        rowNumber: row.rowNumber,
        status: row.status,
        validationErrors: toPrismaJson(row.validationErrors),
      })),
    });
  }

  public async replaceErrors(
    scope: TenantScope,
    importJobId: string,
    errors: readonly CreateImportErrorInput[],
  ): Promise<void> {
    await this.client.importError.deleteMany({
      where: { ...scope, importJobId },
    });
    if (errors.length === 0) {
      return;
    }
    await this.client.importError.createMany({
      data: errors.map((error) => ({
        ...scope,
        importJobId,
        originalData: toPrismaJson(error.originalData),
        reason: error.reason,
        rowNumber: error.rowNumber,
        validationErrors: toPrismaJson(error.validationErrors),
      })),
    });
  }

  public async appendError(
    scope: TenantScope,
    importJobId: string,
    error: CreateImportErrorInput,
  ): Promise<void> {
    await this.client.importError.create({
      data: {
        ...scope,
        importJobId,
        originalData: toPrismaJson(error.originalData),
        reason: error.reason,
        rowNumber: error.rowNumber,
        validationErrors: toPrismaJson(error.validationErrors),
      },
    });
  }

  public async listRows(
    scope: TenantScope,
    importJobId: string,
    page: number,
    pageSize: number,
  ): Promise<Page<ImportRow>> {
    const where = { ...scope, importJobId };
    const [rows, total] = await Promise.all([
      this.client.importRow.findMany({
        orderBy: { rowNumber: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        where,
      }),
      this.client.importRow.count({ where }),
    ]);
    return {
      items: rows.map(parseRow),
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  public async listRowsForCommit(
    scope: TenantScope,
    importJobId: string,
  ): Promise<readonly ImportRow[]> {
    const rows = await this.client.importRow.findMany({
      orderBy: { rowNumber: "asc" },
      where: { ...scope, importJobId, status: "valid" },
    });
    return rows.map(parseRow);
  }

  public async markRowImported(
    scope: TenantScope,
    rowId: string,
    target: ImportedTarget,
  ): Promise<void> {
    await this.client.importRow.updateMany({
      data: {
        importedCompanyId: target.companyId,
        importedContactId: target.contactId,
        status: "imported",
      },
      where: { ...scope, id: rowId, status: "valid" },
    });
  }

  public async updateJob(
    scope: TenantScope,
    id: string,
    update: UpdateImportJobInput,
  ): Promise<ImportJob> {
    const data: Prisma.ImportJobUncheckedUpdateInput = {
      version: { increment: 1 },
    };
    if (update.duplicateCount !== undefined)
      data.duplicateCount = update.duplicateCount;
    if (update.finishedAt !== undefined) data.finishedAt = update.finishedAt;
    if (update.progress !== undefined) data.progress = update.progress;
    if (update.rowsFailed !== undefined) data.rowsFailed = update.rowsFailed;
    if (update.rowsImported !== undefined)
      data.rowsImported = update.rowsImported;
    if (update.rowsProcessed !== undefined)
      data.rowsProcessed = update.rowsProcessed;
    if (update.startedAt !== undefined) data.startedAt = update.startedAt;
    if (update.status !== undefined) data.status = update.status;
    if (update.totalRows !== undefined) data.totalRows = update.totalRows;
    if (update.errorReport !== undefined) {
      data.errorReport = toPrismaJson(update.errorReport);
    }
    const job = await this.client.importJob.update({
      data,
      where: {
        id,
        organizationId: scope.organizationId,
        workspaceId: scope.workspaceId,
      },
    });
    return parseJob(job);
  }

  public async createMapping(
    input: CreateColumnMappingInput,
  ): Promise<ColumnMapping> {
    const mapping = await this.client.columnMapping.create({
      data: {
        ...input,
        mapping: toPrismaJson(input.mapping),
        normalizedName: normalizeComparableText(input.name),
      },
    });
    return columnMappingSchema.parse(mapping);
  }

  public async listMappings(
    scope: TenantScope,
  ): Promise<readonly ColumnMapping[]> {
    const mappings = await this.client.columnMapping.findMany({
      orderBy: { name: "asc" },
      where: { ...scope, deletedAt: null },
    });
    return mappings.map((mapping) => columnMappingSchema.parse(mapping));
  }

  public async getDefaultDuplicateRules(
    scope: TenantScope,
    entityType: LeadEntityType,
  ): Promise<DuplicateRuleSet | null> {
    const rules = await this.client.duplicateRuleSet.findFirst({
      where: { ...scope, deletedAt: null, entityType, isDefault: true },
    });
    return rules === null
      ? null
      : duplicateRuleSetSchema.parse({
          ...rules,
          threshold: rules.threshold.toNumber(),
        });
  }
}
