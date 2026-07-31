import { pageMetaSchema, type PageMeta } from "@outreach-iq/shared-types";
import { z } from "zod";

const statusSchema = z.enum([
  "draft",
  "in_review",
  "approved",
  "rejected",
  "archived",
]);

const draftSchema = z.object({
  companyId: z.uuid(),
  contactId: z.uuid(),
  createdAt: z.string(),
  createdByUserId: z.uuid().nullable(),
  currentVersionNumber: z.number().int(),
  id: z.uuid(),
  organizationId: z.uuid(),
  status: statusSchema,
  strategyArtifactId: z.uuid(),
  updatedAt: z.string(),
  version: z.number().int(),
  workspaceId: z.uuid(),
});

const artifactSchema = z.object({
  agentName: z.string(),
  agentVersion: z.string(),
  artifactType: z.string(),
  cachedInputTokens: z.number(),
  companyId: z.uuid(),
  completionTokens: z.number(),
  contactId: z.uuid().nullable(),
  createdAt: z.string(),
  estimatedCost: z.number(),
  executionId: z.uuid(),
  fallback: z.boolean(),
  id: z.uuid(),
  input: z.unknown(),
  latencyMs: z.number().nullable(),
  model: z.string(),
  organizationId: z.uuid(),
  output: z.unknown(),
  promptTokens: z.number(),
  promptVersionId: z.uuid(),
  provider: z.string(),
  reasoningTokens: z.number(),
  totalTokens: z.number(),
  workspaceId: z.uuid(),
});

const versionSchema = z.object({
  cachedInputTokens: z.number(),
  completionTokens: z.number(),
  createdAt: z.string(),
  draftId: z.uuid(),
  estimatedCost: z.number(),
  id: z.uuid(),
  organizationId: z.uuid(),
  promptTokens: z.number(),
  reasoningTokens: z.number(),
  selectedCtaRank: z.number(),
  selectedOpeningRank: z.number(),
  selectedSubjectRank: z.number(),
  totalLatencyMs: z.number(),
  totalTokens: z.number(),
  versionNumber: z.number(),
  workspaceId: z.uuid(),
});

const versionDetailSchema = versionSchema.extend({
  artifacts: z.array(
    z.object({
      artifact: artifactSchema.nullable(),
      artifactId: z.uuid(),
      createdAt: z.string(),
      draftVersionId: z.uuid(),
      id: z.uuid(),
      organizationId: z.uuid(),
      role: z.string(),
      workspaceId: z.uuid(),
    }),
  ),
  evidenceIds: z.array(z.uuid()),
  prompts: z.array(
    z.object({
      agentName: z.string(),
      createdAt: z.string(),
      draftVersionId: z.uuid(),
      id: z.uuid(),
      organizationId: z.uuid(),
      promptVersionId: z.uuid(),
      workspaceId: z.uuid(),
    }),
  ),
});

const lifecycleSchema = z.object({
  action: z.string(),
  actorUserId: z.uuid().nullable(),
  createdAt: z.string(),
  draftId: z.uuid(),
  draftVersionId: z.uuid(),
  fromStatus: statusSchema.nullable(),
  id: z.uuid(),
  notes: z.string().nullable(),
  organizationId: z.uuid(),
  toStatus: statusSchema,
  workspaceId: z.uuid(),
});

const draftDetailSchema = draftSchema.extend({
  currentVersion: versionDetailSchema.nullable(),
  lifecycle: z.array(lifecycleSchema),
  versions: z.array(versionSchema),
});

const errorEnvelopeSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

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
      error.success ? error.data.error.message : "The draft request failed.",
    );
  }
  return schema.parse(payload);
};

const itemEnvelope = <Schema extends z.ZodType>(schema: Schema) =>
  z.object({ data: schema });

export type EmailDraftView = z.output<typeof draftSchema>;
export type EmailDraftDetailView = z.output<typeof draftDetailSchema>;
export type EmailDraftVersionView = z.output<typeof versionDetailSchema>;
export type EmailDraftStatus = z.output<typeof statusSchema>;

export interface EmailDraftPage {
  readonly items: readonly EmailDraftView[];
  readonly meta: PageMeta;
}

export const emailDraftsApi = {
  generate: async (strategyArtifactId: string): Promise<EmailDraftView> =>
    (
      await request("/email-drafts/generate", itemEnvelope(draftSchema), {
        body: JSON.stringify({ strategyArtifactId }),
        method: "POST",
      })
    ).data,
  get: async (id: string): Promise<EmailDraftDetailView> =>
    (
      await request(
        `/email-drafts/${encodeURIComponent(id)}`,
        itemEnvelope(draftDetailSchema),
      )
    ).data,
  getVersion: async (
    id: string,
    versionNumber: number,
  ): Promise<EmailDraftVersionView> =>
    (
      await request(
        `/email-drafts/${encodeURIComponent(id)}/versions/${versionNumber}`,
        itemEnvelope(versionDetailSchema),
      )
    ).data,
  list: async (page = 1): Promise<EmailDraftPage> => {
    const result = await request(
      `/email-drafts?page=${page}`,
      z.object({ data: z.array(draftSchema), meta: pageMetaSchema }),
    );
    return { items: result.data, meta: result.meta };
  },
  regenerate: async (
    id: string,
    expectedVersion: number,
  ): Promise<EmailDraftView> =>
    (
      await request(
        `/email-drafts/${encodeURIComponent(id)}/regenerate`,
        itemEnvelope(draftSchema),
        {
          body: JSON.stringify({ expectedVersion }),
          method: "POST",
        },
      )
    ).data,
  transition: async (
    id: string,
    action: "approve" | "archive" | "reject" | "review",
    expectedVersion: number,
    notes: string | null,
  ): Promise<EmailDraftView> =>
    (
      await request(
        `/email-drafts/${encodeURIComponent(id)}/${action}`,
        itemEnvelope(draftSchema),
        {
          body: JSON.stringify({ expectedVersion, notes }),
          method: "POST",
        },
      )
    ).data,
};
