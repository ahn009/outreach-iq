import { z } from "zod";

import {
  mutableResearchRecordSchema,
  researchProfileStatusSchema,
} from "./research-common.js";

export const researchProfileSchema = mutableResearchRecordSchema.extend({
  companyId: z.uuid(),
  factCount: z.number().int().nonnegative(),
  lastResearchedAt: z.coerce.date().nullable(),
  lastResearchJobId: z.uuid().nullable(),
  sourceCount: z.number().int().nonnegative(),
  status: researchProfileStatusSchema,
});

export type ResearchProfile = z.output<typeof researchProfileSchema>;
