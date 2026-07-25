import { z } from "zod";

import {
  entityIdSchema,
  immutableEntityFields,
  jsonObjectSchema,
  keySchema,
} from "./common.js";

export const auditOutcomeSchema = z.enum(["success", "failure"]);

export const auditLogSchema = z.object({
  ...immutableEntityFields,
  action: keySchema.max(100),
  actorUserId: entityIdSchema.nullable(),
  correlationId: z.string().trim().min(1).max(128).nullable(),
  entityId: z.string().trim().min(1).max(255).nullable(),
  entityType: keySchema.max(100),
  ipAddress: z.string().trim().min(1).max(64).nullable(),
  metadata: jsonObjectSchema,
  organizationId: entityIdSchema,
  outcome: auditOutcomeSchema,
  requestId: z.string().trim().min(1).max(128).nullable(),
  userAgent: z.string().max(4_096).nullable(),
  workspaceId: entityIdSchema.nullable(),
});

export const createAuditLogSchema = auditLogSchema
  .omit({
    createdAt: true,
    id: true,
  })
  .extend({
    actorUserId: entityIdSchema.nullable().default(null),
    correlationId: z.string().trim().min(1).max(128).nullable().default(null),
    entityId: z.string().trim().min(1).max(255).nullable().default(null),
    ipAddress: z.string().trim().min(1).max(64).nullable().default(null),
    metadata: jsonObjectSchema.default({}),
    outcome: auditOutcomeSchema.default("success"),
    requestId: z.string().trim().min(1).max(128).nullable().default(null),
    userAgent: z.string().max(4_096).nullable().default(null),
    workspaceId: entityIdSchema.nullable().default(null),
  });

export type AuditLog = z.output<typeof auditLogSchema>;
export type CreateAuditLogInput = z.input<typeof createAuditLogSchema>;
