import { z } from "zod";

import {
  aiImmutableRecordSchema,
  aiKeySchema,
  aiMutableRecordSchema,
  aiSha256Schema,
  aiVersionTagSchema,
} from "./ai-common.js";
import { jsonObjectSchema } from "./common.js";

export const aiPromptVariableSchema = z.object({
  description: z.string().trim().min(1).max(500),
  name: aiKeySchema,
  required: z.boolean(),
});

export const aiPromptSchema = aiMutableRecordSchema.extend({
  active: z.boolean(),
  description: z.string().trim().min(1).max(4_000),
  key: aiKeySchema,
  name: z.string().trim().min(1).max(160),
});

export const aiPromptVersionSchema = aiImmutableRecordSchema.extend({
  content: z.string().min(1).max(100_000),
  contentHash: aiSha256Schema,
  createdByUserId: z.uuid().nullable(),
  metadata: jsonObjectSchema,
  outputSchema: jsonObjectSchema,
  promptId: z.uuid(),
  variables: z.array(aiPromptVariableSchema),
  versionTag: aiVersionTagSchema,
});

export type AiPrompt = z.output<typeof aiPromptSchema>;
export type AiPromptVariable = z.output<typeof aiPromptVariableSchema>;
export type AiPromptVersion = z.output<typeof aiPromptVersionSchema>;
