import { z } from "zod";

import { entityIdSchema, keySchema, mutableEntityFields } from "./common.js";

export const permissionSchema = keySchema.max(100);

export const roleSchema = z.object({
  ...mutableEntityFields,
  description: z.string().trim().max(2_000).nullable(),
  isSystem: z.boolean(),
  key: keySchema.max(64),
  name: z.string().trim().min(1).max(100),
  organizationId: entityIdSchema,
  permissions: z.array(permissionSchema),
});

export const createRoleSchema = roleSchema
  .pick({
    description: true,
    isSystem: true,
    key: true,
    name: true,
    organizationId: true,
    permissions: true,
  })
  .extend({
    description: z.string().trim().max(2_000).nullable().default(null),
    isSystem: z.boolean().default(false),
    permissions: z.array(permissionSchema).default([]),
  });

export type Role = z.output<typeof roleSchema>;
export type CreateRoleInput = z.input<typeof createRoleSchema>;
