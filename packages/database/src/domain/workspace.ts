import { z } from "zod";

import {
  entityIdSchema,
  jsonObjectSchema,
  mutableEntityFields,
  slugSchema,
} from "./common.js";

export const workspaceSchema = z.object({
  ...mutableEntityFields,
  isDefault: z.boolean(),
  metadata: jsonObjectSchema,
  name: z.string().trim().min(1).max(255),
  organizationId: entityIdSchema,
  slug: slugSchema,
});

export const createWorkspaceSchema = workspaceSchema
  .pick({
    isDefault: true,
    metadata: true,
    name: true,
    organizationId: true,
    slug: true,
  })
  .extend({
    isDefault: z.boolean().default(false),
    metadata: jsonObjectSchema.default({}),
  });

export type Workspace = z.output<typeof workspaceSchema>;
export type CreateWorkspaceInput = z.input<typeof createWorkspaceSchema>;
