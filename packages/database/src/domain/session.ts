import { z } from "zod";

import { entityIdSchema } from "./common.js";

const sessionRecordSchema = z.object({
  activeOrganizationId: entityIdSchema.nullable(),
  activeWorkspaceId: entityIdSchema.nullable(),
  createdAt: z.date(),
  expiresAt: z.date(),
  id: entityIdSchema,
  ipAddress: z.string().trim().min(1).max(64).nullable(),
  revokedAt: z.date().nullable(),
  token: z.string().min(32).max(255),
  updatedAt: z.date(),
  userAgent: z.string().max(4_096).nullable(),
  userId: entityIdSchema,
});

const hasValidActiveContext = (session: {
  readonly activeOrganizationId: string | null;
  readonly activeWorkspaceId: string | null;
}): boolean =>
  session.activeWorkspaceId === null || session.activeOrganizationId !== null;

const activeContextError = {
  message: "An active workspace requires an active organization.",
  path: ["activeWorkspaceId"],
};

export const sessionSchema = sessionRecordSchema.refine(
  hasValidActiveContext,
  activeContextError,
);

export const createSessionSchema = sessionRecordSchema
  .pick({
    activeOrganizationId: true,
    activeWorkspaceId: true,
    expiresAt: true,
    ipAddress: true,
    token: true,
    userAgent: true,
    userId: true,
  })
  .extend({
    activeOrganizationId: entityIdSchema.nullable().default(null),
    activeWorkspaceId: entityIdSchema.nullable().default(null),
    ipAddress: z.string().trim().min(1).max(64).nullable().default(null),
    userAgent: z.string().max(4_096).nullable().default(null),
  })
  .refine(hasValidActiveContext, activeContextError);

export type Session = z.output<typeof sessionSchema>;
export type CreateSessionInput = z.input<typeof createSessionSchema>;
