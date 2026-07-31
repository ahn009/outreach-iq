import { z } from "zod";

import { analysisStatusSchema } from "./common.schemas.js";

export const painPointOutputSchema = z
  .object({
    analysisStatus: analysisStatusSchema,
    painPoints: z
      .array(
        z
          .object({
            category: z.enum([
              "operations",
              "marketing",
              "sales",
              "technical",
              "customer_experience",
            ]),
            confidence: z.number().min(0).max(1),
            description: z.string().trim().min(1).max(1_500),
            evidenceIds: z.array(z.uuid()).min(1).max(20),
            reasoning: z.string().trim().min(1).max(2_000),
            verificationStatus: z.enum([
              "evidence_supported",
              "requires_confirmation",
              "do_not_use",
            ]),
          })
          .strict(),
      )
      .max(30),
  })
  .strict();

export const opportunityOutputSchema = z
  .object({
    analysisStatus: analysisStatusSchema,
    opportunities: z
      .array(
        z
          .object({
            businessImpact: z.string().trim().min(1).max(1_500),
            description: z.string().trim().min(1).max(1_500),
            evidenceIds: z.array(z.uuid()).min(1).max(20),
            opportunityType: z.enum([
              "online_booking",
              "calls_to_action",
              "website_performance",
              "trust_signals",
              "seo",
              "contact_methods",
              "social_proof",
              "branding",
              "accessibility",
              "other",
            ]),
            priority: z.enum(["low", "medium", "high", "critical"]),
          })
          .strict(),
      )
      .max(30),
  })
  .strict();

export const offerMatchingOutputSchema = z
  .object({
    analysisStatus: analysisStatusSchema,
    recommendations: z
      .array(
        z
          .object({
            confidence: z.number().min(0).max(1),
            evidenceIds: z.array(z.uuid()).min(1).max(20),
            expectedValue: z.string().trim().min(1).max(1_500),
            opportunityTypes: z
              .array(z.string().trim().min(1).max(100))
              .min(1)
              .max(20),
            service: z.string().trim().min(1).max(200),
            serviceId: z.string().trim().min(1).max(100),
            whyItFits: z.string().trim().min(1).max(2_000),
          })
          .strict(),
      )
      .max(30),
  })
  .strict();

export type PainPointOutput = z.output<typeof painPointOutputSchema>;
export type OpportunityOutput = z.output<typeof opportunityOutputSchema>;
export type OfferMatchingOutput = z.output<typeof offerMatchingOutputSchema>;
