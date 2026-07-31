import { z } from "zod";

import {
  aiAgentNameSchema,
  aiApprovalStatusSchema,
  aiExecutionEventTypeSchema,
  aiExecutionStatusSchema,
  aiImmutableRecordSchema,
  aiJsonObjectSchema,
  aiJsonValueSchema,
  aiKeySchema,
  aiMoneySchema,
  aiProviderSchema,
  aiSha256Schema,
  aiTenantScopeSchema,
  aiVersionTagSchema,
} from "./ai-common.js";

export const aiExecutionSchema = aiTenantScopeSchema.extend({
  agentName: aiAgentNameSchema,
  agentVersion: aiVersionTagSchema,
  approvalStatus: aiApprovalStatusSchema,
  cachedInputTokens: z.number().int().nonnegative(),
  cancellationRequestedAt: z.coerce.date().nullable(),
  completionTokens: z.number().int().nonnegative(),
  correlationId: z.uuid(),
  createdAt: z.coerce.date(),
  errorCode: z.string().max(100).nullable(),
  errorMessage: z.string().max(4_000).nullable(),
  estimatedCost: aiMoneySchema,
  finishedAt: z.coerce.date().nullable(),
  id: z.uuid(),
  inputHash: aiSha256Schema,
  latencyMs: z.number().int().nonnegative().nullable(),
  model: z.string().max(160).nullable(),
  modelRouteKey: aiKeySchema.nullable(),
  output: aiJsonValueSchema.nullable(),
  parentExecutionId: z.uuid().nullable(),
  pricingSnapshot: aiJsonObjectSchema,
  promptTokens: z.number().int().nonnegative(),
  promptVersionId: z.uuid().nullable(),
  provider: aiProviderSchema.nullable(),
  reasoningTokens: z.number().int().nonnegative(),
  requestedByUserId: z.uuid().nullable(),
  retryCount: z.number().int().nonnegative(),
  rootExecutionId: z.uuid().nullable(),
  startedAt: z.coerce.date().nullable(),
  status: aiExecutionStatusSchema,
  timeoutMs: z.number().int().positive(),
  totalTokens: z.number().int().nonnegative(),
  updatedAt: z.coerce.date(),
  version: z.number().int().positive(),
});

export const aiExecutionEventSchema = aiImmutableRecordSchema
  .omit({ createdAt: true })
  .extend({
    attempt: z.number().int().nonnegative(),
    executionId: z.uuid(),
    metadata: aiJsonObjectSchema,
    occurredAt: z.coerce.date(),
    sequence: z.number().int().positive(),
    type: aiExecutionEventTypeSchema,
  });

export const aiExecutionMemorySchema = aiTenantScopeSchema.extend({
  createdAt: z.coerce.date(),
  executionId: z.uuid(),
  expiresAt: z.coerce.date(),
  id: z.uuid(),
  key: aiKeySchema,
  updatedAt: z.coerce.date(),
  value: aiJsonValueSchema,
});

export const aiExecutionEvidenceSchema = aiImmutableRecordSchema.extend({
  evidenceId: z.uuid(),
  executionId: z.uuid(),
});

export type AiExecution = z.output<typeof aiExecutionSchema>;
export type AiExecutionEvent = z.output<typeof aiExecutionEventSchema>;
export type AiExecutionMemory = z.output<typeof aiExecutionMemorySchema>;
export type AiExecutionEvidence = z.output<typeof aiExecutionEvidenceSchema>;
