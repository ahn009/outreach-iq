import { z } from "zod";

export const authenticatedUserResponseSchema = z.object({
  email: z.email(),
  emailVerified: z.boolean(),
  id: z.uuid(),
  image: z.string().nullable(),
  name: z.string(),
});

export const authenticatedSessionResponseSchema = z.object({
  expiresAt: z.iso.datetime(),
  id: z.uuid(),
});

export const tenantResponseSchema = z.object({
  membershipId: z.uuid(),
  organizationId: z.uuid(),
  organizationName: z.string(),
  organizationSlug: z.string(),
  permissions: z.array(z.string()),
  roleKey: z.string(),
  roleName: z.string(),
  workspaceId: z.uuid(),
  workspaceName: z.string(),
  workspaceSlug: z.string(),
});

export const authenticationContextResponseSchema = z.object({
  session: authenticatedSessionResponseSchema,
  tenant: tenantResponseSchema,
  user: authenticatedUserResponseSchema,
});

export const authenticationMessageResponseSchema = z.object({
  message: z.string(),
});

export const registrationResponseSchema = z.object({
  status: z.literal("verification_required"),
});

export type AuthenticatedUserResponse = z.output<
  typeof authenticatedUserResponseSchema
>;
export type AuthenticatedSessionResponse = z.output<
  typeof authenticatedSessionResponseSchema
>;
export type TenantResponse = z.output<typeof tenantResponseSchema>;
export type AuthenticationContextResponse = z.output<
  typeof authenticationContextResponseSchema
>;
export type AuthenticationMessageResponse = z.output<
  typeof authenticationMessageResponseSchema
>;
export type RegistrationResponse = z.output<typeof registrationResponseSchema>;
