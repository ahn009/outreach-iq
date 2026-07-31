import { z } from "zod";

import {
  analysisStatusSchema,
  evidenceClaimSchema,
  evidenceTextClaimSchema,
  unknownTextClaim,
} from "./common.schemas.js";

const evidenceRecommendationSchema = z
  .object({
    confidence: z.number().min(0).max(1),
    evidenceIds: z.array(z.uuid()).min(1).max(20),
    value: z.string().trim().min(1).max(1_500),
  })
  .strict();

export const contactPersonaOutputSchema = z
  .object({
    analysisStatus: analysisStatusSchema,
    buyingMotivations: z.array(evidenceRecommendationSchema).max(20),
    communicationPreferences: z.array(evidenceRecommendationSchema).max(20),
    decisionPriorities: z.array(evidenceRecommendationSchema).max(20),
    likelyConcerns: z.array(evidenceRecommendationSchema).max(20),
    personaSummary: evidenceTextClaimSchema,
  })
  .strict();

export const communicationStyleOutputSchema = z
  .object({
    analysisStatus: analysisStatusSchema,
    ctaStrength: evidenceClaimSchema(z.enum(["soft", "moderate", "direct"])),
    emailLength: evidenceClaimSchema(z.enum(["very_short", "short", "medium"])),
    emotionalTone: evidenceTextClaimSchema,
    formality: evidenceClaimSchema(
      z.enum(["conversational", "professional", "formal"]),
    ),
    readingLevel: evidenceClaimSchema(
      z.enum(["plain", "business", "specialist"]),
    ),
    technicalDepth: evidenceClaimSchema(
      z.enum(["minimal", "moderate", "detailed"]),
    ),
  })
  .strict();

export const outreachStrategyOutputSchema = z
  .object({
    analysisStatus: analysisStatusSchema,
    ctaStrategy: evidenceTextClaimSchema,
    objectionHandlingIdeas: z.array(evidenceRecommendationSchema).max(20),
    openingAngle: evidenceTextClaimSchema,
    personalizationThemes: z.array(evidenceRecommendationSchema).max(20),
    primaryObjective: evidenceTextClaimSchema,
    recommendedTone: evidenceTextClaimSchema,
    topicsToAvoid: z.array(evidenceRecommendationSchema).max(20),
    valueProposition: evidenceTextClaimSchema,
  })
  .strict();

export const emptyContactPersona = (): z.output<
  typeof contactPersonaOutputSchema
> => ({
  analysisStatus: "insufficient_evidence",
  buyingMotivations: [],
  communicationPreferences: [],
  decisionPriorities: [],
  likelyConcerns: [],
  personaSummary: unknownTextClaim(),
});

export const emptyCommunicationStyle = (): z.output<
  typeof communicationStyleOutputSchema
> => ({
  analysisStatus: "insufficient_evidence",
  ctaStrength: unknownTextClaim(),
  emailLength: unknownTextClaim(),
  emotionalTone: unknownTextClaim(),
  formality: unknownTextClaim(),
  readingLevel: unknownTextClaim(),
  technicalDepth: unknownTextClaim(),
});

export const emptyOutreachStrategy = (): z.output<
  typeof outreachStrategyOutputSchema
> => ({
  analysisStatus: "insufficient_evidence",
  ctaStrategy: unknownTextClaim(),
  objectionHandlingIdeas: [],
  openingAngle: unknownTextClaim(),
  personalizationThemes: [],
  primaryObjective: unknownTextClaim(),
  recommendedTone: unknownTextClaim(),
  topicsToAvoid: [],
  valueProposition: unknownTextClaim(),
});

export type ContactPersonaOutput = z.output<typeof contactPersonaOutputSchema>;
export type CommunicationStyleOutput = z.output<
  typeof communicationStyleOutputSchema
>;
export type OutreachStrategyOutput = z.output<
  typeof outreachStrategyOutputSchema
>;
