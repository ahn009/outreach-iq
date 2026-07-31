import { z } from "zod";

const evidenceIdsSchema = z.array(z.uuid()).max(50);
const boundedText = z.string().trim().min(1).max(4_000);
const confidence = z.number().min(0).max(1);
const score = z.number().min(0).max(100);

export const emailAgentInputSchema = z
  .object({
    companyId: z.uuid(),
    contactId: z.uuid(),
    strategyArtifactId: z.uuid(),
  })
  .strict();

export const emailDraftGenerationSchema = z
  .object({
    routeKey: z.string().trim().min(1).max(100).optional(),
    strategyArtifactId: z.uuid(),
  })
  .strict();

export const emailPlanOutputSchema = z
  .object({
    callToActionStrategy: boundedText,
    factsMayReference: z
      .array(
        z
          .object({
            evidenceIds: evidenceIdsSchema.min(1),
            fact: boundedText,
          })
          .strict(),
      )
      .max(30),
    factsMustNeverReference: z.array(boundedText).max(30),
    keyBusinessProblem: boundedText,
    objectionAvoidance: z.array(boundedText).max(20),
    openingAngle: boundedText,
    outreachObjective: boundedText,
    personalizationStrategy: boundedText,
    recommendedTone: boundedText,
    valueProposition: boundedText,
  })
  .strict();

export const subjectLineOutputSchema = z
  .object({
    candidates: z
      .array(
        z
          .object({
            estimatedCuriosity: confidence,
            estimatedProfessionalism: confidence,
            evidenceIds: evidenceIdsSchema,
            personalizationType: z.enum([
              "company",
              "contact",
              "industry",
              "opportunity",
              "none",
            ]),
            rank: z.number().int().positive(),
            spamRisk: confidence,
            style: z.enum([
              "direct",
              "curiosity",
              "benefit",
              "question",
              "neutral",
            ]),
            text: z.string().trim().min(1).max(120),
          })
          .strict(),
      )
      .min(3)
      .max(10),
  })
  .strict()
  .superRefine((output, context) => {
    const ranks = output.candidates.map(({ rank }) => rank);
    if (new Set(ranks).size !== ranks.length) {
      context.addIssue({
        code: "custom",
        message: "Subject ranks must be unique.",
      });
    }
  });

export const openingLineOutputSchema = z
  .object({
    candidates: z
      .array(
        z
          .object({
            evidenceIds: evidenceIdsSchema.min(1),
            rank: z.number().int().positive(),
            strategy: z.enum([
              "observation",
              "compliment",
              "industry_insight",
              "business_opportunity",
              "recent_company_activity",
              "mutual_context",
            ]),
            text: z.string().trim().min(1).max(800),
          })
          .strict(),
      )
      .min(2)
      .max(8),
  })
  .strict();

export const ctaOutputSchema = z
  .object({
    candidates: z
      .array(
        z
          .object({
            confidence,
            evidenceIds: evidenceIdsSchema,
            expectedFriction: z.enum(["very_low", "low", "medium", "high"]),
            rank: z.number().int().positive(),
            text: z.string().trim().min(1).max(500),
            type: z.enum([
              "meeting_request",
              "short_call",
              "demo",
              "reply_request",
              "resource_offer",
              "soft",
            ]),
          })
          .strict(),
      )
      .min(3)
      .max(10),
  })
  .strict();

export const emailSectionSchema = z
  .object({
    evidenceIds: evidenceIdsSchema,
    text: z.string().trim().min(1).max(2_000),
  })
  .strict();

export const emailBodyOutputSchema = z
  .object({
    closing: emailSectionSchema,
    context: emailSectionSchema,
    cta: emailSectionSchema,
    opening: emailSectionSchema,
    opportunity: emailSectionSchema,
    value: emailSectionSchema,
  })
  .strict();

export const factVerificationOutputSchema = z
  .object({
    results: z
      .array(
        z
          .object({
            evidenceIds: evidenceIdsSchema,
            factual: z.boolean(),
            sentence: boundedText,
            supported: z.boolean(),
            reason: boundedText,
          })
          .strict(),
      )
      .min(1)
      .max(100),
    unsupportedStatements: z.array(boundedText).max(100),
    verified: z.boolean(),
  })
  .strict()
  .superRefine((output, context) => {
    const unsupported = output.results.filter(
      (result) => result.factual && !result.supported,
    );
    if (
      output.verified !==
      (unsupported.length === 0 && output.unsupportedStatements.length === 0)
    ) {
      context.addIssue({
        code: "custom",
        message:
          "Verification status must match unsupported factual statements.",
      });
    }
    for (const result of output.results) {
      if (
        result.factual &&
        result.supported &&
        result.evidenceIds.length === 0
      ) {
        context.addIssue({
          code: "custom",
          message: "Supported factual statements require evidence.",
        });
      }
    }
  });

export const deliverabilityReviewOutputSchema = z
  .object({
    deliverabilityScore: score,
    excessiveCapitalization: z.boolean(),
    improvements: z.array(boundedText).max(30),
    linkCount: z.number().int().nonnegative(),
    promotionalLanguage: z.array(boundedText).max(30),
    readingDifficulty: z.enum(["easy", "moderate", "difficult"]),
    spamRisk: z.enum(["low", "medium", "high"]),
    spamTriggerWords: z.array(z.string().trim().min(1).max(100)).max(50),
    ctaAggressiveness: z.enum(["soft", "balanced", "aggressive"]),
  })
  .strict();

export const qualityReviewOutputSchema = z
  .object({
    evidenceCoverage: score,
    finalQualityScore: score,
    grammar: score,
    hallucinationRisk: z.enum(["low", "medium", "high"]),
    improvementRecommendations: z.array(boundedText).max(30),
    personalizationQuality: score,
    persuasiveness: score,
    professionalism: score,
    readability: score,
    readyForReview: z.boolean(),
    toneConsistency: score,
  })
  .strict();

export const artifactReviewSchema = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    notes: z.string().trim().min(1).max(4_000).nullable().default(null),
  })
  .strict();

export const draftParametersSchema = z.object({ id: z.uuid() }).strict();
export const draftVersionParametersSchema = z
  .object({ id: z.uuid(), versionNumber: z.coerce.number().int().positive() })
  .strict();
export const artifactParametersSchema = z.object({ id: z.uuid() }).strict();
export const draftListQuerySchema = z
  .object({
    companyId: z.uuid().optional(),
    contactId: z.uuid().optional(),
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    status: z
      .enum(["draft", "in_review", "approved", "rejected", "archived"])
      .optional(),
  })
  .strict();
export const draftTransitionSchema = z
  .object({
    expectedVersion: z.number().int().positive(),
    notes: z.string().trim().min(1).max(4_000).nullable().default(null),
  })
  .strict();
export const draftRegenerateSchema = z
  .object({
    expectedVersion: z.number().int().positive(),
    routeKey: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

export type EmailAgentInput = z.output<typeof emailAgentInputSchema>;
export type EmailPlanOutput = z.output<typeof emailPlanOutputSchema>;
export type SubjectLineOutput = z.output<typeof subjectLineOutputSchema>;
export type OpeningLineOutput = z.output<typeof openingLineOutputSchema>;
export type CtaOutput = z.output<typeof ctaOutputSchema>;
export type EmailBodyOutput = z.output<typeof emailBodyOutputSchema>;
export type FactVerificationOutput = z.output<
  typeof factVerificationOutputSchema
>;
export type DeliverabilityReviewOutput = z.output<
  typeof deliverabilityReviewOutputSchema
>;
export type QualityReviewOutput = z.output<typeof qualityReviewOutputSchema>;
