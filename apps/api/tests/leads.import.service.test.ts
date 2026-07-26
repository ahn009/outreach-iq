import type {
  ImportJob,
  ImportRow,
  LeadRepositories,
  LeadUnitOfWork,
} from "@outreach-iq/database";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthenticatedRequestContext } from "../src/modules/authentication/authentication.types.js";
import type { LeadAuditService } from "../src/modules/leads/lead-audit.service.js";
import { LeadImportService } from "../src/modules/leads/import/import.service.js";

const organizationId = "60000000-0000-4000-8000-000000000001";
const workspaceId = "60000000-0000-4000-8000-000000000002";
const userId = "60000000-0000-4000-8000-000000000003";
const importId = "60000000-0000-4000-8000-000000000004";
const rowId = "60000000-0000-4000-8000-000000000005";
const now = new Date("2026-07-26T00:00:00.000Z");

const context = {
  correlationId: "correlation",
  membership: {
    createdAt: now,
    deletedAt: null,
    id: importId,
    joinedAt: now,
    organizationId,
    roleKey: "owner",
    status: "active",
    updatedAt: now,
    userId,
    version: 1,
  },
  organization: {
    createdAt: now,
    deletedAt: null,
    id: organizationId,
    logo: null,
    metadata: {},
    name: "Org",
    plan: "starter",
    slug: "org",
    updatedAt: now,
    version: 1,
  },
  requestId: "request",
  role: {
    createdAt: now,
    deletedAt: null,
    description: null,
    id: importId,
    isSystem: true,
    key: "owner",
    name: "Owner",
    organizationId,
    permissions: ["imports.manage"],
    updatedAt: now,
    version: 1,
  },
  session: { expiresAt: now.toISOString(), id: importId },
  user: {
    createdAt: now,
    deletedAt: null,
    email: "owner@example.com",
    emailVerified: true,
    id: userId,
    image: null,
    name: "Owner",
    updatedAt: now,
    version: 1,
  },
  workspace: {
    createdAt: now,
    deletedAt: null,
    id: workspaceId,
    isDefault: true,
    metadata: {},
    name: "Workspace",
    organizationId,
    slug: "workspace",
    updatedAt: now,
    version: 1,
  },
} satisfies AuthenticatedRequestContext;

const metadata = {
  correlationId: "correlation",
  ipAddress: null,
  requestId: "request",
  userAgent: null,
};

const job: ImportJob = {
  columnMapping: {},
  createdAt: now,
  createdByUserId: userId,
  duplicateCount: 0,
  errorReport: null,
  finishedAt: null,
  id: importId,
  organizationId,
  progress: 0,
  rowsFailed: 0,
  rowsImported: 0,
  rowsProcessed: 0,
  sourceMetadata: {},
  sourceName: "leads.csv",
  sourceType: "csv",
  startedAt: null,
  status: "pending",
  totalRows: 0,
  updatedAt: now,
  version: 1,
  workspaceId,
};

const validRow: ImportRow = {
  createdAt: now,
  duplicateMatches: [],
  id: rowId,
  importedCompanyId: null,
  importedContactId: null,
  importJobId: importId,
  normalizedData: {
    company: { domain: "example.com", name: "Acme" },
    contact: { email: "owner@example.com", firstName: "Aisha" },
  },
  organizationId,
  originalData: {
    Business: "Acme",
    Email: "owner@example.com",
    First: "Aisha",
  },
  rowNumber: 2,
  status: "valid",
  validationErrors: [],
  workspaceId,
};

const createRepositories = () => {
  const imports = {
    appendError: vi.fn().mockResolvedValue(undefined),
    createJob: vi.fn().mockResolvedValue(job),
    createMapping: vi.fn().mockResolvedValue({ id: importId }),
    findJobById: vi.fn().mockResolvedValue({ ...job, status: "preview_ready" }),
    getDefaultDuplicateRules: vi.fn().mockResolvedValue(null),
    listJobs: vi.fn().mockResolvedValue({
      items: [job],
      page: 1,
      pageSize: 25,
      total: 1,
      totalPages: 1,
    }),
    listMappings: vi.fn().mockResolvedValue([]),
    listRows: vi.fn().mockResolvedValue({
      items: [validRow],
      page: 1,
      pageSize: 25,
      total: 1,
      totalPages: 1,
    }),
    listRowsForCommit: vi.fn().mockResolvedValue([validRow]),
    markRowImported: vi.fn().mockResolvedValue(undefined),
    replaceErrors: vi.fn().mockResolvedValue(undefined),
    replacePreviewRows: vi.fn().mockResolvedValue(undefined),
    updateJob: vi
      .fn()
      .mockImplementation(
        (_scope: unknown, _id: string, update: Partial<ImportJob>) =>
          Promise.resolve({ ...job, ...update }),
      ),
  };
  return {
    companies: {
      create: vi
        .fn()
        .mockResolvedValue({ id: "60000000-0000-4000-8000-000000000006" }),
      findDuplicateCandidates: vi.fn().mockResolvedValue([]),
    },
    contacts: {
      create: vi
        .fn()
        .mockResolvedValue({ id: "60000000-0000-4000-8000-000000000007" }),
      findDuplicateCandidates: vi.fn().mockResolvedValue([]),
    },
    customFields: {},
    imports,
    taxonomy: {},
  };
};

describe("lead import service", () => {
  const repositories = createRepositories();
  const unitOfWork = {
    execute: vi
      .fn()
      .mockImplementation(
        (
          _scope: unknown,
          work: (value: LeadRepositories) => Promise<unknown>,
        ) => work(repositories as unknown as LeadRepositories),
      ),
  };
  const googleSheets = {
    listWorksheets: vi
      .fn()
      .mockResolvedValue([{ id: 1, rowCount: 2, title: "Leads" }]),
    read: vi.fn().mockResolvedValue({
      headers: ["Business"],
      rows: [{ Business: "Acme" }],
      worksheet: "Leads",
    }),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new LeadImportService(
    repositories as unknown as LeadRepositories,
    unitOfWork as LeadUnitOfWork,
    googleSheets,
    audit as unknown as LeadAuditService,
  );

  beforeEach(() => vi.clearAllMocks());

  it("builds a durable preview with validation failures and optional mapping persistence", async () => {
    const result = await service.createPreview(
      {
        data: {
          headers: ["Business", "First", "Email"],
          rows: [
            { Business: "Acme", Email: "owner@example.com", First: "Aisha" },
            { Business: "Broken", Email: "not-an-email", First: "Bad" },
          ],
          worksheet: null,
        },
        mapping: {
          Business: "company.name",
          Email: "contact.email",
          First: "contact.firstName",
        },
        mappingName: "Default CSV",
        sourceName: "leads.csv",
        sourceType: "csv",
      },
      context,
      metadata,
    );
    expect(result).toMatchObject({
      rowsFailed: 1,
      rowsProcessed: 2,
      status: "preview_ready",
      totalRows: 2,
    });
    expect(repositories.imports.createMapping).toHaveBeenCalled();
    expect(repositories.imports.replacePreviewRows).toHaveBeenCalledWith(
      { organizationId, workspaceId },
      importId,
      expect.arrayContaining([
        expect.objectContaining({ rowNumber: 2, status: "valid" }),
        expect.objectContaining({ rowNumber: 3, status: "invalid" }),
      ]),
    );
    expect(repositories.imports.replaceErrors).toHaveBeenCalledWith(
      { organizationId, workspaceId },
      importId,
      [expect.objectContaining({ rowNumber: 3 })],
    );
    expect(audit.record).toHaveBeenCalled();
  });

  it("delegates Google reads, listings, mappings, and previews", async () => {
    await expect(
      service.listWorksheets("spreadsheet-id"),
    ).resolves.toHaveLength(1);
    await service.listJobs(context, 1, 25);
    await service.getJob(context, importId);
    await service.listPreview(context, importId, 1, 25);
    await service.listMappings(context);
    await service.createMapping(
      { mapping: { Business: "company.name" }, name: "Map", sourceType: "csv" },
      context,
    );
    await service.previewGoogleSheet(
      {
        mapping: { Business: "company.name" },
        spreadsheetId: "spreadsheet-id",
        worksheet: "Leads",
      },
      context,
      metadata,
    );
    expect(googleSheets.read).toHaveBeenCalled();
  });

  it("commits valid rows through tenant transactions and links contacts", async () => {
    const result = await service.commit(importId, context, metadata);
    expect(result.status).toBe("completed");
    expect(repositories.companies.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Acme", organizationId, source: "csv" }),
    );
    expect(repositories.contacts.create).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: "60000000-0000-4000-8000-000000000006",
        firstName: "Aisha",
      }),
    );
    expect(repositories.imports.markRowImported).toHaveBeenCalledWith(
      { organizationId, workspaceId },
      rowId,
      {
        companyId: "60000000-0000-4000-8000-000000000006",
        contactId: "60000000-0000-4000-8000-000000000007",
      },
    );
  });

  it("rejects missing and non-preview jobs", async () => {
    repositories.imports.findJobById.mockResolvedValueOnce(null);
    await expect(
      service.commit(importId, context, metadata),
    ).rejects.toMatchObject({
      code: "IMPORT_NOT_FOUND",
    });
    repositories.imports.findJobById.mockResolvedValueOnce({
      ...job,
      status: "completed",
    });
    await expect(
      service.commit(importId, context, metadata),
    ).rejects.toMatchObject({
      code: "IMPORT_NOT_READY",
    });
  });

  it("falls back to isolated rows and records persistence failures", async () => {
    unitOfWork.execute
      .mockRejectedValueOnce(new Error("batch failed"))
      .mockRejectedValueOnce(new Error("row failed"));
    const result = await service.commit(importId, context, metadata);
    expect(result.status).toBe("completed_with_errors");
    expect(repositories.imports.appendError).toHaveBeenCalledWith(
      { organizationId, workspaceId },
      importId,
      expect.objectContaining({ reason: "row failed", rowNumber: 2 }),
    );
  });
});
