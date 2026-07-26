import { z } from "zod";

import { mutableEntityFields } from "./common.js";
import {
  leadSourceSchema,
  paginationInputSchema,
  tenantFields,
} from "./lead-common.js";

const nullableText = (maximum: number) =>
  z.string().trim().min(1).max(maximum).nullable();

export const companySchema = z.object({
  ...mutableEntityFields,
  ...tenantFields,
  city: nullableText(150),
  companySize: nullableText(100),
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .nullable(),
  description: z.string().nullable(),
  domain: nullableText(255),
  employeeCount: z.int().nonnegative().nullable(),
  headquarters: nullableText(255),
  industry: nullableText(150),
  legalName: nullableText(255),
  linkedinUrl: z.url().nullable(),
  name: z.string().trim().min(1).max(255),
  normalizedDomain: nullableText(255),
  normalizedLinkedinUrl: nullableText(2048),
  normalizedName: z.string().trim().min(1).max(255),
  normalizedPhone: nullableText(50),
  phone: nullableText(50),
  source: leadSourceSchema,
  website: z.url().nullable(),
});

export const createCompanySchema = companySchema
  .omit({
    createdAt: true,
    deletedAt: true,
    id: true,
    normalizedDomain: true,
    normalizedLinkedinUrl: true,
    normalizedName: true,
    normalizedPhone: true,
    updatedAt: true,
    version: true,
  })
  .extend({
    city: nullableText(150).default(null),
    companySize: nullableText(100).default(null),
    country: z.string().trim().length(2).nullable().default(null),
    description: z.string().trim().min(1).nullable().default(null),
    domain: nullableText(255).default(null),
    employeeCount: z.int().nonnegative().nullable().default(null),
    headquarters: nullableText(255).default(null),
    industry: nullableText(150).default(null),
    legalName: nullableText(255).default(null),
    linkedinUrl: z.url().nullable().default(null),
    phone: nullableText(50).default(null),
    source: leadSourceSchema.default("manual"),
    website: z.url().nullable().default(null),
  });

export const updateCompanySchema = createCompanySchema
  .omit({ organizationId: true, workspaceId: true })
  .partial()
  .extend({ expectedVersion: z.int().positive() });

export const companyListQuerySchema = paginationInputSchema.extend({
  country: z.string().trim().length(2).optional(),
  industry: z.string().trim().min(1).max(150).optional(),
  leadListId: z.uuid().optional(),
  search: z.string().trim().min(1).max(200).optional(),
  sortBy: z
    .enum(["name", "createdAt", "updatedAt", "employeeCount"])
    .default("createdAt"),
  sortDirection: z.enum(["asc", "desc"]).default("desc"),
  tagId: z.uuid().optional(),
});

export type Company = z.output<typeof companySchema>;
export type CreateCompanyInput = z.input<typeof createCompanySchema>;
export type UpdateCompanyInput = z.input<typeof updateCompanySchema>;
export type CompanyListQuery = z.input<typeof companyListQuerySchema>;
