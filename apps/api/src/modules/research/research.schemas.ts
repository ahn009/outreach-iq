import { researchJobStatusSchema } from "@outreach-iq/database";
import { z } from "zod";

export const createResearchJobSchema = z
  .object({
    companyId: z.uuid(),
    maxSources: z.coerce.number().int().min(1).max(20).default(8),
  })
  .strict();

export const researchJobQuerySchema = z.object({
  companyId: z.uuid().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  status: researchJobStatusSchema.optional(),
});

export const researchIdentifierSchema = z.object({ id: z.uuid() });
export const researchCompanyIdentifierSchema = z.object({
  companyId: z.uuid(),
});
