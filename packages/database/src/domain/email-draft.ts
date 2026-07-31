import { z } from "zod";

import {
  aiAgentNameSchema,
  aiImmutableRecordSchema,
  aiMoneySchema,
  aiMutableRecordSchema,
  aiTenantScopeSchema,
} from "./ai-common.js";

export const aiArtifactReviewDecisionSchema = z.enum(["approved", "rejected"]);

export const emailDraftStatusSchema = z.enum([
  "draft",
  "in_review",
  "approved",
  "rejected",
  "archived",
]);

export const emailDraftArtifactRoleSchema = z.enum([
  "plan",
  "subject",
  "opening",
  "email",
  "cta",
  "verification",
  "deliverability",
  "quality",
]);

export const emailDraftLifecycleActionSchema = z.enum([
  "generated",
  "submitted_for_review",
  "approved",
  "rejected",
  "regenerated",
  "archived",
]);

export const aiArtifactReviewSchema = aiImmutableRecordSchema.extend({
  artifactId: z.uuid(),
  decision: aiArtifactReviewDecisionSchema,
  notes: z.string().trim().max(4_000).nullable(),
  reviewerUserId: z.uuid().nullable(),
});

export const emailDraftSchema = aiMutableRecordSchema
  .omit({ deletedAt: true })
  .extend({
    companyId: z.uuid(),
    contactId: z.uuid(),
    createdByUserId: z.uuid().nullable(),
    currentVersionNumber: z.number().int().positive(),
    status: emailDraftStatusSchema,
    strategyArtifactId: z.uuid(),
  });

export const emailDraftVersionSchema = aiImmutableRecordSchema.extend({
  cachedInputTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  draftId: z.uuid(),
  estimatedCost: aiMoneySchema,
  promptTokens: z.number().int().nonnegative(),
  reasoningTokens: z.number().int().nonnegative(),
  selectedCtaRank: z.number().int().positive(),
  selectedOpeningRank: z.number().int().positive(),
  selectedSubjectRank: z.number().int().positive(),
  totalLatencyMs: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
  versionNumber: z.number().int().positive(),
});

export const emailDraftVersionArtifactSchema = aiImmutableRecordSchema.extend({
  artifactId: z.uuid(),
  draftVersionId: z.uuid(),
  role: emailDraftArtifactRoleSchema,
});

export const emailDraftVersionEvidenceSchema = aiImmutableRecordSchema.extend({
  draftVersionId: z.uuid(),
  evidenceId: z.uuid(),
});

export const emailDraftVersionPromptSchema = aiImmutableRecordSchema.extend({
  agentName: aiAgentNameSchema,
  draftVersionId: z.uuid(),
  promptVersionId: z.uuid(),
});

export const emailDraftLifecycleEventSchema = aiImmutableRecordSchema.extend({
  action: emailDraftLifecycleActionSchema,
  actorUserId: z.uuid().nullable(),
  draftId: z.uuid(),
  draftVersionId: z.uuid(),
  fromStatus: emailDraftStatusSchema.nullable(),
  notes: z.string().trim().max(4_000).nullable(),
  toStatus: emailDraftStatusSchema,
});

export const emailDraftListQuerySchema = z.object({
  companyId: z.uuid().optional(),
  contactId: z.uuid().optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
  status: emailDraftStatusSchema.optional(),
});

export const emailDraftTenantInputSchema = aiTenantScopeSchema.extend({
  draftId: z.uuid(),
});

export type AiArtifactReviewDecision = z.output<
  typeof aiArtifactReviewDecisionSchema
>;
export type AiArtifactReview = z.output<typeof aiArtifactReviewSchema>;
export type EmailDraftStatus = z.output<typeof emailDraftStatusSchema>;
export type EmailDraftArtifactRole = z.output<
  typeof emailDraftArtifactRoleSchema
>;
export type EmailDraftLifecycleAction = z.output<
  typeof emailDraftLifecycleActionSchema
>;
export type EmailDraft = z.output<typeof emailDraftSchema>;
export type EmailDraftVersion = z.output<typeof emailDraftVersionSchema>;
export type EmailDraftVersionArtifact = z.output<
  typeof emailDraftVersionArtifactSchema
>;
export type EmailDraftVersionEvidence = z.output<
  typeof emailDraftVersionEvidenceSchema
>;
export type EmailDraftVersionPrompt = z.output<
  typeof emailDraftVersionPromptSchema
>;
export type EmailDraftLifecycleEvent = z.output<
  typeof emailDraftLifecycleEventSchema
>;
export type EmailDraftListQuery = z.output<typeof emailDraftListQuerySchema>;
