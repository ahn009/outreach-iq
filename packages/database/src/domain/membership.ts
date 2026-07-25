import { z } from "zod";

import { entityIdSchema, keySchema, mutableEntityFields } from "./common.js";

export const membershipStatusSchema = z.enum(["active", "suspended"]);

export const membershipSchema = z.object({
  ...mutableEntityFields,
  joinedAt: z.date(),
  organizationId: entityIdSchema,
  roleKey: keySchema.max(64),
  status: membershipStatusSchema,
  userId: entityIdSchema,
});

export const createMembershipSchema = membershipSchema
  .pick({
    joinedAt: true,
    organizationId: true,
    roleKey: true,
    status: true,
    userId: true,
  })
  .extend({
    joinedAt: z.date().optional(),
    status: membershipStatusSchema.default("active"),
  });

export type Membership = z.output<typeof membershipSchema>;
export type CreateMembershipInput = z.input<typeof createMembershipSchema>;
