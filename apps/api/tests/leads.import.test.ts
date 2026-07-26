import type { Company, Contact } from "@outreach-iq/database";
import { describe, expect, it, vi } from "vitest";

import { ApplicationError } from "../src/shared/errors/application-error.js";
import {
  applyColumnMapping,
  validateColumnMapping,
} from "../src/modules/leads/import/column-mapper.js";
import {
  detectCompanyDuplicates,
  detectContactDuplicates,
  similarity,
} from "../src/modules/leads/import/duplicate-detector.js";
import {
  EnvironmentGoogleSheetsCredentialProvider,
  HttpGoogleSheetsReader,
} from "../src/modules/leads/import/google-sheets.adapter.js";
import { normalizeAndValidateLeadRecord } from "../src/modules/leads/import/lead-row-validator.js";
import {
  parseCsv,
  parseXlsx,
} from "../src/modules/leads/import/tabular-parser.js";

const id = "40000000-0000-4000-8000-000000000001";
const tenantId = "40000000-0000-4000-8000-000000000002";
const now = new Date("2026-07-26T00:00:00.000Z");
const xlsxFixtureBase64 =
  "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";

const company: Company = {
  city: null,
  companySize: null,
  country: "AE",
  createdAt: now,
  deletedAt: null,
  description: null,
  domain: "example.com",
  employeeCount: null,
  headquarters: null,
  id,
  industry: null,
  legalName: null,
  linkedinUrl: "https://linkedin.com/company/example",
  name: "Example Holdings LLC",
  normalizedDomain: "example.com",
  normalizedLinkedinUrl: "https://linkedin.com/company/example",
  normalizedName: "example holdings llc",
  normalizedPhone: "+971501234567",
  organizationId: tenantId,
  phone: "+971 50 123 4567",
  source: "manual",
  updatedAt: now,
  version: 1,
  website: "https://example.com",
  workspaceId: tenantId,
};

const contact: Contact = {
  companyId: id,
  createdAt: now,
  deletedAt: null,
  email: "owner@example.com",
  firstName: "Aisha",
  fullName: "Aisha Khan",
  id,
  jobTitle: "Owner",
  language: "en",
  lastName: "Khan",
  linkedinUrl: "https://linkedin.com/in/aisha",
  normalizedEmail: "owner@example.com",
  normalizedLinkedinUrl: "https://linkedin.com/in/aisha",
  normalizedPhone: "+971501234567",
  notes: null,
  organizationId: tenantId,
  phone: "+971 50 123 4567",
  source: "manual",
  status: "active",
  timezone: "Asia/Dubai",
  updatedAt: now,
  version: 1,
  workspaceId: tenantId,
};

describe("tabular import parsing", () => {
  it("parses quoted UTF-8 CSV records and retains source headers", async () => {
    const result = await parseCsv(
      Buffer.from(
        '\uFEFF"Business Name",Owner Email\n"Café, One",owner@example.com\n',
      ),
    );
    expect(result).toEqual({
      headers: ["Business Name", "Owner Email"],
      rows: [
        {
          "Business Name": "Café, One",
          "Owner Email": "owner@example.com",
        },
      ],
      worksheet: null,
    });
  });

  it("rejects invalid UTF-8, duplicate headers, and malformed widths", async () => {
    await expect(parseCsv(Buffer.from([0xc3, 0x28]))).rejects.toMatchObject({
      code: "IMPORT_ENCODING_INVALID",
    });
    await expect(
      parseCsv(Buffer.from("Email,email\none,two\n")),
    ).rejects.toMatchObject({
      code: "IMPORT_DUPLICATE_HEADER",
    });
    await expect(parseCsv(Buffer.from("A,B\none\n"))).rejects.toBeTruthy();
  });

  it("reads a selected Excel worksheet and rejects missing worksheets", async () => {
    const workbook = Buffer.from(xlsxFixtureBase64, "base64");
    await expect(parseXlsx(workbook, "Leads")).resolves.toEqual({
      headers: ["Business Name", "Owner Email"],
      rows: [
        {
          "Business Name": "Acme",
          "Owner Email": "owner@example.com",
        },
      ],
      worksheet: "Leads",
    });
    await expect(parseXlsx(workbook, "Missing")).rejects.toMatchObject({
      code: "IMPORT_WORKSHEET_NOT_FOUND",
    });
  });
});

describe("column mapping and row validation", () => {
  it("validates headers, prevents duplicate destinations, and maps scalars", () => {
    const mapping = validateColumnMapping(
      ["Business", "Email", "Employees", "First"],
      {
        Business: "company.name",
        Email: "contact.email",
        Employees: "company.employeeCount",
        First: "contact.firstName",
      },
    );
    const result = applyColumnMapping(
      {
        Business: "Acme",
        Email: "OWNER@EXAMPLE.COM",
        Employees: 12,
        First: "Aisha",
      },
      mapping,
    );
    expect(result.issues).toEqual([]);
    expect(result.record).toEqual({
      company: { employeeCount: 12, name: "Acme" },
      contact: { email: "OWNER@EXAMPLE.COM", firstName: "Aisha" },
    });
    expect(() =>
      validateColumnMapping(["Email"], { Missing: "contact.email" }),
    ).toThrow();
    expect(() =>
      validateColumnMapping(["Email", "Other"], {
        Email: "contact.email",
        Other: "contact.email",
      }),
    ).toThrow();
  });

  it("reports missing required fields and empty mappings", () => {
    expect(
      applyColumnMapping(
        { Domain: "example.com" },
        { Domain: "company.domain" },
      ).issues[0]?.code,
    ).toBe("REQUIRED_FIELD");
    expect(applyColumnMapping({}, {}).issues[0]?.code).toBe("MAPPING_EMPTY");
  });

  it("normalizes valid lead fields and reports invalid values", () => {
    const valid = normalizeAndValidateLeadRecord({
      company: {
        country: "ae",
        employeeCount: 12,
        phone: "050 123 4567",
        website: "example.com",
      },
      contact: {
        email: "OWNER@EXAMPLE.COM",
        phone: "+971501234567",
        status: "active",
        timezone: "Asia/Dubai",
      },
    });
    expect(valid.issues).toEqual([]);
    expect(valid.record.company.country).toBe("AE");
    expect(valid.record.company.website).toBe("https://example.com");
    expect(valid.record.contact.email).toBe("owner@example.com");

    const invalid = normalizeAndValidateLeadRecord({
      company: {
        country: "ZZ",
        employeeCount: -2,
        phone: "abc",
        website: "javascript:alert(1)",
      },
      contact: {
        email: "bad",
        linkedinUrl: "not a url",
        phone: "1",
        status: "unknown",
        timezone: "Mars/Olympus",
      },
    });
    expect(invalid.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining([
        "INVALID_COUNTRY",
        "INVALID_NUMBER",
        "INVALID_URL",
        "INVALID_EMAIL",
        "INVALID_PHONE",
        "INVALID_STATUS",
        "INVALID_TIMEZONE",
      ]),
    );
  });
});

describe("duplicate evidence", () => {
  const record = {
    company: {
      domain: "example.com",
      linkedinUrl: "https://linkedin.com/company/example",
      name: "Example Holdings",
      phone: "+971501234567",
    },
    contact: {
      email: "owner@example.com",
      linkedinUrl: "https://linkedin.com/in/aisha",
      phone: "+971501234567",
    },
  };

  it("scores exact and fuzzy matches with traceable field evidence", () => {
    expect(
      similarity("Example Holdings", "Example Holdings LLC"),
    ).toBeGreaterThan(0.7);
    const companies = detectCompanyDuplicates(record, [company]);
    const contacts = detectContactDuplicates(record, [contact]);
    expect(companies[0]).toMatchObject({
      candidateId: id,
      entityType: "company",
    });
    expect(companies[0]?.fields.map((field) => field.field)).toContain(
      "domain",
    );
    expect(contacts[0]).toMatchObject({
      candidateId: id,
      entityType: "contact",
      score: 1,
    });
  });

  it("does not recommend candidates below the configured threshold", () => {
    expect(
      detectCompanyDuplicates(
        { company: { name: "Different" }, contact: {} },
        [company],
        [{ enabled: true, field: "company_name", mode: "fuzzy", weight: 0.2 }],
        0.9,
      ),
    ).toEqual([]);
  });
});

describe("Google Sheets reader", () => {
  it("requires configured credentials", async () => {
    const provider = new EnvironmentGoogleSheetsCredentialProvider(undefined);
    await expect(provider.getAccessToken()).rejects.toBeInstanceOf(
      ApplicationError,
    );
  });

  it("lists worksheets and reads paged row values", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            sheets: [
              {
                properties: {
                  gridProperties: { rowCount: 3 },
                  sheetId: 12,
                  title: "Leads",
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            sheets: [
              {
                properties: {
                  gridProperties: { rowCount: 3 },
                  sheetId: 12,
                  title: "Leads",
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            values: [
              ["Name", "Email"],
              ["Acme", "owner@example.com"],
            ],
          }),
          { status: 200 },
        ),
      );
    const reader = new HttpGoogleSheetsReader(
      { getAccessToken: vi.fn().mockResolvedValue("token") },
      fetchMock,
      10,
    );
    await expect(reader.listWorksheets("spreadsheet-1")).resolves.toEqual([
      { id: 12, rowCount: 3, title: "Leads" },
    ]);
    await expect(
      reader.read({ spreadsheetId: "spreadsheet-1", worksheet: "Leads" }),
    ).resolves.toEqual({
      headers: ["Name", "Email"],
      rows: [{ Email: "owner@example.com", Name: "Acme" }],
      worksheet: "Leads",
    });
  });

  it("reports missing sheets and upstream failures", async () => {
    const missingReader = new HttpGoogleSheetsReader(
      { getAccessToken: vi.fn().mockResolvedValue("token") },
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ sheets: [] }), { status: 200 }),
        ),
    );
    await expect(
      missingReader.read({
        spreadsheetId: "spreadsheet-1",
        worksheet: "Missing",
      }),
    ).rejects.toMatchObject({ code: "IMPORT_WORKSHEET_NOT_FOUND" });

    const failedReader = new HttpGoogleSheetsReader(
      { getAccessToken: vi.fn().mockResolvedValue("token") },
      vi.fn().mockResolvedValue(new Response("", { status: 403 })),
    );
    await expect(
      failedReader.listWorksheets("spreadsheet-1"),
    ).rejects.toMatchObject({
      code: "GOOGLE_SHEETS_REQUEST_FAILED",
    });
  });
});
