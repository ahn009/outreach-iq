import { z } from "zod";

import {
  httpUrlSchema,
  mutableResearchRecordSchema,
  researchDiscoveryMethodSchema,
  researchSourceTypeSchema,
} from "./research-common.js";

export const researchSourceSchema = mutableResearchRecordSchema.extend({
  canonicalUrl: httpUrlSchema,
  companyId: z.uuid(),
  discoveryMethod: researchDiscoveryMethodSchema,
  firstDiscoveredAt: z.coerce.date(),
  lastFetchedAt: z.coerce.date().nullable(),
  normalizedCanonicalUrl: httpUrlSchema,
  normalizedHost: z.string().trim().min(1).max(255),
  originalUrl: httpUrlSchema,
  sourceType: researchSourceTypeSchema,
});

export type ResearchSource = z.output<typeof researchSourceSchema>;
