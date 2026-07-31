import { z } from "zod";

import {
  aiAgentNameSchema,
  aiImmutableRecordSchema,
  aiJsonValueSchema,
  aiMoneySchema,
  aiProviderSchema,
  aiVersionTagSchema,
} from "./ai-common.js";

export const aiArtifactTypeSchema = z.enum([
  "company_profile",
  "pain_point_analysis",
  "opportunity_detection",
  "offer_matching",
  "outreach_strategy",
  "contact_persona",
  "communication_style",
  "email_plan",
  "subject_lines",
  "opening_lines",
  "email_body",
  "cta_options",
  "fact_verification",
  "deliverability_review",
  "quality_review",
]);

export const aiArtifactSchema = aiImmutableRecordSchema.extend({
  agentName: aiAgentNameSchema,
  agentVersion: aiVersionTagSchema,
  artifactType: aiArtifactTypeSchema,
  cachedInputTokens: z.number().int().nonnegative(),
  companyId: z.uuid(),
  completionTokens: z.number().int().nonnegative(),
  contactId: z.uuid().nullable(),
  estimatedCost: aiMoneySchema,
  executionId: z.uuid(),
  fallback: z.boolean(),
  input: aiJsonValueSchema,
  latencyMs: z.number().int().nonnegative().nullable(),
  model: z.string().trim().min(1).max(160),
  output: aiJsonValueSchema,
  promptTokens: z.number().int().nonnegative(),
  promptVersionId: z.uuid(),
  provider: aiProviderSchema,
  reasoningTokens: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
});

export const aiArtifactEvidenceSchema = aiImmutableRecordSchema.extend({
  artifactId: z.uuid(),
  evidenceId: z.uuid(),
});

export const aiArtifactDependencySchema = aiImmutableRecordSchema.extend({
  artifactId: z.uuid(),
  dependencyArtifactId: z.uuid(),
});

export type AiArtifactType = z.output<typeof aiArtifactTypeSchema>;
export type AiArtifact = z.output<typeof aiArtifactSchema>;
export type AiArtifactEvidence = z.output<typeof aiArtifactEvidenceSchema>;
export type AiArtifactDependency = z.output<typeof aiArtifactDependencySchema>;
