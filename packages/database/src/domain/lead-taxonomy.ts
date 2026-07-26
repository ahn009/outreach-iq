import { z } from "zod";

import { mutableEntityFields } from "./common.js";
import { leadEntityTypeSchema, tenantFields } from "./lead-common.js";

export const tagSchema = z.object({
  ...mutableEntityFields,
  ...tenantFields,
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .nullable(),
  name: z.string().trim().min(1).max(100),
  normalizedName: z.string().trim().min(1).max(100),
});

export const createTagSchema = tagSchema
  .omit({
    createdAt: true,
    deletedAt: true,
    id: true,
    normalizedName: true,
    updatedAt: true,
    version: true,
  })
  .extend({
    color: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/)
      .nullable()
      .default(null),
  });

export const leadListSchema = z.object({
  ...mutableEntityFields,
  ...tenantFields,
  description: z.string().nullable(),
  name: z.string().trim().min(1).max(150),
  normalizedName: z.string().trim().min(1).max(150),
});

export const createLeadListSchema = leadListSchema
  .omit({
    createdAt: true,
    deletedAt: true,
    id: true,
    normalizedName: true,
    updatedAt: true,
    version: true,
  })
  .extend({
    description: z.string().trim().min(1).nullable().default(null),
  });

export const leadListMemberSchema = z.object({
  ...tenantFields,
  companyId: z.uuid().nullable(),
  contactId: z.uuid().nullable(),
  createdAt: z.date(),
  entityType: leadEntityTypeSchema,
  id: z.uuid(),
  leadListId: z.uuid(),
});

export const addLeadListMemberSchema = z
  .object({
    ...tenantFields,
    companyId: z.uuid().nullable().default(null),
    contactId: z.uuid().nullable().default(null),
    entityType: leadEntityTypeSchema,
    leadListId: z.uuid(),
  })
  .refine(
    (value) =>
      (value.entityType === "company" &&
        value.companyId !== null &&
        value.contactId === null) ||
      (value.entityType === "contact" &&
        value.contactId !== null &&
        value.companyId === null),
    { message: "Exactly one matching lead target is required." },
  );

export const leadNoteSchema = z.object({
  ...mutableEntityFields,
  ...tenantFields,
  authorUserId: z.uuid().nullable(),
  body: z.string().trim().min(1).max(10_000),
  companyId: z.uuid().nullable(),
  contactId: z.uuid().nullable(),
  entityType: leadEntityTypeSchema,
});

export const createLeadNoteSchema = leadNoteSchema
  .omit({
    createdAt: true,
    deletedAt: true,
    id: true,
    updatedAt: true,
    version: true,
  })
  .refine(
    (value) =>
      (value.entityType === "company" &&
        value.companyId !== null &&
        value.contactId === null) ||
      (value.entityType === "contact" &&
        value.contactId !== null &&
        value.companyId === null),
    { message: "Exactly one matching lead target is required." },
  );

export type Tag = z.output<typeof tagSchema>;
export type CreateTagInput = z.input<typeof createTagSchema>;
export type LeadList = z.output<typeof leadListSchema>;
export type CreateLeadListInput = z.input<typeof createLeadListSchema>;
export type LeadListMember = z.output<typeof leadListMemberSchema>;
export type AddLeadListMemberInput = z.input<typeof addLeadListMemberSchema>;
export type LeadNote = z.output<typeof leadNoteSchema>;
export type CreateLeadNoteInput = z.input<typeof createLeadNoteSchema>;
