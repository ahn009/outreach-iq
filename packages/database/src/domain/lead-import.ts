import { z } from "zod";

import { immutableEntityFields, jsonObjectSchema } from "./common.js";
import {
  importResolutionStatusSchema,
  importRowStatusSchema,
  importSourceTypeSchema,
  importStatusSchema,
  leadEntityTypeSchema,
  tenantFields,
} from "./lead-common.js";

export const importValidationIssueSchema = z.object({
  code: z.string().trim().min(1).max(100),
  field: z.string().trim().min(1).max(150).nullable(),
  message: z.string().trim().min(1).max(500),
});

export const duplicateEvidenceSchema = z.object({
  candidateId: z.uuid(),
  entityType: leadEntityTypeSchema,
  fields: z.array(
    z.object({
      field: z.enum([
        "email",
        "domain",
        "company_name",
        "linkedin_url",
        "phone",
      ]),
      inputValue: z.string(),
      matchedValue: z.string(),
      score: z.number().min(0).max(1),
    }),
  ),
  score: z.number().min(0).max(1),
});

export const importJobSchema = z.object({
  ...immutableEntityFields,
  ...tenantFields,
  columnMapping: z.record(z.string(), z.string()),
  createdByUserId: z.uuid().nullable(),
  duplicateCount: z.int().nonnegative(),
  errorReport: z.json().nullable(),
  finishedAt: z.date().nullable(),
  progress: z.int().min(0).max(100),
  rowsFailed: z.int().nonnegative(),
  rowsImported: z.int().nonnegative(),
  rowsProcessed: z.int().nonnegative(),
  sourceMetadata: jsonObjectSchema,
  sourceName: z.string().trim().min(1).max(255),
  sourceType: importSourceTypeSchema,
  startedAt: z.date().nullable(),
  status: importStatusSchema,
  totalRows: z.int().nonnegative(),
  updatedAt: z.date(),
  version: z.int().positive(),
});

export const importRowSchema = z.object({
  ...immutableEntityFields,
  ...tenantFields,
  duplicateMatches: z.array(duplicateEvidenceSchema),
  importedCompanyId: z.uuid().nullable(),
  importedContactId: z.uuid().nullable(),
  importJobId: z.uuid(),
  normalizedData: jsonObjectSchema,
  originalData: jsonObjectSchema,
  rowNumber: z.int().positive(),
  status: importRowStatusSchema,
  validationErrors: z.array(importValidationIssueSchema),
});

export const importErrorSchema = z.object({
  ...immutableEntityFields,
  ...tenantFields,
  importJobId: z.uuid(),
  originalData: jsonObjectSchema,
  reason: z.string().trim().min(1),
  resolutionNote: z.string().nullable(),
  resolutionStatus: importResolutionStatusSchema,
  rowNumber: z.int().positive(),
  updatedAt: z.date(),
  validationErrors: z.array(importValidationIssueSchema),
});

export const columnMappingSchema = z.object({
  ...immutableEntityFields,
  ...tenantFields,
  deletedAt: z.date().nullable(),
  mapping: z.record(z.string(), z.string()),
  name: z.string().trim().min(1).max(150),
  normalizedName: z.string().trim().min(1).max(150),
  sourceType: importSourceTypeSchema,
  updatedAt: z.date(),
  version: z.int().positive(),
});

export const duplicateRuleSchema = z.object({
  enabled: z.boolean(),
  field: z.enum(["email", "domain", "company_name", "linkedin_url", "phone"]),
  mode: z.enum(["exact", "fuzzy"]),
  weight: z.number().positive().max(1),
});

export const duplicateRuleSetSchema = z.object({
  ...immutableEntityFields,
  ...tenantFields,
  deletedAt: z.date().nullable(),
  entityType: leadEntityTypeSchema,
  isDefault: z.boolean(),
  rules: z.array(duplicateRuleSchema).min(1),
  threshold: z.number().positive().max(1),
  updatedAt: z.date(),
  version: z.int().positive(),
});

export type ImportValidationIssue = z.output<
  typeof importValidationIssueSchema
>;
export type DuplicateEvidence = z.output<typeof duplicateEvidenceSchema>;
export type ImportJob = z.output<typeof importJobSchema>;
export type ImportRow = z.output<typeof importRowSchema>;
export type ImportError = z.output<typeof importErrorSchema>;
export type ColumnMapping = z.output<typeof columnMappingSchema>;
export type DuplicateRule = z.output<typeof duplicateRuleSchema>;
export type DuplicateRuleSet = z.output<typeof duplicateRuleSetSchema>;
