import { z } from "zod";

import {
  aiAgentNameSchema,
  aiKeySchema,
  aiMoneySchema,
  aiMutableRecordSchema,
  aiProviderSchema,
  aiReasoningEffortSchema,
} from "./ai-common.js";

export const aiModelRouteSchema = aiMutableRecordSchema.extend({
  agentName: aiAgentNameSchema,
  cachedInputCostPerMillion: aiMoneySchema,
  enabled: z.boolean(),
  inputCostPerMillion: aiMoneySchema,
  isDefault: z.boolean(),
  maxOutputTokens: z.number().int().min(1).max(128_000),
  model: z.string().trim().min(1).max(160),
  outputCostPerMillion: aiMoneySchema,
  provider: aiProviderSchema,
  reasoningEffort: aiReasoningEffortSchema,
  routeKey: aiKeySchema,
});

export type AiModelRoute = z.output<typeof aiModelRouteSchema>;
