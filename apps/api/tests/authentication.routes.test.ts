import type {
  AuthenticationRateLimitRepository,
  IdentityRepository,
  TenantContext,
} from "@outreach-iq/database";
import express from "express";
import pino from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerEnvironment } from "../src/config/environment.js";
import { AuthenticationController } from "../src/modules/authentication/authentication.controller.js";
import type { AuthenticationGateway } from "../src/modules/authentication/authentication.gateway.js";
import { createAuthenticationRouter } from "../src/modules/authentication/authentication.routes.js";
import type { AuthenticationService } from "../src/modules/authentication/authentication.service.js";
import { errorHandler } from "../src/shared/http/error-handler.js";

const organizationId = "20000000-0000-4000-8000-000000000001";
const workspaceId = "20000000-0000-4000-8000-000000000002";
const userId = "20000000-0000-4000-8000-000000000003";
const otherId = "20000000-0000-4000-8000-000000000004";
const now = new Date("2026-07-26T00:00:00.000Z");

const tenant: TenantContext = {
  membership: {
    createdAt: now,
    deletedAt: null,
    id: otherId,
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
    name: "Organization",
    plan: "starter",
    slug: "organization",
    updatedAt: now,
    version: 1,
  },
  role: {
    createdAt: now,
    deletedAt: null,
    description: null,
    id: otherId,
    isSystem: true,
    key: "owner",
    name: "Owner",
    organizationId,
    permissions: ["organization.read"],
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
    name: "Workspace",
    organizationId,
    slug: "workspace",
    updatedAt: now,
    version: 1,
  },
};

const responseContext = {
  session: {
    expiresAt: "2026-08-26T00:00:00.000Z",
    id: otherId,
  },
  tenant: {
    membershipId: otherId,
    organizationId,
    organizationName: "Organization",
    organizationSlug: "organization",
    permissions: ["organization.read"],
    roleKey: "owner",
    roleName: "Owner",
    workspaceId,
    workspaceName: "Workspace",
    workspaceSlug: "workspace",
  },
  user: {
    email: "user@example.com",
    emailVerified: true,
    id: userId,
    image: null,
    name: "User",
  },
};

const environment = {
  AUTH_RATE_LIMIT_MAX: 10,
  AUTH_RATE_LIMIT_WINDOW_SECONDS: 60,
  CORS_ORIGINS: ["http://localhost:3000"],
} as ServerEnvironment;

const createServiceMock = () => ({
  changePassword: vi.fn().mockResolvedValue({
    data: { message: "changed" },
    headers: new Headers(),
  }),
  forgotPassword: vi.fn().mockResolvedValue({ message: "requested" }),
  getContext: vi.fn().mockReturnValue(responseContext),
  login: vi.fn().mockResolvedValue({
    data: responseContext,
    headers: new Headers({ "set-cookie": "auth=value; HttpOnly" }),
  }),
  logout: vi.fn().mockResolvedValue({
    data: { message: "logged out" },
    headers: new Headers(),
  }),
  logoutAll: vi.fn().mockResolvedValue({
    data: { message: "logged out everywhere" },
    headers: new Headers(),
  }),
  register: vi.fn().mockResolvedValue({
    data: { status: "verification_required" },
    headers: new Headers(),
  }),
  resetPassword: vi.fn().mockResolvedValue({ message: "reset" }),
  updateProfile: vi.fn().mockResolvedValue(responseContext.user),
  verifyEmail: vi.fn().mockResolvedValue({
    data: { message: "verified" },
    headers: new Headers(),
  }),
});

describe("authentication routes", () => {
  const service = createServiceMock();
  const gateway = {
    getSession: vi.fn().mockResolvedValue({
      session: {
        activeOrganizationId: organizationId,
        activeWorkspaceId: workspaceId,
        expiresAt: new Date(responseContext.session.expiresAt),
        id: otherId,
        token: "s".repeat(64),
        userId,
      },
      user: responseContext.user,
    }),
  } as unknown as AuthenticationGateway;
  const identity = {
    resolveTenantContext: vi.fn().mockResolvedValue(tenant),
  } as unknown as IdentityRepository;
  const rateLimits = {
    consume: vi.fn().mockResolvedValue({
      allowed: true,
      remaining: 9,
      retryAfterSeconds: 0,
    }),
  } as unknown as AuthenticationRateLimitRepository;
  const application = express();

  application.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  application.use(express.json());
  application.use(
    "/auth",
    createAuthenticationRouter({
      controller: new AuthenticationController(
        service as unknown as AuthenticationService,
      ),
      environment,
      gateway,
      identityRepository: identity,
      rateLimitRepository: rateLimits,
    }),
  );
  application.use(errorHandler);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("serves public registration, login, reset, and verification flows", async () => {
    const origin = "http://localhost:3000";
    const password = "correct-horse-battery-staple";
    const responses = await Promise.all([
      request(application).post("/auth/register").set("origin", origin).send({
        email: "user@example.com",
        name: "User",
        organizationName: "Organization",
        password,
      }),
      request(application).post("/auth/login").set("origin", origin).send({
        email: "user@example.com",
        password,
      }),
      request(application)
        .post("/auth/forgot-password")
        .set("origin", origin)
        .send({ email: "user@example.com" }),
      request(application)
        .post("/auth/reset-password")
        .set("origin", origin)
        .send({ newPassword: password, token: "reset-token" }),
      request(application)
        .post("/auth/verify-email")
        .set("origin", origin)
        .send({ token: "verify-token" }),
    ]);

    expect(responses.map(({ status }) => status)).toEqual([
      201, 200, 202, 200, 200,
    ]);
    expect(responses[1]?.headers["set-cookie"]).toEqual([
      "auth=value; HttpOnly",
    ]);
    expect(service.register).toHaveBeenCalledOnce();
    expect(service.login).toHaveBeenCalledOnce();
  });

  it("serves protected session, profile, logout, and password flows", async () => {
    const origin = "http://localhost:3000";
    const password = "correct-horse-battery-staple";
    const responses = await Promise.all([
      request(application).get("/auth/me"),
      request(application).get("/auth/session"),
      request(application)
        .patch("/auth/profile")
        .set("origin", origin)
        .send({ name: "Updated User" }),
      request(application).post("/auth/logout").set("origin", origin),
      request(application).post("/auth/logout-all").set("origin", origin),
      request(application)
        .post("/auth/change-password")
        .set("origin", origin)
        .send({
          currentPassword: password,
          newPassword: "different-horse-battery-staple",
        }),
    ]);

    expect(responses.map(({ status }) => status)).toEqual([
      200, 200, 200, 200, 200, 200,
    ]);
    expect(service.updateProfile).toHaveBeenCalledOnce();
    expect(service.logoutAll).toHaveBeenCalledOnce();
    expect(service.changePassword).toHaveBeenCalledOnce();
  });

  it("returns a sanitized validation envelope", async () => {
    const response = await request(application)
      .post("/auth/login")
      .set("origin", "http://localhost:3000")
      .send({ email: "not-an-email", password: "short" });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: { code: "VALIDATION_FAILED" },
    });
  });
});
