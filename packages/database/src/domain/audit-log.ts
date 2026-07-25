import { z } from "zod";

import {
  entityIdSchema,
  immutableEntityFields,
  jsonObjectSchema,
  keySchema,
} from "./common.js";

export const auditOutcomeSchema = z.enum(["success", "failure"]);

const auditLogRecordSchema = z.object({
  ...immutableEntityFields,
  action: keySchema.max(100),
  actorUserId: entityIdSchema.nullable(),
  correlationId: z.string().trim().min(1).max(128).nullable(),
  entityId: z.string().trim().min(1).max(255).nullable(),
  entityType: keySchema.max(100),
  ipAddress: z.string().trim().min(1).max(64).nullable(),
  metadata: jsonObjectSchema,
  organizationId: entityIdSchema.nullable(),
  outcome: auditOutcomeSchema,
  requestId: z.string().trim().min(1).max(128).nullable(),
  userAgent: z.string().max(4_096).nullable(),
  workspaceId: entityIdSchema.nullable(),
});

const hasValidAuditScope = (auditLog: {
  readonly organizationId: string | null;
  readonly workspaceId: string | null;
}): boolean =>
  auditLog.workspaceId === null || auditLog.organizationId !== null;

const auditScopeError = {
  message: "A workspace-scoped audit log requires an organization.",
  path: ["workspaceId"],
};

export const auditLogSchema = auditLogRecordSchema.refine(
  hasValidAuditScope,
  auditScopeError,
);

export const createAuditLogSchema = auditLogRecordSchema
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
    organizationId: entityIdSchema.nullable().default(null),
    outcome: auditOutcomeSchema.default("success"),
    requestId: z.string().trim().min(1).max(128).nullable().default(null),
    userAgent: z.string().max(4_096).nullable().default(null),
    workspaceId: entityIdSchema.nullable().default(null),
  })
  .refine(hasValidAuditScope, auditScopeError);

export type AuditLog = z.output<typeof auditLogSchema>;
export type CreateAuditLogInput = z.input<typeof createAuditLogSchema>;
