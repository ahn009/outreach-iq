import { z } from "zod";

import { mutableEntityFields } from "./common.js";
import {
  contactStatusSchema,
  leadSourceSchema,
  paginationInputSchema,
  tenantFields,
} from "./lead-common.js";

const nullableText = (maximum: number) =>
  z.string().trim().min(1).max(maximum).nullable();

export const contactSchema = z.object({
  ...mutableEntityFields,
  ...tenantFields,
  companyId: z.uuid().nullable(),
  email: z.email().nullable(),
  firstName: z.string().trim().min(1).max(150),
  fullName: z.string().trim().min(1).max(301),
  jobTitle: nullableText(200),
  language: nullableText(35),
  lastName: nullableText(150),
  linkedinUrl: z.url().nullable(),
  normalizedEmail: z.email().nullable(),
  normalizedLinkedinUrl: nullableText(2048),
  normalizedPhone: nullableText(50),
  notes: z.string().nullable(),
  phone: nullableText(50),
  source: leadSourceSchema,
  status: contactStatusSchema,
  timezone: nullableText(100),
});

export const createContactSchema = contactSchema
  .omit({
    createdAt: true,
    deletedAt: true,
    fullName: true,
    id: true,
    normalizedEmail: true,
    normalizedLinkedinUrl: true,
    normalizedPhone: true,
    updatedAt: true,
    version: true,
  })
  .extend({
    companyId: z.uuid().nullable().default(null),
    email: z.email().nullable().default(null),
    jobTitle: nullableText(200).default(null),
    language: nullableText(35).default(null),
    lastName: nullableText(150).default(null),
    linkedinUrl: z.url().nullable().default(null),
    notes: z.string().trim().min(1).nullable().default(null),
    phone: nullableText(50).default(null),
    source: leadSourceSchema.default("manual"),
    status: contactStatusSchema.default("active"),
    timezone: nullableText(100).default(null),
  });

export const updateContactSchema = createContactSchema
  .omit({ organizationId: true, workspaceId: true })
  .partial()
  .extend({ expectedVersion: z.int().positive() });

export const contactListQuerySchema = paginationInputSchema.extend({
  companyId: z.uuid().optional(),
  leadListId: z.uuid().optional(),
  search: z.string().trim().min(1).max(200).optional(),
  sortBy: z
    .enum(["fullName", "createdAt", "updatedAt", "status"])
    .default("createdAt"),
  sortDirection: z.enum(["asc", "desc"]).default("desc"),
  status: contactStatusSchema.optional(),
  tagId: z.uuid().optional(),
});

export type Contact = z.output<typeof contactSchema>;
export type CreateContactInput = z.input<typeof createContactSchema>;
export type UpdateContactInput = z.input<typeof updateContactSchema>;
export type ContactListQuery = z.input<typeof contactListQuerySchema>;
