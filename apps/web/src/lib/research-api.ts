import { pageMetaSchema, type PageMeta } from "@outreach-iq/shared-types";
import { z } from "zod";

const jobStatusSchema = z.enum([
  "pending",
  "running",
  "completed",
  "completed_with_errors",
  "failed",
]);
const jobSchema = z.object({
  companyId: z.uuid(),
  createdAt: z.string(),
  errorsCount: z.number(),
  factsCreated: z.number(),
  finishedAt: z.string().nullable(),
  id: z.uuid(),
  maxSources: z.number(),
  rootUrl: z.url(),
  snapshotsCreated: z.number(),
  sourcesDiscovered: z.number(),
  sourcesProcessed: z.number(),
  startedAt: z.string().nullable(),
  status: jobStatusSchema,
  updatedAt: z.string(),
  version: z.number(),
});
const snapshotSchema = z.object({
  canonicalUrl: z.url(),
  characterEncoding: z.string().nullable(),
  contentHash: z.string(),
  contentType: z.string(),
  createdAt: z.string(),
  duplicateOfSnapshotId: z.uuid().nullable(),
  extractedMarkdown: z.string(),
  extractionVersion: z.string(),
  fetchDurationMs: z.number(),
  fetchedAt: z.string(),
  fetchMethod: z.enum(["http", "playwright"]),
  httpStatus: z.number(),
  id: z.uuid(),
  language: z.string().nullable(),
  originalUrl: z.url(),
  qualityScore: z.number(),
  rawByteLength: z.number(),
  redirectChain: z.array(z.unknown()),
  researchJobId: z.uuid(),
  sourceId: z.uuid(),
});
const evidenceSchema = z.object({
  confidence: z.number(),
  createdAt: z.string(),
  evidenceType: z.string(),
  excerpt: z.string(),
  extractionMethod: z.string(),
  factId: z.uuid(),
  fingerprint: z.string(),
  id: z.uuid(),
  locator: z.record(z.string(), z.unknown()),
  observedAt: z.string(),
  snapshotId: z.uuid(),
  sourceId: z.uuid(),
  sourceUrl: z.url(),
});
const attemptSchema = z.object({
  createdAt: z.string(),
  durationMs: z.number().nullable(),
  fetchMethod: z.enum(["http", "playwright"]),
  finishedAt: z.string().nullable(),
  httpStatus: z.number().nullable(),
  id: z.uuid(),
  requestedUrl: z.url(),
  retryable: z.boolean(),
  sourceId: z.uuid().nullable(),
  startedAt: z.string(),
  status: z.enum(["running", "succeeded", "failed", "skipped"]),
});
const researchErrorSchema = z.object({
  code: z.string(),
  createdAt: z.string(),
  id: z.uuid(),
  message: z.string(),
  occurredAt: z.string(),
  requestedUrl: z.url().nullable(),
  retryable: z.boolean(),
  sourceId: z.uuid().nullable(),
  stage: z.string(),
});
const sourceSchema = z.object({
  canonicalUrl: z.url(),
  companyId: z.uuid(),
  createdAt: z.string(),
  discoveryMethod: z.string(),
  firstDiscoveredAt: z.string(),
  id: z.uuid(),
  lastFetchedAt: z.string().nullable(),
  normalizedHost: z.string(),
  originalUrl: z.url(),
  sourceType: z.string(),
  updatedAt: z.string(),
});
const factSchema = z.object({
  confidence: z.number(),
  createdAt: z.string(),
  displayValue: z.string(),
  extractionMethod: z.string(),
  factType: z.string(),
  fingerprint: z.string(),
  id: z.uuid(),
  observedAt: z.string(),
  snapshotId: z.uuid(),
  sourceId: z.uuid(),
  value: z.unknown(),
});
const profileSchema = z.object({
  companyId: z.uuid(),
  factCount: z.number(),
  id: z.uuid(),
  lastResearchedAt: z.string().nullable(),
  lastResearchJobId: z.uuid().nullable(),
  sourceCount: z.number(),
  status: z.string(),
  updatedAt: z.string(),
});
const errorEnvelopeSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export type ResearchJobView = z.output<typeof jobSchema>;
export type ResearchSnapshotView = z.output<typeof snapshotSchema>;
export type ResearchEvidenceView = z.output<typeof evidenceSchema>;
export type ResearchSourceView = z.output<typeof sourceSchema>;
export type ResearchJobDetailView = z.output<typeof jobDetailSchema>;

export interface ResearchJobPage {
  readonly items: readonly ResearchJobView[];
  readonly meta: PageMeta;
}

const jobDetailSchema = z.object({
  attempts: z.array(attemptSchema),
  errors: z.array(researchErrorSchema),
  evidence: z.array(evidenceSchema),
  job: jobSchema,
  snapshots: z.array(snapshotSchema),
});
const profileDetailSchema = z.object({
  facts: z.array(factSchema),
  profile: profileSchema,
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
      error.success ? error.data.error.message : "The research request failed.",
    );
  }
  return schema.parse(payload);
};

const itemEnvelope = <Schema extends z.ZodType>(schema: Schema) =>
  z.object({ data: schema });

export const researchApi = {
  createJob: async (
    companyId: string,
    maxSources: number,
  ): Promise<ResearchJobView> =>
    (
      await request("/research/jobs", itemEnvelope(jobSchema), {
        body: JSON.stringify({ companyId, maxSources }),
        method: "POST",
      })
    ).data,
  getEvidence: async (id: string): Promise<ResearchEvidenceView> =>
    (await request(`/research/evidence/${id}`, itemEnvelope(evidenceSchema)))
      .data,
  getJob: async (id: string): Promise<ResearchJobDetailView> =>
    (await request(`/research/jobs/${id}`, itemEnvelope(jobDetailSchema))).data,
  getProfile: async (companyId: string) =>
    (
      await request(
        `/research/profiles/${companyId}`,
        itemEnvelope(profileDetailSchema),
      )
    ).data,
  getSnapshot: async (id: string): Promise<ResearchSnapshotView> =>
    (await request(`/research/snapshots/${id}`, itemEnvelope(snapshotSchema)))
      .data,
  getSource: async (id: string): Promise<ResearchSourceView> =>
    (await request(`/research/sources/${id}`, itemEnvelope(sourceSchema))).data,
  listJobs: async (page = 1): Promise<ResearchJobPage> => {
    const result = await request(
      `/research/jobs?page=${page}`,
      z.object({ data: z.array(jobSchema), meta: pageMetaSchema }),
    );
    return { items: result.data, meta: result.meta };
  },
};
