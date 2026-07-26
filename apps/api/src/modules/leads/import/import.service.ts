import type {
  CreateCompanyInput,
  CreateContactInput,
  CreateImportErrorInput,
  CreateImportRowInput,
  ImportJob,
  ImportSourceType,
  LeadRepositories,
  LeadUnitOfWork,
  Prisma,
} from "@outreach-iq/database";

import { ApplicationError } from "../../../shared/errors/application-error.js";
import type {
  AuthenticatedRequestContext,
  RequestMetadata,
} from "../../authentication/authentication.types.js";
import type { LeadAuditService } from "../lead-audit.service.js";
import { applyColumnMapping, validateColumnMapping } from "./column-mapper.js";
import {
  defaultCompanyDuplicateRules,
  defaultContactDuplicateRules,
  detectCompanyDuplicates,
  detectContactDuplicates,
} from "./duplicate-detector.js";
import type {
  GoogleSheetsReader,
  NormalizedLeadRecord,
  ParsedTabularData,
} from "./import.types.js";
import { normalizeAndValidateLeadRecord } from "./lead-row-validator.js";

const COMMIT_BATCH_SIZE = 250;

const scopeOf = (context: AuthenticatedRequestContext) => ({
  organizationId: context.organization.id,
  workspaceId: context.workspace.id,
});

const toJsonObject = (value: unknown): Prisma.JsonObject =>
  JSON.parse(JSON.stringify(value)) as Prisma.JsonObject;

const toJsonArray = (value: unknown): Prisma.JsonArray =>
  JSON.parse(JSON.stringify(value)) as Prisma.JsonArray;

const errorMessage = (error: unknown): string =>
  error instanceof Error
    ? error.message
    : "An unknown persistence error occurred.";

export interface CreateImportPreviewInput {
  readonly data: ParsedTabularData;
  readonly mapping: unknown;
  readonly mappingName?: string;
  readonly sourceMetadata?: Prisma.JsonObject;
  readonly sourceName: string;
  readonly sourceType: ImportSourceType;
}

export class LeadImportService {
  public constructor(
    private readonly repositories: LeadRepositories,
    private readonly unitOfWork: LeadUnitOfWork,
    private readonly googleSheets: GoogleSheetsReader,
    private readonly audit: LeadAuditService,
  ) {}

  public listWorksheets = (spreadsheetId: string) =>
    this.googleSheets.listWorksheets(spreadsheetId);

  public async previewGoogleSheet(
    input: {
      readonly mapping: unknown;
      readonly mappingName?: string;
      readonly spreadsheetId: string;
      readonly worksheet: string;
    },
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<ImportJob> {
    const data = await this.googleSheets.read(input);
    return this.createPreview(
      {
        data,
        mapping: input.mapping,
        ...(input.mappingName === undefined
          ? {}
          : { mappingName: input.mappingName }),
        sourceMetadata: {
          spreadsheetId: input.spreadsheetId,
          worksheet: input.worksheet,
        },
        sourceName: `${input.spreadsheetId}:${input.worksheet}`,
        sourceType: "google_sheets",
      },
      context,
      request,
    );
  }

  public async createPreview(
    input: CreateImportPreviewInput,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<ImportJob> {
    const scope = scopeOf(context);
    const mapping = validateColumnMapping(input.data.headers, input.mapping);
    const job = await this.repositories.imports.createJob({
      ...scope,
      columnMapping: mapping,
      createdByUserId: context.user.id,
      sourceMetadata: input.sourceMetadata ?? {},
      sourceName: input.sourceName,
      sourceType: input.sourceType,
    });
    if (input.mappingName !== undefined) {
      await this.repositories.imports.createMapping({
        ...scope,
        mapping,
        name: input.mappingName,
        sourceType: input.sourceType,
      });
    }

    const [companyRules, contactRules] = await Promise.all([
      this.repositories.imports.getDefaultDuplicateRules(scope, "company"),
      this.repositories.imports.getDefaultDuplicateRules(scope, "contact"),
    ]);
    const stagedRows: CreateImportRowInput[] = [];
    const errors: CreateImportErrorInput[] = [];
    let duplicateCount = 0;
    for (const [index, sourceRow] of input.data.rows.entries()) {
      const mapped = applyColumnMapping(sourceRow, mapping);
      const validated = normalizeAndValidateLeadRecord(mapped.record);
      const validationErrors = [...mapped.issues, ...validated.issues];
      const duplicateMatches =
        validationErrors.length === 0
          ? await this.detectDuplicates(
              scope,
              validated.record,
              companyRules?.rules ?? defaultCompanyDuplicateRules,
              Number(companyRules?.threshold ?? 0.7),
              contactRules?.rules ?? defaultContactDuplicateRules,
              Number(contactRules?.threshold ?? 0.8),
            )
          : [];
      duplicateCount += Number(duplicateMatches.length > 0);
      const rowNumber = index + 2;
      stagedRows.push({
        duplicateMatches: toJsonArray(duplicateMatches),
        normalizedData: toJsonObject(validated.record),
        originalData: toJsonObject(sourceRow),
        rowNumber,
        status:
          validationErrors.length > 0
            ? ("invalid" as const)
            : duplicateMatches.length > 0
              ? ("duplicate" as const)
              : ("valid" as const),
        validationErrors: toJsonArray(validationErrors),
      });
      if (validationErrors.length > 0) {
        errors.push({
          originalData: toJsonObject(sourceRow),
          reason: validationErrors.map((issue) => issue.message).join("; "),
          rowNumber,
          validationErrors: toJsonArray(validationErrors),
        });
      }
    }

    await this.unitOfWork.execute(scope, async (repositories) => {
      await repositories.imports.replacePreviewRows(scope, job.id, stagedRows);
      await repositories.imports.replaceErrors(scope, job.id, errors);
    });
    const updated = await this.repositories.imports.updateJob(scope, job.id, {
      duplicateCount,
      progress: 100,
      rowsFailed: errors.length,
      rowsProcessed: input.data.rows.length,
      status: "preview_ready",
      totalRows: input.data.rows.length,
    });
    await this.audit.record(
      {
        action: "lead.import.previewed",
        entityId: job.id,
        entityType: "import_job",
        metadata: {
          duplicateCount,
          rowsFailed: errors.length,
          totalRows: input.data.rows.length,
        },
      },
      context,
      request,
    );
    return updated;
  }

  public listJobs = (
    context: AuthenticatedRequestContext,
    page: number,
    pageSize: number,
  ) => this.repositories.imports.listJobs(scopeOf(context), page, pageSize);

  public getJob = (context: AuthenticatedRequestContext, id: string) =>
    this.repositories.imports.findJobById(scopeOf(context), id);

  public listPreview = (
    context: AuthenticatedRequestContext,
    id: string,
    page: number,
    pageSize: number,
  ) => this.repositories.imports.listRows(scopeOf(context), id, page, pageSize);

  public listMappings = (context: AuthenticatedRequestContext) =>
    this.repositories.imports.listMappings(scopeOf(context));

  public createMapping = (
    input: {
      readonly mapping: Readonly<Record<string, string>>;
      readonly name: string;
      readonly sourceType: ImportSourceType;
    },
    context: AuthenticatedRequestContext,
  ) =>
    this.repositories.imports.createMapping({
      ...input,
      ...scopeOf(context),
    });

  public async commit(
    id: string,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<ImportJob> {
    const scope = scopeOf(context);
    const job = await this.repositories.imports.findJobById(scope, id);
    if (job === null) {
      throw new ApplicationError(
        "IMPORT_NOT_FOUND",
        "Import job not found.",
        404,
      );
    }
    if (job.status !== "preview_ready") {
      throw new ApplicationError(
        "IMPORT_NOT_READY",
        "Only a completed preview can be imported.",
        409,
      );
    }
    const rows = await this.repositories.imports.listRowsForCommit(scope, id);
    await this.repositories.imports.updateJob(scope, id, {
      progress: 0,
      startedAt: new Date(),
      status: "importing",
    });
    let imported = 0;
    let failed = job.rowsFailed;

    for (let offset = 0; offset < rows.length; offset += COMMIT_BATCH_SIZE) {
      const batch = rows.slice(offset, offset + COMMIT_BATCH_SIZE);
      try {
        await this.unitOfWork.execute(
          scope,
          async (repositories) => {
            for (const row of batch) {
              await this.importRow(
                repositories,
                row.id,
                row.normalizedData,
                scope,
                job.sourceType,
              );
            }
          },
          { timeout: 60_000 },
        );
        imported += batch.length;
      } catch {
        for (const row of batch) {
          try {
            await this.unitOfWork.execute(scope, (repositories) =>
              this.importRow(
                repositories,
                row.id,
                row.normalizedData,
                scope,
                job.sourceType,
              ),
            );
            imported += 1;
          } catch (error: unknown) {
            failed += 1;
            await this.repositories.imports.appendError(scope, id, {
              originalData: row.originalData,
              reason: errorMessage(error),
              rowNumber: row.rowNumber,
              validationErrors: [],
            });
          }
        }
      }
      await this.repositories.imports.updateJob(scope, id, {
        progress:
          rows.length === 0
            ? 100
            : Math.round(((offset + batch.length) / rows.length) * 100),
        rowsImported: imported,
      });
    }
    const completed = await this.repositories.imports.updateJob(scope, id, {
      finishedAt: new Date(),
      progress: 100,
      rowsFailed: failed,
      rowsImported: imported,
      status: failed > 0 ? "completed_with_errors" : "completed",
    });
    await this.audit.record(
      {
        action: "lead.import.completed",
        entityId: id,
        entityType: "import_job",
        metadata: { rowsFailed: failed, rowsImported: imported },
      },
      context,
      request,
    );
    return completed;
  }

  private async detectDuplicates(
    scope: ReturnType<typeof scopeOf>,
    record: NormalizedLeadRecord,
    companyRules: Parameters<typeof detectCompanyDuplicates>[2],
    companyThreshold: number,
    contactRules: Parameters<typeof detectContactDuplicates>[2],
    contactThreshold: number,
  ) {
    const company = record.company;
    const contact = record.contact;
    const [companyCandidates, contactCandidates] = await Promise.all([
      Object.keys(company).length === 0
        ? Promise.resolve([])
        : this.repositories.companies.findDuplicateCandidates(scope, {
            ...(typeof company.name === "string"
              ? { companyName: company.name }
              : {}),
            ...(typeof company.domain === "string"
              ? { domain: company.domain }
              : {}),
            ...(typeof company.linkedinUrl === "string"
              ? { linkedinUrl: company.linkedinUrl }
              : {}),
            ...(typeof company.phone === "string"
              ? { phone: company.phone }
              : {}),
          }),
      Object.keys(contact).length === 0
        ? Promise.resolve([])
        : this.repositories.contacts.findDuplicateCandidates(scope, {
            ...(typeof contact.email === "string"
              ? { email: contact.email }
              : {}),
            ...(typeof contact.linkedinUrl === "string"
              ? { linkedinUrl: contact.linkedinUrl }
              : {}),
            ...(typeof contact.phone === "string"
              ? { phone: contact.phone }
              : {}),
          }),
    ]);
    return [
      ...detectCompanyDuplicates(
        record,
        companyCandidates,
        companyRules,
        companyThreshold,
      ),
      ...detectContactDuplicates(
        record,
        contactCandidates,
        contactRules,
        contactThreshold,
      ),
    ];
  }

  private async importRow(
    repositories: LeadRepositories,
    rowId: string,
    json: Prisma.JsonObject,
    scope: ReturnType<typeof scopeOf>,
    sourceType: ImportSourceType = "csv",
  ): Promise<void> {
    const record = json as unknown as NormalizedLeadRecord;
    let companyId: string | null = null;
    if (Object.keys(record.company).length > 0) {
      const company = await repositories.companies.create({
        ...record.company,
        ...scope,
        source: sourceType,
      } as CreateCompanyInput);
      companyId = company.id;
    }
    let contactId: string | null = null;
    if (Object.keys(record.contact).length > 0) {
      const contact = await repositories.contacts.create({
        ...record.contact,
        ...scope,
        companyId,
        source: sourceType,
      } as CreateContactInput);
      contactId = contact.id;
    }
    await repositories.imports.markRowImported(scope, rowId, {
      companyId,
      contactId,
    });
  }
}
