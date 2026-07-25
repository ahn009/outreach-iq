import { z } from "zod";

import { jsonObjectSchema, mutableEntityFields, slugSchema } from "./common.js";

export const organizationPlanSchema = z.enum([
  "starter",
  "professional",
  "enterprise",
]);

export const organizationSchema = z.object({
  ...mutableEntityFields,
  logo: z.url().nullable(),
  metadata: jsonObjectSchema,
  name: z.string().trim().min(1).max(255),
  plan: organizationPlanSchema,
  slug: slugSchema,
});

export const createOrganizationSchema = organizationSchema
  .pick({
    logo: true,
    metadata: true,
    name: true,
    plan: true,
    slug: true,
  })
  .extend({
    logo: z.url().nullable().default(null),
    metadata: jsonObjectSchema.default({}),
    plan: organizationPlanSchema.default("starter"),
  });

export type Organization = z.output<typeof organizationSchema>;
export type CreateOrganizationInput = z.input<typeof createOrganizationSchema>;
