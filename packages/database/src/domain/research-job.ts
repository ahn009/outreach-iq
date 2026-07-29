import { z } from "zod";

import {
  httpUrlSchema,
  mutableResearchRecordSchema,
  researchAttemptStatusSchema,
  researchErrorStageSchema,
  researchFetchMethodSchema,
  researchJobStatusSchema,
} from "./research-common.js";

export const researchJobSchema = mutableResearchRecordSchema.extend({
  companyId: z.uuid(),
  correlationId: z.uuid(),
  errorsCount: z.number().int().nonnegative(),
  factsCreated: z.number().int().nonnegative(),
  finishedAt: z.coerce.date().nullable(),
  maxSources: z.number().int().min(1).max(50),
  requestedByUserId: z.uuid().nullable(),
  rootUrl: httpUrlSchema,
  snapshotsCreated: z.number().int().nonnegative(),
  sourcesDiscovered: z.number().int().nonnegative(),
  sourcesProcessed: z.number().int().nonnegative(),
  startedAt: z.coerce.date().nullable(),
  status: researchJobStatusSchema,
});

export const researchAttemptSchema = z.object({
  attemptNumber: z.number().int().positive(),
  createdAt: z.coerce.date(),
  durationMs: z.number().int().nonnegative().nullable(),
  fetchMethod: researchFetchMethodSchema,
  finishedAt: z.coerce.date().nullable(),
  httpStatus: z.number().int().min(100).max(599).nullable(),
  id: z.uuid(),
  organizationId: z.uuid(),
  requestedUrl: httpUrlSchema,
  researchJobId: z.uuid(),
  retryable: z.boolean(),
  sourceId: z.uuid().nullable(),
  startedAt: z.coerce.date(),
  status: researchAttemptStatusSchema,
  updatedAt: z.coerce.date(),
  version: z.number().int().positive(),
  workspaceId: z.uuid(),
});

export const researchErrorSchema = z.object({
  attemptId: z.uuid().nullable(),
  code: z.string().trim().min(1).max(100),
  createdAt: z.coerce.date(),
  details: z.record(z.string(), z.unknown()),
  id: z.uuid(),
  message: z.string().trim().min(1),
  occurredAt: z.coerce.date(),
  organizationId: z.uuid(),
  requestedUrl: httpUrlSchema.nullable(),
  researchJobId: z.uuid(),
  retryable: z.boolean(),
  sourceId: z.uuid().nullable(),
  stage: researchErrorStageSchema,
  version: z.literal(1),
  workspaceId: z.uuid(),
});

export type ResearchJob = z.output<typeof researchJobSchema>;
export type ResearchAttempt = z.output<typeof researchAttemptSchema>;
export type ResearchError = z.output<typeof researchErrorSchema>;
