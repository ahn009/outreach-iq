import { z } from "zod";

import {
  confidenceSchema,
  httpUrlSchema,
  immutableResearchRecordSchema,
  researchFetchMethodSchema,
  sha256Schema,
} from "./research-common.js";

const jsonArraySchema = z.array(z.unknown());
const jsonRecordSchema = z.record(z.string(), z.unknown());

export const researchSnapshotSchema = immutableResearchRecordSchema.extend({
  attemptId: z.uuid(),
  canonicalUrl: httpUrlSchema,
  characterEncoding: z.string().trim().max(50).nullable(),
  contentHash: sha256Schema,
  contentType: z.string().trim().min(1).max(255),
  duplicateOfSnapshotId: z.uuid().nullable(),
  extractedMarkdown: z.string(),
  extractionVersion: z.string().trim().min(1).max(50),
  fetchDurationMs: z.number().int().nonnegative(),
  fetchedAt: z.coerce.date(),
  fetchMethod: researchFetchMethodSchema,
  httpStatus: z.number().int().min(200).max(299),
  language: z.string().trim().max(35).nullable(),
  originalUrl: httpUrlSchema,
  qualityScore: confidenceSchema,
  rawByteLength: z.number().int().nonnegative(),
  rawContentEncoding: z.literal("gzip"),
  rawStorageKey: z.string().trim().min(1).max(255),
  redirectChain: jsonArraySchema,
  researchJobId: z.uuid(),
  responseHeaders: jsonRecordSchema,
  sourceId: z.uuid(),
  storedByteLength: z.number().int().nonnegative(),
});

export const sourceMetadataSchema = immutableResearchRecordSchema.extend({
  author: z.string().nullable(),
  canonicalUrl: httpUrlSchema.nullable(),
  description: z.string().nullable(),
  headings: jsonArraySchema,
  images: jsonArraySchema,
  internalLinks: jsonArraySchema,
  jsonLd: jsonArraySchema,
  microdata: jsonArraySchema,
  modifiedAt: z.coerce.date().nullable(),
  navigation: jsonArraySchema,
  openGraph: jsonRecordSchema,
  publishedAt: z.coerce.date().nullable(),
  robots: z.array(z.string()),
  snapshotId: z.uuid(),
  socialLinks: jsonArraySchema,
  title: z.string().nullable(),
});

export type ResearchSnapshot = z.output<typeof researchSnapshotSchema>;
export type SourceMetadata = z.output<typeof sourceMetadataSchema>;
