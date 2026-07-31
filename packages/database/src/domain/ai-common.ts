import { z } from "zod";

import { jsonObjectSchema, jsonValueSchema, keySchema } from "./common.js";

export const aiProviderSchema = z.enum([
  "openai",
  "anthropic",
  "gemini",
  "openrouter",
  "local",
]);

export const aiReasoningEffortSchema = z.enum([
  "none",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
]);

export const aiExecutionStatusSchema = z.enum([
  "pending",
  "running",
  "retrying",
  "succeeded",
  "succeeded_with_fallback",
  "validation_failed",
  "failed",
  "cancelling",
  "cancelled",
  "timed_out",
]);

export const aiExecutionEventTypeSchema = z.enum([
  "started",
  "dependency_started",
  "model_selected",
  "provider_requested",
  "provider_completed",
  "retry_scheduled",
  "validation_failed",
  "cancellation_requested",
  "cancelled",
  "completed",
  "failed",
]);

export const aiApprovalStatusSchema = z.enum([
  "not_required",
  "pending",
  "approved",
  "changes_requested",
  "rejected",
]);

export const aiTenantScopeSchema = z.object({
  organizationId: z.uuid(),
  workspaceId: z.uuid(),
});

export const aiMutableRecordSchema = aiTenantScopeSchema.extend({
  createdAt: z.coerce.date(),
  deletedAt: z.coerce.date().nullable(),
  id: z.uuid(),
  updatedAt: z.coerce.date(),
  version: z.number().int().positive(),
});

export const aiImmutableRecordSchema = aiTenantScopeSchema.extend({
  createdAt: z.coerce.date(),
  id: z.uuid(),
});

export const aiJsonValueSchema = jsonValueSchema;
export const aiJsonObjectSchema = jsonObjectSchema;
export const aiKeySchema = keySchema.max(100);
export const aiAgentNameSchema = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(/^[a-z][a-z0-9-]*$/);
export const aiVersionTagSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/);
export const aiSha256Schema = z.string().regex(/^[0-9a-f]{64}$/);
export const aiMoneySchema = z.number().finite().nonnegative();

export type AiProvider = z.output<typeof aiProviderSchema>;
export type AiReasoningEffort = z.output<typeof aiReasoningEffortSchema>;
export type AiExecutionStatus = z.output<typeof aiExecutionStatusSchema>;
export type AiExecutionEventType = z.output<typeof aiExecutionEventTypeSchema>;
export type AiApprovalStatus = z.output<typeof aiApprovalStatusSchema>;
export type AiTenantScope = z.output<typeof aiTenantScopeSchema>;
export type AiJsonValue = z.output<typeof aiJsonValueSchema>;
export type AiJsonObject = z.output<typeof aiJsonObjectSchema>;
