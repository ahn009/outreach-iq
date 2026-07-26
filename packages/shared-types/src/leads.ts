import { z } from "zod";

const nullableString = z.string().nullable();
const leadSource = z.enum(["manual", "csv", "xlsx", "google_sheets", "api"]);
const common = {
  createdAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  id: z.uuid(),
  organizationId: z.uuid(),
  updatedAt: z.iso.datetime(),
  version: z.number().int(),
  workspaceId: z.uuid(),
} as const;

export const companyResponseSchema = z.object({
  ...common,
  city: nullableString,
  companySize: nullableString,
  country: nullableString,
  description: nullableString,
  domain: nullableString,
  employeeCount: z.number().int().nullable(),
  headquarters: nullableString,
  industry: nullableString,
  legalName: nullableString,
  linkedinUrl: nullableString,
  name: z.string(),
  phone: nullableString,
  source: leadSource,
  website: nullableString,
});

export const contactResponseSchema = z.object({
  ...common,
  companyId: z.uuid().nullable(),
  email: nullableString,
  firstName: z.string(),
  fullName: z.string(),
  jobTitle: nullableString,
  language: nullableString,
  lastName: nullableString,
  linkedinUrl: nullableString,
  notes: nullableString,
  phone: nullableString,
  source: leadSource,
  status: z.enum(["active", "inactive", "invalid", "do_not_contact"]),
  timezone: nullableString,
});

export const tagResponseSchema = z.object({
  ...common,
  color: nullableString,
  name: z.string(),
});

export const leadListResponseSchema = z.object({
  ...common,
  description: nullableString,
  name: z.string(),
});

export const customFieldResponseSchema = z.object({
  ...common,
  entityType: z.enum(["company", "contact"]),
  isRequired: z.boolean(),
  key: z.string(),
  name: z.string(),
  options: z.array(z.object({ label: z.string(), value: z.string() })),
  position: z.number().int(),
  type: z.enum(["text", "number", "date", "boolean", "url", "select"]),
});

export const importJobResponseSchema = z.object({
  columnMapping: z.record(z.string(), z.string()),
  createdAt: z.iso.datetime(),
  createdByUserId: z.uuid().nullable(),
  duplicateCount: z.number().int(),
  errorReport: z.unknown().nullable(),
  finishedAt: z.iso.datetime().nullable(),
  id: z.uuid(),
  organizationId: z.uuid(),
  progress: z.number().int(),
  rowsFailed: z.number().int(),
  rowsImported: z.number().int(),
  rowsProcessed: z.number().int(),
  sourceMetadata: z.record(z.string(), z.unknown()),
  sourceName: z.string(),
  sourceType: z.enum(["csv", "xlsx", "google_sheets"]),
  startedAt: z.iso.datetime().nullable(),
  status: z.enum([
    "pending",
    "preview_ready",
    "importing",
    "completed",
    "completed_with_errors",
    "failed",
    "cancelled",
  ]),
  totalRows: z.number().int(),
  updatedAt: z.iso.datetime(),
  version: z.number().int(),
  workspaceId: z.uuid(),
});

export const importRowResponseSchema = z.object({
  createdAt: z.iso.datetime(),
  duplicateMatches: z.array(z.unknown()),
  id: z.uuid(),
  importedCompanyId: z.uuid().nullable(),
  importedContactId: z.uuid().nullable(),
  importJobId: z.uuid(),
  normalizedData: z.record(z.string(), z.unknown()),
  organizationId: z.uuid(),
  originalData: z.record(z.string(), z.unknown()),
  rowNumber: z.number().int(),
  status: z.enum(["valid", "invalid", "duplicate", "imported", "skipped"]),
  validationErrors: z.array(
    z.object({
      code: z.string(),
      field: z.string().nullable(),
      message: z.string(),
    }),
  ),
  workspaceId: z.uuid(),
});

export const pageMetaSchema = z.object({
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});

export type CompanyResponse = z.output<typeof companyResponseSchema>;
export type ContactResponse = z.output<typeof contactResponseSchema>;
export type CustomFieldResponse = z.output<typeof customFieldResponseSchema>;
export type TagResponse = z.output<typeof tagResponseSchema>;
export type LeadListResponse = z.output<typeof leadListResponseSchema>;
export type ImportJobResponse = z.output<typeof importJobResponseSchema>;
export type ImportRowResponse = z.output<typeof importRowResponseSchema>;
export type PageMeta = z.output<typeof pageMetaSchema>;
