import express, { type RequestHandler } from "express";
import pino from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type { AuthenticatedRequestContext } from "../src/modules/authentication/authentication.types.js";
import { LeadsController } from "../src/modules/leads/leads.controller.js";
import type { LeadImportService } from "../src/modules/leads/import/import.service.js";
import type { LeadManagementService } from "../src/modules/leads/lead-management.service.js";
import { createLeadsRouter } from "../src/modules/leads/leads.routes.js";
import { errorHandler } from "../src/shared/http/error-handler.js";

const id = "70000000-0000-4000-8000-000000000001";
const now = new Date("2026-07-26T00:00:00.000Z");
const authentication = {
  correlationId: "correlation",
  membership: { id },
  organization: { id },
  requestId: "request",
  role: {
    permissions: [
      "leads.read",
      "leads.manage",
      "imports.manage",
      "custom_fields.manage",
    ],
  },
  session: { expiresAt: now.toISOString(), id },
  user: { id },
  workspace: { id },
} as unknown as AuthenticatedRequestContext;

const page = { items: [], page: 1, pageSize: 25, total: 0, totalPages: 0 };
const errorEnvelopeSchema = z.object({
  error: z.object({ code: z.string() }),
});
const inspectionEnvelopeSchema = z.object({
  data: z.object({ headers: z.array(z.string()) }),
});

const createLeadService = () => ({
  addListMember: vi.fn().mockResolvedValue({ id }),
  createCompany: vi.fn().mockResolvedValue({ id, name: "Acme" }),
  createContact: vi.fn().mockResolvedValue({ firstName: "Aisha", id }),
  createCustomField: vi.fn().mockResolvedValue({ id }),
  createList: vi.fn().mockResolvedValue({ id, name: "List" }),
  createNote: vi.fn().mockResolvedValue({ id }),
  createTag: vi.fn().mockResolvedValue({ id, name: "Tag" }),
  deleteCompany: vi.fn().mockResolvedValue(undefined),
  deleteContact: vi.fn().mockResolvedValue(undefined),
  getCompany: vi.fn().mockResolvedValue({ id, name: "Acme" }),
  getContact: vi.fn().mockResolvedValue({ firstName: "Aisha", id }),
  listCompanies: vi.fn().mockResolvedValue(page),
  listContacts: vi.fn().mockResolvedValue(page),
  listCustomFields: vi.fn().mockResolvedValue([]),
  listLists: vi.fn().mockResolvedValue([]),
  listNotes: vi.fn().mockResolvedValue([]),
  listTags: vi.fn().mockResolvedValue([]),
  setCustomFieldValue: vi.fn().mockResolvedValue(undefined),
  updateCompany: vi.fn().mockResolvedValue({ id, name: "Updated" }),
  updateContact: vi.fn().mockResolvedValue({ firstName: "Updated", id }),
});

const createImportService = () => ({
  commit: vi.fn().mockResolvedValue({ id, status: "completed" }),
  createMapping: vi.fn().mockResolvedValue({ id }),
  createPreview: vi.fn().mockResolvedValue({ id, status: "preview_ready" }),
  getJob: vi.fn().mockResolvedValue({ id }),
  listJobs: vi.fn().mockResolvedValue(page),
  listMappings: vi.fn().mockResolvedValue([]),
  listPreview: vi.fn().mockResolvedValue(page),
  listWorksheets: vi
    .fn()
    .mockResolvedValue([{ id: 1, rowCount: 2, title: "Leads" }]),
  previewGoogleSheet: vi
    .fn()
    .mockResolvedValue({ id, status: "preview_ready" }),
});

describe("lead management routes", () => {
  const leads = createLeadService();
  const imports = createImportService();
  const controller = new LeadsController(
    leads as unknown as LeadManagementService,
    imports as unknown as LeadImportService,
  );
  const authenticate: RequestHandler = (incoming, _response, next) => {
    incoming.authentication = authentication;
    next();
  };
  const application = express();
  application.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  application.use(express.json());
  application.use(
    "/api/v1",
    createLeadsRouter({
      authenticate,
      controller,
      maxImportFileBytes: 1_000_000,
      trustedRequest: (_request, _response, next) => next(),
    }),
  );
  application.use(errorHandler);

  beforeEach(() => vi.clearAllMocks());

  it("serves company and contact CRUD with validated tenant context", async () => {
    expect((await request(application).get("/api/v1/companies")).status).toBe(
      200,
    );
    expect(
      (
        await request(application)
          .post("/api/v1/companies")
          .send({ name: "Acme" })
      ).status,
    ).toBe(201);
    expect(
      (await request(application).get(`/api/v1/companies/${id}`)).status,
    ).toBe(200);
    expect(
      (
        await request(application)
          .patch(`/api/v1/companies/${id}`)
          .send({ expectedVersion: 1, name: "Updated" })
      ).status,
    ).toBe(200);
    expect(
      (await request(application).delete(`/api/v1/companies/${id}?version=1`))
        .status,
    ).toBe(204);

    expect((await request(application).get("/api/v1/contacts")).status).toBe(
      200,
    );
    expect(
      (
        await request(application)
          .post("/api/v1/contacts")
          .send({ firstName: "Aisha" })
      ).status,
    ).toBe(201);
    expect(
      (await request(application).get(`/api/v1/contacts/${id}`)).status,
    ).toBe(200);
    expect(
      (
        await request(application)
          .patch(`/api/v1/contacts/${id}`)
          .send({ expectedVersion: 1, firstName: "Updated" })
      ).status,
    ).toBe(200);
    expect(
      (await request(application).delete(`/api/v1/contacts/${id}?version=1`))
        .status,
    ).toBe(204);
    expect(leads.deleteCompany).toHaveBeenCalledTimes(1);
  });

  it("serves tags, lists, notes, and custom fields", async () => {
    expect((await request(application).get("/api/v1/tags")).status).toBe(200);
    expect(
      (await request(application).post("/api/v1/tags").send({ name: "Warm" }))
        .status,
    ).toBe(201);
    expect((await request(application).get("/api/v1/lists")).status).toBe(200);
    expect(
      (await request(application).post("/api/v1/lists").send({ name: "Dubai" }))
        .status,
    ).toBe(201);
    expect(
      (
        await request(application)
          .post(`/api/v1/lists/${id}/members`)
          .send({ entityId: id, entityType: "company" })
      ).status,
    ).toBe(201);
    expect(
      (
        await request(application).get(
          `/api/v1/notes?entityId=${id}&entityType=company`,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await request(application)
          .post("/api/v1/notes")
          .send({ body: "Called", entityId: id, entityType: "contact" })
      ).status,
    ).toBe(201);
    expect(
      (await request(application).get("/api/v1/custom-fields")).status,
    ).toBe(200);
    expect(
      (
        await request(application).post("/api/v1/custom-fields").send({
          entityType: "company",
          isRequired: false,
          key: "menu_url",
          name: "Menu URL",
          options: [],
          position: 0,
          type: "url",
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await request(application)
          .put(`/api/v1/custom-fields/${id}/value`)
          .send({
            entityId: id,
            entityType: "company",
            value: "https://example.com",
          })
      ).status,
    ).toBe(204);
  });

  it("serves import inspection, previews, history, reports, mappings, and commit", async () => {
    const inspection = await request(application)
      .post("/api/v1/imports/inspect/csv")
      .attach("file", Buffer.from("Business,Email\nAcme,owner@example.com\n"), {
        contentType: "text/csv",
        filename: "leads.csv",
      });
    expect(inspection.status).toBe(200);
    expect(
      inspectionEnvelopeSchema.parse(inspection.body).data.headers,
    ).toEqual(["Business", "Email"]);

    const preview = await request(application)
      .post("/api/v1/imports/csv")
      .field("mapping", JSON.stringify({ Business: "company.name" }))
      .attach("file", Buffer.from("Business\nAcme\n"), {
        contentType: "text/csv",
        filename: "leads.csv",
      });
    expect(preview.status).toBe(201);
    expect(imports.createPreview).toHaveBeenCalled();

    expect((await request(application).get("/api/v1/imports")).status).toBe(
      200,
    );
    expect(
      (await request(application).get(`/api/v1/imports/${id}`)).status,
    ).toBe(200);
    expect(
      (await request(application).get(`/api/v1/imports/${id}/preview`)).status,
    ).toBe(200);
    expect(
      (await request(application).post(`/api/v1/imports/${id}/commit`)).status,
    ).toBe(200);
    expect(
      (await request(application).get("/api/v1/column-mappings")).status,
    ).toBe(200);
    expect(
      (
        await request(application)
          .post("/api/v1/column-mappings")
          .send({
            mapping: { Business: "company.name" },
            name: "Default",
            sourceType: "csv",
          })
      ).status,
    ).toBe(201);
    expect(
      (
        await request(application).get(
          "/api/v1/imports/google-sheet/spreadsheet-123/worksheets",
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await request(application)
          .post("/api/v1/imports/google-sheet")
          .send({
            mapping: { Business: "company.name" },
            spreadsheetId: "spreadsheet-123",
            worksheet: "Leads",
          })
      ).status,
    ).toBe(201);
  });

  it("rejects invalid payloads and missing records through standard envelopes", async () => {
    const invalid = await request(application)
      .post("/api/v1/companies")
      .send({ name: "" });
    expect(invalid.status).toBe(400);
    expect(errorEnvelopeSchema.parse(invalid.body).error.code).toBe(
      "VALIDATION_FAILED",
    );

    leads.getCompany.mockResolvedValueOnce(null);
    const missing = await request(application).get(`/api/v1/companies/${id}`);
    expect(missing.status).toBe(404);
    expect(errorEnvelopeSchema.parse(missing.body).error.code).toBe(
      "COMPANY_NOT_FOUND",
    );
  });
});
