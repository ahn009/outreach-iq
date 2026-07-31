import { z } from "zod";

import {
  analysisStatusSchema,
  evidenceClaimSchema,
  evidenceTextClaimSchema,
  unknownTextClaim,
} from "./common.schemas.js";

const textListSchema = z.array(z.string().trim().min(1).max(500)).max(30);

export const companyProfileOutputSchema = z
  .object({
    analysisStatus: analysisStatusSchema,
    businessModel: evidenceTextClaimSchema,
    companyMaturity: evidenceClaimSchema(
      z.enum([
        "early_stage",
        "growing",
        "established",
        "enterprise",
        "unknown",
      ]),
    ),
    companySummary: evidenceTextClaimSchema,
    geographicFootprint: evidenceClaimSchema(textListSchema),
    industry: evidenceTextClaimSchema,
    marketingMaturity: evidenceClaimSchema(
      z.enum(["limited", "developing", "mature", "advanced", "unknown"]),
    ),
    onlinePresence: evidenceClaimSchema(
      z
        .object({
          rationale: z.string().trim().min(1).max(2_000),
          score: z.number().int().min(0).max(100),
        })
        .strict(),
    ),
    productsAndServices: evidenceClaimSchema(textListSchema),
    targetAudience: evidenceClaimSchema(textListSchema),
    technologyIndicators: evidenceClaimSchema(textListSchema),
  })
  .strict();

export const emptyCompanyProfile = (): z.output<
  typeof companyProfileOutputSchema
> => ({
  analysisStatus: "insufficient_evidence",
  businessModel: unknownTextClaim(),
  companyMaturity: unknownTextClaim(),
  companySummary: unknownTextClaim(),
  geographicFootprint: unknownTextClaim(),
  industry: unknownTextClaim(),
  marketingMaturity: unknownTextClaim(),
  onlinePresence: unknownTextClaim(),
  productsAndServices: unknownTextClaim(),
  targetAudience: unknownTextClaim(),
  technologyIndicators: unknownTextClaim(),
});

export type CompanyProfileOutput = z.output<typeof companyProfileOutputSchema>;
