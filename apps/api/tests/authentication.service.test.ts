/* eslint-disable @typescript-eslint/unbound-method */

import type {
  FoundationRepositories,
  FoundationUnitOfWork,
  IdentityRepository,
  Session,
  TenantContext,
} from "@outreach-iq/database";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  AuthenticationGatewayError,
  type AuthenticationGateway,
} from "../src/modules/authentication/authentication.gateway.js";
import { AuthenticationService } from "../src/modules/authentication/authentication.service.js";
import type { RequestMetadata } from "../src/modules/authentication/authentication.types.js";
import { SecurityAuditService } from "../src/modules/authentication/security-audit.service.js";

const organizationId = "10000000-0000-4000-8000-000000000001";
const workspaceId = "10000000-0000-4000-8000-000000000002";
const userId = "10000000-0000-4000-8000-000000000003";
const roleId = "10000000-0000-4000-8000-000000000004";
const membershipId = "10000000-0000-4000-8000-000000000005";
const sessionId = "10000000-0000-4000-8000-000000000006";
const now = new Date("2026-07-26T00:00:00.000Z");
const sessionToken = "s".repeat(64);

const tenant: TenantContext = {
  membership: {
    createdAt: now,
    deletedAt: null,
    id: membershipId,
    joinedAt: now,
    organizationId,
    roleKey: "owner",
    status: "active",
    updatedAt: now,
    userId,
    version: 1,
  },
  organization: {
    createdAt: now,
    deletedAt: null,
    id: organizationId,
    logo: null,
    metadata: {},
    name: "Example Organization",
    plan: "starter",
    slug: "example-organization",
    updatedAt: now,
    version: 1,
  },
  role: {
    createdAt: now,
    deletedAt: null,
    description: "Owner",
    id: roleId,
    isSystem: true,
    key: "owner",
    name: "Owner",
    organizationId,
    permissions: ["organization.read", "organization.transfer"],
    updatedAt: now,
    version: 1,
  },
  user: {
    createdAt: now,
    deletedAt: null,
    email: "user@example.com",
    emailVerified: true,
    id: userId,
    image: null,
    name: "User",
    updatedAt: now,
    version: 1,
  },
  workspace: {
    createdAt: now,
    deletedAt: null,
    id: workspaceId,
    isDefault: true,
    metadata: {},
    name: "Default Workspace",
    organizationId,
    slug: "default-workspace",
    updatedAt: now,
    version: 1,
  },
};

const session: Session = {
  activeOrganizationId: organizationId,
  activeWorkspaceId: workspaceId,
  createdAt: now,
  expiresAt: new Date("2026-08-26T00:00:00.000Z"),
  id: sessionId,
  ipAddress: "127.0.0.1",
  token: sessionToken,
  updatedAt: now,
  userAgent: "vitest",
  userId,
};

const requestMetadata: RequestMetadata = {
  correlationId: "correlation-id",
  ipAddress: "127.0.0.1",
  requestId: "request-id",
  userAgent: "vitest",
};

const authenticatedContext = {
  ...tenant,
  correlationId: requestMetadata.correlationId,
  requestId: requestMetadata.requestId,
  session: {
    expiresAt: session.expiresAt.toISOString(),
    id: session.id,
  },
};

const createGateway = (): AuthenticationGateway => ({
  changePassword: vi
    .fn()
    .mockResolvedValue({ headers: new Headers(), result: undefined }),
  getSession: vi.fn(),
  requestPasswordReset: vi.fn().mockResolvedValue(undefined),
  resetPassword: vi.fn().mockResolvedValue(undefined),
  revokeAllSessions: vi
    .fn()
    .mockResolvedValue({ headers: new Headers(), result: undefined }),
  signIn: vi.fn().mockResolvedValue({
    headers: new Headers({ "set-cookie": "session=value" }),
    result: {
      sessionToken,
      user: {
        email: tenant.user.email,
        emailVerified: true,
        id: tenant.user.id,
        image: null,
        name: tenant.user.name,
      },
    },
  }),
  signOut: vi
    .fn()
    .mockResolvedValue({ headers: new Headers(), result: undefined }),
  signUp: vi.fn().mockResolvedValue({
    email: tenant.user.email,
    emailVerified: false,
    id: tenant.user.id,
    image: null,
    name: tenant.user.name,
  }),
  verifyEmail: vi
    .fn()
    .mockResolvedValue({ headers: new Headers(), result: undefined }),
});

interface ServiceTestContext {
  readonly auditAppend: ReturnType<typeof vi.fn>;
  readonly gateway: AuthenticationGateway;
  readonly identity: IdentityRepository;
  readonly repositories: FoundationRepositories;
  readonly service: AuthenticationService;
  readonly unitOfWork: FoundationUnitOfWork;
}

const createService = (): ServiceTestContext => {
  const auditAppend = vi.fn().mockResolvedValue(undefined);
  const repositories = {
    auditLogs: {
      append: auditAppend,
      listByOrganization: vi.fn(),
    },
    memberships: {
      create: vi.fn().mockResolvedValue(tenant.membership),
      findByUser: vi.fn(),
      listByOrganization: vi.fn(),
      softDelete: vi.fn(),
    },
    organizations: {
      create: vi.fn().mockResolvedValue(tenant.organization),
      findById: vi.fn(),
      findBySlug: vi.fn(),
      softDelete: vi.fn(),
    },
    roles: {
      create: vi.fn().mockResolvedValue(tenant.role),
      findByKey: vi.fn(),
      listByOrganization: vi.fn(),
      softDelete: vi.fn(),
    },
    sessions: {
      create: vi.fn(),
      deleteExpired: vi.fn(),
      findActiveByToken: vi.fn().mockResolvedValue(session),
      revoke: vi.fn(),
    },
    settings: {
      create: vi.fn(),
      findByKey: vi.fn(),
      softDelete: vi.fn(),
      updateValue: vi.fn(),
    },
    users: {
      create: vi.fn(),
      findByEmail: vi.fn(),
      findById: vi.fn(),
      softDelete: vi.fn(),
    },
    workspaces: {
      create: vi.fn().mockResolvedValue(tenant.workspace),
      findById: vi.fn(),
      listByOrganization: vi.fn(),
      softDelete: vi.fn(),
    },
  } as unknown as FoundationRepositories;
  const identity = {
    deleteRegistrationIdentity: vi.fn().mockResolvedValue(true),
    findUserById: vi.fn().mockResolvedValue(tenant.user),
    resolveTenantContext: vi.fn().mockResolvedValue(tenant),
    updateProfile: vi.fn().mockResolvedValue({
      ...tenant.user,
      name: "Updated User",
    }),
  } as unknown as IdentityRepository;
  const unitOfWork = {
    execute: vi.fn((work: (value: FoundationRepositories) => unknown) =>
      Promise.resolve(work(repositories)),
    ),
    executeInTenant: vi.fn(),
  } as unknown as FoundationUnitOfWork;
  const gateway = createGateway();
  const service = new AuthenticationService({
    audit: new SecurityAuditService(repositories.auditLogs),
    gateway,
    identityRepository: identity,
    repositories,
    unitOfWork,
  });

  return {
    auditAppend,
    gateway,
    identity,
    repositories,
    service,
    unitOfWork,
  };
};

describe("AuthenticationService", () => {
  let context: ServiceTestContext;

  beforeEach(() => {
    context = createService();
  });

  it("provisions a tenant and all system roles during registration", async () => {
    const result = await context.service.register(
      {
        email: tenant.user.email,
        name: tenant.user.name,
        organizationName: tenant.organization.name,
        password: "correct-horse-battery-staple",
        workspaceName: tenant.workspace.name,
      },
      requestMetadata,
      new Headers(),
    );

    expect(result.data.status).toBe("verification_required");
    expect(context.unitOfWork.execute).toHaveBeenCalledOnce();
    expect(context.repositories.roles.create).toHaveBeenCalledTimes(4);
    expect(context.repositories.memberships.create).toHaveBeenCalledWith(
      expect.objectContaining({ roleKey: "owner", userId }),
    );
    expect(context.auditAppend).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "auth.registration",
        outcome: "success",
      }),
    );
  });

  it("compensates a partially created identity when provisioning fails", async () => {
    vi.mocked(context.unitOfWork.execute).mockRejectedValueOnce(
      new Error("provisioning failed"),
    );

    await expect(
      context.service.register(
        {
          email: tenant.user.email,
          name: tenant.user.name,
          organizationName: tenant.organization.name,
          password: "correct-horse-battery-staple",
          workspaceName: tenant.workspace.name,
        },
        requestMetadata,
        new Headers(),
      ),
    ).rejects.toThrow("provisioning failed");
    expect(context.identity.deleteRegistrationIdentity).toHaveBeenCalledWith(
      userId,
    );
  });

  it("creates a response context and audit event on successful login", async () => {
    const result = await context.service.login(
      {
        email: tenant.user.email,
        password: "correct-horse-battery-staple",
        rememberMe: true,
      },
      requestMetadata,
      new Headers(),
    );

    expect(result.data.tenant.roleKey).toBe("owner");
    expect(result.data.session.id).toBe(sessionId);
    expect(context.auditAppend).toHaveBeenCalledWith(
      expect.objectContaining({ action: "auth.login", outcome: "success" }),
    );
  });

  it("returns a generic error and records failed login attempts", async () => {
    vi.mocked(context.gateway.signIn).mockRejectedValueOnce(
      new AuthenticationGatewayError(401),
    );

    await expect(
      context.service.login(
        {
          email: tenant.user.email,
          password: "incorrect-password-value",
          rememberMe: false,
        },
        requestMetadata,
        new Headers(),
      ),
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_FAILED",
      statusCode: 401,
    });
    expect(context.auditAppend).toHaveBeenCalledWith(
      expect.objectContaining({ action: "auth.login", outcome: "failure" }),
    );
  });

  it("handles logout, global revocation, and password change", async () => {
    const logout = await context.service.logout(
      authenticatedContext,
      requestMetadata,
      new Headers(),
    );
    const logoutAll = await context.service.logoutAll(
      authenticatedContext,
      requestMetadata,
      new Headers(),
    );
    const changed = await context.service.changePassword(
      {
        currentPassword: "correct-horse-battery-staple",
        newPassword: "new-correct-horse-battery-staple",
        revokeOtherSessions: true,
      },
      authenticatedContext,
      requestMetadata,
      new Headers(),
    );

    expect(logout.data.message).toContain("current session");
    expect(logoutAll.data.message).toContain("All sessions");
    expect(changed.data.message).toContain("changed");
    expect(context.gateway.revokeAllSessions).toHaveBeenCalledOnce();
  });

  it("keeps password reset requests generic and audits completion", async () => {
    const requested = await context.service.forgotPassword(
      { email: tenant.user.email },
      requestMetadata,
      new Headers(),
    );
    const completed = await context.service.resetPassword(
      {
        newPassword: "new-correct-horse-battery-staple",
        token: "reset-token",
      },
      requestMetadata,
      new Headers(),
    );

    expect(requested.message).toContain("If the account exists");
    expect(completed.message).toContain("has been reset");
    expect(context.auditAppend).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "auth.password_reset_completed",
        outcome: "success",
      }),
    );
  });

  it("rejects invalid reset and current-password credentials", async () => {
    vi.mocked(context.gateway.resetPassword).mockRejectedValueOnce(
      new AuthenticationGatewayError(400),
    );
    await expect(
      context.service.resetPassword(
        {
          newPassword: "new-correct-horse-battery-staple",
          token: "invalid-token",
        },
        requestMetadata,
        new Headers(),
      ),
    ).rejects.toMatchObject({ code: "INVALID_PASSWORD_RESET" });

    vi.mocked(context.gateway.changePassword).mockRejectedValueOnce(
      new AuthenticationGatewayError(401),
    );
    await expect(
      context.service.changePassword(
        {
          currentPassword: "incorrect-password-value",
          newPassword: "new-correct-horse-battery-staple",
          revokeOtherSessions: true,
        },
        authenticatedContext,
        requestMetadata,
        new Headers(),
      ),
    ).rejects.toMatchObject({ code: "AUTHENTICATION_FAILED" });
  });

  it("verifies email, updates profiles, and exposes request context", async () => {
    const verification = await context.service.verifyEmail(
      { token: "verification-token" },
      requestMetadata,
      new Headers(),
    );
    const user = await context.service.updateProfile(
      { name: "Updated User" },
      authenticatedContext,
      requestMetadata,
    );

    expect(verification.data.message).toContain("verified");
    expect(user.name).toBe("Updated User");
    expect(
      context.service.getContext(authenticatedContext).tenant.roleKey,
    ).toBe("owner");
  });
});
