import {
  companyListQuerySchema,
  contactListQuerySchema,
  createCompanySchema,
  createContactSchema,
  customFieldSchema,
  createLeadListSchema,
  createTagSchema,
  importSourceTypeSchema,
  leadEntityTypeSchema,
  paginationInputSchema,
  updateCompanySchema,
  updateContactSchema,
} from "@outreach-iq/database";
import { z } from "zod";

import { importColumnTargets } from "./import/import.types.js";

export const identifierParametersSchema = z.object({ id: z.uuid() });

export const companyCreateRequestSchema = createCompanySchema.omit({
  organizationId: true,
  workspaceId: true,
});
export const companyUpdateRequestSchema = updateCompanySchema;
export const companyQuerySchema = companyListQuerySchema;

export const contactCreateRequestSchema = createContactSchema.omit({
  organizationId: true,
  workspaceId: true,
});
export const contactUpdateRequestSchema = updateContactSchema;
export const contactQuerySchema = contactListQuerySchema;

export const tagCreateRequestSchema = createTagSchema.omit({
  organizationId: true,
  workspaceId: true,
});
export const leadListCreateRequestSchema = createLeadListSchema.omit({
  organizationId: true,
  workspaceId: true,
});

export const leadListMemberRequestSchema = z.object({
  entityId: z.uuid(),
  entityType: leadEntityTypeSchema,
});

export const customFieldCreateRequestSchema = customFieldSchema
  .omit({
    createdAt: true,
    deletedAt: true,
    id: true,
    organizationId: true,
    updatedAt: true,
    version: true,
    workspaceId: true,
  })
  .superRefine((value, context) => {
    if (value.type === "select" && value.options.length === 0) {
      context.addIssue({
        code: "custom",
        message: "Select fields require at least one option.",
        path: ["options"],
      });
    }
    if (value.type !== "select" && value.options.length > 0) {
      context.addIssue({
        code: "custom",
        message: "Only select fields may define options.",
        path: ["options"],
      });
    }
  });

export const customFieldValueRequestSchema = z.object({
  entityId: z.uuid(),
  entityType: leadEntityTypeSchema,
  value: z.union([z.string(), z.number().finite(), z.boolean()]),
});

export const notesQuerySchema = z.object({
  entityId: z.uuid(),
  entityType: leadEntityTypeSchema,
});

export const noteCreateRequestSchema = notesQuerySchema.extend({
  body: z.string().trim().min(1).max(10_000),
});

const mappingSchema = z.record(
  z.string().trim().min(1),
  z.enum(importColumnTargets),
);

export const importUploadFieldsSchema = z.object({
  mapping: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }, mappingSchema),
  mappingName: z.string().trim().min(1).max(150).optional(),
  worksheet: z.string().trim().min(1).max(150).optional(),
});

export const googleSheetImportSchema = z.object({
  mapping: mappingSchema,
  mappingName: z.string().trim().min(1).max(150).optional(),
  spreadsheetId: z.string().trim().min(10).max(200),
  worksheet: z.string().trim().min(1).max(150),
});

export const googleWorksheetParametersSchema = z.object({
  spreadsheetId: z.string().trim().min(10).max(200),
});

export const importListQuerySchema = paginationInputSchema;
export const importPreviewQuerySchema = paginationInputSchema;

export const columnMappingCreateSchema = z.object({
  mapping: mappingSchema,
  name: z.string().trim().min(1).max(150),
  sourceType: importSourceTypeSchema,
});
