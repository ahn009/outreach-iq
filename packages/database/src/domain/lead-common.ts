import { z } from "zod";

export const leadSourceSchema = z.enum([
  "manual",
  "csv",
  "xlsx",
  "google_sheets",
  "api",
]);
export const leadEntityTypeSchema = z.enum(["company", "contact"]);
export const contactStatusSchema = z.enum([
  "active",
  "inactive",
  "invalid",
  "do_not_contact",
]);
export const customFieldTypeSchema = z.enum([
  "text",
  "number",
  "date",
  "boolean",
  "url",
  "select",
]);
export const importSourceTypeSchema = z.enum(["csv", "xlsx", "google_sheets"]);
export const importStatusSchema = z.enum([
  "pending",
  "preview_ready",
  "importing",
  "completed",
  "completed_with_errors",
  "failed",
  "cancelled",
]);
export const importRowStatusSchema = z.enum([
  "valid",
  "invalid",
  "duplicate",
  "imported",
  "skipped",
]);
export const importResolutionStatusSchema = z.enum([
  "unresolved",
  "resolved",
  "ignored",
]);

export const tenantFields = {
  organizationId: z.uuid(),
  workspaceId: z.uuid(),
} as const;

export const paginationInputSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
});

export interface Page<Result> {
  readonly items: readonly Result[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
}

export type LeadSource = z.output<typeof leadSourceSchema>;
export type LeadEntityType = z.output<typeof leadEntityTypeSchema>;
export type ContactStatus = z.output<typeof contactStatusSchema>;
export type CustomFieldType = z.output<typeof customFieldTypeSchema>;
export type ImportSourceType = z.output<typeof importSourceTypeSchema>;
export type ImportStatus = z.output<typeof importStatusSchema>;
export type ImportRowStatus = z.output<typeof importRowStatusSchema>;
export type ImportResolutionStatus = z.output<
  typeof importResolutionStatusSchema
>;
