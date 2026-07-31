import { aiArtifactTypeSchema, aiKeySchema } from "@outreach-iq/database";
import { z } from "zod";

import {
  companyEvidenceInputSchema,
  contactPersonaInputSchema,
  offerMatchingInputSchema,
  outreachStrategyInputSchema,
} from "./common.schemas.js";

export const businessIntelligenceAgentNameSchema = z.enum([
  "company-profile",
  "pain-point-analysis",
  "opportunity-detection",
  "offer-matching",
  "outreach-strategy",
  "contact-persona",
  "communication-style",
]);

export const companyIntelligenceParametersSchema = z
  .object({ companyId: z.uuid() })
  .strict();

export const artifactParametersSchema = z.object({ id: z.uuid() }).strict();

export const contactArtifactQuerySchema = z
  .object({ contactId: z.uuid().optional() })
  .strict();

export const artifactHistoryQuerySchema = z
  .object({
    artifactType: aiArtifactTypeSchema.optional(),
    contactId: z.uuid().optional(),
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(100).default(25),
  })
  .strict();

export const routeSelectionSchema = z
  .object({ routeKey: aiKeySchema.optional() })
  .strict();

export const companyIntelligenceRunSchema = companyEvidenceInputSchema
  .extend(routeSelectionSchema.shape)
  .strict();

export const offerMatchingRunSchema = offerMatchingInputSchema
  .extend(routeSelectionSchema.shape)
  .strict();

export const contactIntelligenceRunSchema = contactPersonaInputSchema
  .extend(routeSelectionSchema.shape)
  .strict();

export const strategyRunSchema = outreachStrategyInputSchema
  .extend(routeSelectionSchema.shape)
  .strict();

export type BusinessIntelligenceAgentName = z.output<
  typeof businessIntelligenceAgentNameSchema
>;
export type BusinessIntelligenceRunInput =
  | z.output<typeof companyIntelligenceRunSchema>
  | z.output<typeof offerMatchingRunSchema>
  | z.output<typeof contactIntelligenceRunSchema>
  | z.output<typeof strategyRunSchema>;
