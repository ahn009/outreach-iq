import { afterEach, describe, expect, it, vi } from "vitest";

import { leadsApi, LeadsApiError } from "./leads-api.js";

const id = "80000000-0000-4000-8000-000000000001";
const timestamp = "2026-07-26T00:00:00.000Z";
const common = {
  createdAt: timestamp,
  deletedAt: null,
  id,
  organizationId: id,
  updatedAt: timestamp,
  version: 1,
  workspaceId: id,
};
const company = {
  ...common,
  city: null,
  companySize: null,
  country: null,
  description: null,
  domain: null,
  employeeCount: null,
  headquarters: null,
  industry: null,
  legalName: null,
  linkedinUrl: null,
  name: "Acme",
  phone: null,
  source: "manual",
  website: null,
};
const contact = {
  ...common,
  companyId: null,
  email: "owner@example.com",
  firstName: "Aisha",
  fullName: "Aisha",
  jobTitle: null,
  language: null,
  lastName: null,
  linkedinUrl: null,
  notes: null,
  phone: null,
  source: "manual",
  status: "active",
  timezone: null,
};
const job = {
  columnMapping: {},
  createdAt: timestamp,
  createdByUserId: id,
  duplicateCount: 0,
  errorReport: null,
  finishedAt: null,
  id,
  organizationId: id,
  progress: 100,
  rowsFailed: 0,
  rowsImported: 0,
  rowsProcessed: 1,
  sourceMetadata: {},
  sourceName: "leads.csv",
  sourceType: "csv",
  startedAt: null,
  status: "preview_ready",
  totalRows: 1,
  updatedAt: timestamp,
  version: 1,
  workspaceId: id,
};
const row = {
  createdAt: timestamp,
  duplicateMatches: [],
  id,
  importedCompanyId: null,
  importedContactId: null,
  importJobId: id,
  normalizedData: {},
  organizationId: id,
  originalData: {},
  rowNumber: 2,
  status: "valid",
  validationErrors: [],
  workspaceId: id,
};
const meta = { page: 1, pageSize: 25, total: 1, totalPages: 1 };

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    headers: { "content-type": "application/json" },
    status,
  });

afterEach(() => vi.unstubAllGlobals());

describe("leads API client", () => {
  it("validates directory, taxonomy, and import contracts", async () => {
    const fetchMock = vi.fn(
      (input: string | URL | Request, init?: RequestInit) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        if (url.includes("/imports/inspect/")) {
          return Promise.resolve(
            json({ data: { headers: ["Business"], worksheet: null } }),
          );
        }
        if (url.includes("/imports/") && url.includes("/preview")) {
          return Promise.resolve(json({ data: [row], meta }));
        }
        if (url.includes("/imports")) {
          return Promise.resolve(
            url.match(/\/imports\/[^/?]+$/) ||
              url.endsWith("/commit") ||
              !url.includes("?")
              ? json({ data: job })
              : json({ data: [job], meta }),
          );
        }
        if (url.includes("/companies")) {
          return Promise.resolve(
            url.match(/\/companies\/[^/?]+$/) || !url.includes("?")
              ? json({ data: company })
              : json({ data: [company], meta }),
          );
        }
        if (url.includes("/contacts")) {
          return Promise.resolve(
            url.match(/\/contacts\/[^/?]+$/) || !url.includes("?")
              ? json({ data: contact })
              : json({ data: [contact], meta }),
          );
        }
        if (url.includes("/lists")) {
          const value = { ...common, description: null, name: "List" };
          return Promise.resolve(
            json({ data: init?.method === "POST" ? value : [value] }),
          );
        }
        if (url.includes("/custom-fields")) {
          const value = {
            ...common,
            entityType: "company",
            isRequired: false,
            key: "menu_url",
            name: "Menu URL",
            options: [],
            position: 0,
            type: "url",
          };
          return Promise.resolve(
            json({ data: init?.method === "POST" ? value : [value] }),
          );
        }
        const value = { ...common, color: null, name: "Tag" };
        return Promise.resolve(
          json({ data: init?.method === "POST" ? value : [value] }),
        );
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      leadsApi.createCompany({ name: "Acme" }),
    ).resolves.toMatchObject({ name: "Acme" });
    await expect(leadsApi.getCompany(id)).resolves.toMatchObject({ id });
    await expect(
      leadsApi.listCompanies({ page: 1, search: "Acme" }),
    ).resolves.toMatchObject({ meta });
    await expect(
      leadsApi.createContact({ firstName: "Aisha" }),
    ).resolves.toMatchObject({ id });
    await expect(leadsApi.getContact(id)).resolves.toMatchObject({ id });
    await expect(
      leadsApi.listContacts({ page: 1, status: "active" }),
    ).resolves.toMatchObject({ meta });
    await expect(leadsApi.createList("List", null)).resolves.toMatchObject({
      name: "List",
    });
    await expect(leadsApi.listLists()).resolves.toHaveLength(1);
    await expect(leadsApi.createTag("Tag", null)).resolves.toMatchObject({
      name: "Tag",
    });
    await expect(leadsApi.listTags()).resolves.toHaveLength(1);
    await expect(
      leadsApi.createCustomField({
        entityType: "company",
        isRequired: false,
        key: "menu_url",
        name: "Menu URL",
        options: [],
        position: 0,
        type: "url",
      }),
    ).resolves.toMatchObject({ key: "menu_url" });
    await expect(leadsApi.listCustomFields()).resolves.toHaveLength(1);
    await expect(leadsApi.getImport(id)).resolves.toMatchObject({ id });
    await expect(leadsApi.listImports()).resolves.toMatchObject({ meta });
    await expect(leadsApi.listImportRows(id)).resolves.toMatchObject({ meta });
    await expect(leadsApi.commitImport(id)).resolves.toMatchObject({ id });
    const file = new File(["Business\nAcme"], "leads.csv", {
      type: "text/csv",
    });
    await expect(leadsApi.inspectImport("csv", file)).resolves.toEqual({
      headers: ["Business"],
      worksheet: null,
    });
    await expect(
      leadsApi.uploadImport("csv", file, { Business: "company.name" }),
    ).resolves.toMatchObject({ id });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/companies?page=1&search=Acme"),
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("maps standard and malformed API errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          json(
            {
              error: {
                code: "AUTHENTICATION_REQUIRED",
                message: "Sign in.",
              },
            },
            401,
          ),
        )
        .mockResolvedValueOnce(json({ unexpected: true }, 500)),
    );
    await expect(leadsApi.getCompany(id)).rejects.toBeInstanceOf(LeadsApiError);
    await expect(leadsApi.getContact(id)).rejects.toMatchObject({
      apiError: { code: "INVALID_API_RESPONSE" },
      statusCode: 500,
    });
  });
});
