import { z } from "zod";

import {
  confidenceSchema,
  httpUrlSchema,
  immutableResearchRecordSchema,
  researchEvidenceTypeSchema,
  researchExtractionMethodSchema,
  researchFactTypeSchema,
  sha256Schema,
} from "./research-common.js";

export const researchFactSchema = immutableResearchRecordSchema.extend({
  companyId: z.uuid(),
  confidence: confidenceSchema,
  displayValue: z.string().trim().min(1),
  extractionMethod: researchExtractionMethodSchema,
  factType: researchFactTypeSchema,
  fingerprint: sha256Schema,
  observedAt: z.coerce.date(),
  profileId: z.uuid(),
  researchJobId: z.uuid(),
  snapshotId: z.uuid(),
  sourceId: z.uuid(),
  value: z.unknown(),
});

export const researchEvidenceSchema = immutableResearchRecordSchema.extend({
  confidence: confidenceSchema,
  evidenceType: researchEvidenceTypeSchema,
  excerpt: z.string().trim().min(1).max(4_000),
  extractionMethod: researchExtractionMethodSchema,
  factId: z.uuid(),
  fingerprint: sha256Schema,
  locator: z.record(z.string(), z.unknown()),
  observedAt: z.coerce.date(),
  snapshotId: z.uuid(),
  sourceId: z.uuid(),
  sourceUrl: httpUrlSchema,
});

export type ResearchFact = z.output<typeof researchFactSchema>;
export type ResearchEvidence = z.output<typeof researchEvidenceSchema>;
