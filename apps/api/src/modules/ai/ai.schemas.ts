import {
  aiAgentNameSchema,
  aiExecutionStatusSchema,
  aiKeySchema,
  aiProviderSchema,
  aiReasoningEffortSchema,
} from "@outreach-iq/database";
import { z } from "zod";

export const aiIdentifierSchema = z.object({ id: z.uuid() });

export const aiExecutionQuerySchema = z.object({
  agentName: aiAgentNameSchema.optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  status: aiExecutionStatusSchema.optional(),
});

export const aiPromptPreviewSchema = z
  .object({
    variables: z.record(z.string(), z.json()),
  })
  .strict();

export const aiTestSchema = z
  .object({
    agentName: aiAgentNameSchema,
    input: z.json(),
    mode: z.enum(["preview", "execute"]).default("preview"),
    routeKey: aiKeySchema.optional(),
  })
  .strict();

export const updateAiModelRouteSchema = z
  .object({
    cachedInputCostPerMillion: z.number().finite().nonnegative().optional(),
    enabled: z.boolean().optional(),
    expectedVersion: z.number().int().positive(),
    inputCostPerMillion: z.number().finite().nonnegative().optional(),
    isDefault: z.boolean().optional(),
    maxOutputTokens: z.number().int().min(1).max(128_000).optional(),
    model: z.string().trim().min(1).max(160).optional(),
    outputCostPerMillion: z.number().finite().nonnegative().optional(),
    provider: aiProviderSchema.optional(),
    reasoningEffort: aiReasoningEffortSchema.optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).some((key) => key !== "expectedVersion"),
    { message: "At least one model route field must be updated." },
  );

export type AiTestInput = z.output<typeof aiTestSchema>;
export type UpdateAiModelRouteInput = z.output<typeof updateAiModelRouteSchema>;
