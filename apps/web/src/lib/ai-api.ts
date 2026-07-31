import { pageMetaSchema, type PageMeta } from "@outreach-iq/shared-types";
import { z } from "zod";

const retryPolicySchema = z.object({
  baseDelayMs: z.number(),
  maxAttempts: z.number(),
  maxDelayMs: z.number(),
  validationRetries: z.number(),
});

const agentSchema = z.object({
  approvalStatus: z.string(),
  dependencies: z.array(z.string()),
  description: z.string(),
  estimatedCostUsd: z.number(),
  name: z.string(),
  producedOutputs: z.array(z.string()),
  requiredInputs: z.array(z.string()),
  retryPolicy: retryPolicySchema,
  supportedModels: z.array(z.string()),
  timeoutMs: z.number(),
  version: z.string(),
});

const providerStatusSchema = z.object({
  provider: z.string(),
  ready: z.boolean(),
});

const promptVersionSchema = z.object({
  contentHash: z.string(),
  createdAt: z.string(),
  id: z.uuid(),
  metadata: z.record(z.string(), z.unknown()),
  outputSchema: z.record(z.string(), z.unknown()),
  variables: z.array(
    z.object({
      description: z.string(),
      name: z.string(),
      required: z.boolean(),
    }),
  ),
  versionTag: z.string(),
});

const promptSchema = z.object({
  active: z.boolean(),
  description: z.string(),
  id: z.uuid(),
  key: z.string(),
  name: z.string(),
  versions: z.array(promptVersionSchema),
});

const modelRouteSchema = z.object({
  agentName: z.string(),
  cachedInputCostPerMillion: z.number(),
  enabled: z.boolean(),
  id: z.uuid(),
  inputCostPerMillion: z.number(),
  isDefault: z.boolean(),
  maxOutputTokens: z.number(),
  model: z.string(),
  outputCostPerMillion: z.number(),
  provider: z.string(),
  reasoningEffort: z.string(),
  routeKey: z.string(),
  updatedAt: z.string(),
  version: z.number(),
});

const executionSchema = z.object({
  agentName: z.string(),
  agentVersion: z.string(),
  approvalStatus: z.string(),
  cachedInputTokens: z.number(),
  completionTokens: z.number(),
  correlationId: z.uuid(),
  createdAt: z.string(),
  errorCode: z.string().nullable(),
  errorMessage: z.string().nullable(),
  estimatedCost: z.number(),
  finishedAt: z.string().nullable(),
  id: z.uuid(),
  latencyMs: z.number().nullable(),
  model: z.string().nullable(),
  output: z.unknown().nullable(),
  promptTokens: z.number(),
  provider: z.string().nullable(),
  reasoningTokens: z.number(),
  retryCount: z.number(),
  startedAt: z.string().nullable(),
  status: z.string(),
  totalTokens: z.number(),
  updatedAt: z.string(),
});

const eventSchema = z.object({
  attempt: z.number(),
  executionId: z.uuid(),
  id: z.uuid(),
  metadata: z.record(z.string(), z.unknown()),
  occurredAt: z.string(),
  sequence: z.number(),
  type: z.string(),
});

const memorySchema = z.object({
  expiresAt: z.string(),
  id: z.uuid(),
  key: z.string(),
  value: z.unknown(),
});

const errorEnvelopeSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

const costSummarySchema = z.object({
  completionTokens: z.number(),
  estimatedCost: z.number(),
  executionCount: z.number(),
  promptTokens: z.number(),
  totalTokens: z.number(),
});

export const aiArtifactTypeSchema = z.enum([
  "company_profile",
  "pain_point_analysis",
  "opportunity_detection",
  "offer_matching",
  "outreach_strategy",
  "contact_persona",
  "communication_style",
]);

const aiArtifactSchema = z.object({
  agentName: z.string(),
  agentVersion: z.string(),
  artifactType: aiArtifactTypeSchema,
  cachedInputTokens: z.number(),
  companyId: z.uuid(),
  completionTokens: z.number(),
  contactId: z.uuid().nullable(),
  createdAt: z.string(),
  dependencyArtifactIds: z.array(z.uuid()),
  estimatedCost: z.number(),
  evidenceIds: z.array(z.uuid()),
  executionId: z.uuid(),
  fallback: z.boolean(),
  id: z.uuid(),
  input: z.unknown(),
  latencyMs: z.number().nullable(),
  model: z.string(),
  output: z.unknown(),
  promptTokens: z.number(),
  promptVersionId: z.uuid(),
  provider: z.string(),
  reasoningTokens: z.number(),
  totalTokens: z.number(),
});

export type AiAgentView = z.output<typeof agentSchema>;
export type AiPromptView = z.output<typeof promptSchema>;
export type AiModelRouteView = z.output<typeof modelRouteSchema>;
export type AiExecutionView = z.output<typeof executionSchema>;
export type AiCostSummary = z.output<typeof costSummarySchema>;
export type AiArtifactType = z.output<typeof aiArtifactTypeSchema>;
export type AiArtifactView = z.output<typeof aiArtifactSchema>;

export interface AiExecutionPage {
  readonly items: readonly AiExecutionView[];
  readonly meta: PageMeta;
}

export interface AiArtifactPage {
  readonly items: readonly AiArtifactView[];
  readonly meta: PageMeta;
}

const baseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

const request = async <Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  init: RequestInit = {},
): Promise<z.output<Schema>> => {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init.body === undefined
        ? {}
        : { "content-type": "application/json" }),
      ...init.headers,
    },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const error = errorEnvelopeSchema.safeParse(payload);
    throw new Error(
      error.success ? error.data.error.message : "The AI request failed.",
    );
  }
  return schema.parse(payload);
};

const itemEnvelope = <Schema extends z.ZodType>(schema: Schema) =>
  z.object({ data: schema });

export const aiApi = {
  cancelExecution: async (id: string): Promise<AiExecutionView> =>
    (
      await request(
        `/ai/executions/${id}/cancel`,
        itemEnvelope(executionSchema),
        { method: "POST" },
      )
    ).data,
  costSummary: async (): Promise<AiCostSummary> =>
    (await request("/ai/costs", itemEnvelope(costSummarySchema))).data,
  getExecution: async (id: string) =>
    (
      await request(
        `/ai/executions/${id}`,
        itemEnvelope(
          z.object({
            children: z.array(executionSchema),
            events: z.array(eventSchema),
            evidenceIds: z.array(z.uuid()),
            execution: executionSchema,
            memory: z.array(memorySchema),
          }),
        ),
      )
    ).data,
  getArtifact: async (id: string): Promise<AiArtifactView> =>
    (await request(`/ai/artifacts/${id}`, itemEnvelope(aiArtifactSchema))).data,
  getLatestArtifact: async (
    companyId: string,
    path:
      | "company-profile"
      | "pain-points"
      | "opportunities"
      | "offers"
      | "strategy"
      | "persona"
      | "communication-style",
    contactId?: string,
  ): Promise<AiArtifactView> => {
    const query =
      contactId === undefined
        ? ""
        : `?contactId=${encodeURIComponent(contactId)}`;
    return (
      await request(
        `/ai/${path}/${encodeURIComponent(companyId)}${query}`,
        itemEnvelope(aiArtifactSchema),
      )
    ).data;
  },
  listAgents: async () =>
    (
      await request(
        "/ai/agents",
        itemEnvelope(
          z.object({
            agents: z.array(agentSchema),
            providers: z.array(providerStatusSchema),
          }),
        ),
      )
    ).data,
  listExecutions: async (page = 1): Promise<AiExecutionPage> => {
    const result = await request(
      `/ai/executions?page=${page}`,
      z.object({ data: z.array(executionSchema), meta: pageMetaSchema }),
    );
    return { items: result.data, meta: result.meta };
  },
  listArtifactHistory: async (
    companyId: string,
    page = 1,
  ): Promise<AiArtifactPage> => {
    const result = await request(
      `/ai/intelligence/${encodeURIComponent(companyId)}/history?page=${page}`,
      z.object({ data: z.array(aiArtifactSchema), meta: pageMetaSchema }),
    );
    return { items: result.data, meta: result.meta };
  },
  listModels: async (): Promise<readonly AiModelRouteView[]> =>
    (await request("/ai/models", itemEnvelope(z.array(modelRouteSchema)))).data,
  listPrompts: async (): Promise<readonly AiPromptView[]> =>
    (await request("/ai/prompts", itemEnvelope(z.array(promptSchema)))).data,
  test: async (input: {
    readonly agentName: string;
    readonly input: unknown;
    readonly mode: "execute" | "preview";
    readonly routeKey?: string;
  }) =>
    (
      await request(
        "/ai/test",
        itemEnvelope(z.record(z.string(), z.unknown())),
        {
          body: JSON.stringify(input),
          method: "POST",
        },
      )
    ).data,
};
