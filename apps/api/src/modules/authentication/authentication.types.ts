import type { Permission, TenantContext } from "@outreach-iq/database";
import type {
  AuthenticatedSessionResponse,
  AuthenticatedUserResponse,
  AuthenticationContextResponse,
  TenantResponse,
} from "@outreach-iq/shared-types";

export interface AuthenticatedRequestContext {
  readonly correlationId: string;
  readonly membership: TenantContext["membership"];
  readonly organization: TenantContext["organization"];
  readonly requestId: string;
  readonly role: TenantContext["role"];
  readonly session: AuthenticatedSessionResponse;
  readonly user: TenantContext["user"];
  readonly workspace: TenantContext["workspace"];
}

export interface RequestMetadata {
  readonly correlationId: string;
  readonly ipAddress: string | null;
  readonly requestId: string;
  readonly userAgent: string | null;
}

export const toUserResponse = (
  context: TenantContext,
): AuthenticatedUserResponse => ({
  email: context.user.email,
  emailVerified: context.user.emailVerified,
  id: context.user.id,
  image: context.user.image,
  name: context.user.name,
});

export const toTenantResponse = (context: TenantContext): TenantResponse => ({
  membershipId: context.membership.id,
  organizationId: context.organization.id,
  organizationName: context.organization.name,
  organizationSlug: context.organization.slug,
  permissions: context.role.permissions,
  roleKey: context.role.key,
  roleName: context.role.name,
  workspaceId: context.workspace.id,
  workspaceName: context.workspace.name,
  workspaceSlug: context.workspace.slug,
});

export const toAuthenticationContextResponse = (
  context: AuthenticatedRequestContext,
): AuthenticationContextResponse => ({
  session: context.session,
  tenant: toTenantResponse({
    membership: context.membership,
    organization: context.organization,
    role: context.role,
    user: context.user,
    workspace: context.workspace,
  }),
  user: {
    email: context.user.email,
    emailVerified: context.user.emailVerified,
    id: context.user.id,
    image: context.user.image,
    name: context.user.name,
  },
});

export const hasPermission = (
  context: AuthenticatedRequestContext,
  permission: Permission,
): boolean => context.role.permissions.includes(permission);

export const toTenantContext = (
  context: AuthenticatedRequestContext,
): TenantContext => ({
  membership: context.membership,
  organization: context.organization,
  role: context.role,
  user: context.user,
  workspace: context.workspace,
});
