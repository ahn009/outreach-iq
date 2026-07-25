/* eslint-disable @typescript-eslint/unbound-method */

import type {
  AuthenticationRateLimitRepository,
  IdentityRepository,
  TenantContext,
} from "@outreach-iq/database";
import express from "express";
import pino from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import type { ServerEnvironment } from "../src/config/environment.js";
import { AuthenticationGatewayError } from "../src/modules/authentication/authentication.gateway.js";
import type { AuthenticationGateway } from "../src/modules/authentication/authentication.gateway.js";
import {
  createAuthenticationMiddleware,
  createAuthenticationRateLimitMiddleware,
  createTrustedRequestMiddleware,
  requirePermission,
} from "../src/modules/authentication/authentication.middleware.js";
import { errorHandler } from "../src/shared/http/error-handler.js";

const identifier = "00000000-0000-4000-8000-000000000001";
const secondIdentifier = "00000000-0000-4000-8000-000000000002";
const now = new Date("2026-07-26T00:00:00.000Z");

const tenant: TenantContext = {
  membership: {
    createdAt: now,
    deletedAt: null,
    id: identifier,
    joinedAt: now,
    organizationId: identifier,
    roleKey: "member",
    status: "active",
    updatedAt: now,
    userId: secondIdentifier,
    version: 1,
  },
  organization: {
    createdAt: now,
    deletedAt: null,
    id: identifier,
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
    id: identifier,
    isSystem: true,
    key: "member",
    name: "Member",
    organizationId: identifier,
    permissions: ["organization.read"],
    updatedAt: now,
    version: 1,
  },
  user: {
    createdAt: now,
    deletedAt: null,
    email: "user@example.com",
    emailVerified: true,
    id: secondIdentifier,
    image: null,
    name: "User",
    updatedAt: now,
    version: 1,
  },
  workspace: {
    createdAt: now,
    deletedAt: null,
    id: identifier,
    isDefault: true,
    metadata: {},
    name: "Workspace",
    organizationId: identifier,
    slug: "workspace",
    updatedAt: now,
    version: 1,
  },
};

const environment = {
  AUTH_RATE_LIMIT_MAX: 2,
  AUTH_RATE_LIMIT_WINDOW_SECONDS: 60,
  CORS_ORIGINS: ["http://localhost:3000"],
} as ServerEnvironment;

const createGateway = (
  session: Awaited<ReturnType<AuthenticationGateway["getSession"]>>,
): AuthenticationGateway => ({
  changePassword: vi.fn(),
  getSession: vi.fn().mockResolvedValue(session),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
  revokeAllSessions: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
  verifyEmail: vi.fn(),
});

const buildTestApplication = (...handlers: express.RequestHandler[]) => {
  const application = express();
  application.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  application.use(express.json());
  application.post("/test", ...handlers, (_request, response) => {
    response.status(200).json({ data: "ok" });
  });
  application.use(errorHandler);
  return application;
};

describe("authentication middleware", () => {
  it("resolves the tenant context and enforces permissions", async () => {
    const gateway = createGateway({
      session: {
        activeOrganizationId: identifier,
        activeWorkspaceId: identifier,
        expiresAt: new Date("2026-08-26T00:00:00.000Z"),
        id: identifier,
        token: "a".repeat(64),
        userId: secondIdentifier,
      },
      user: {
        email: tenant.user.email,
        emailVerified: true,
        id: tenant.user.id,
        image: null,
        name: tenant.user.name,
      },
    });
    const identity = {
      resolveTenantContext: vi.fn().mockResolvedValue(tenant),
    } as unknown as IdentityRepository;

    const allowed = await request(
      buildTestApplication(
        createAuthenticationMiddleware(gateway, identity),
        requirePermission("organization.read"),
      ),
    )
      .post("/test")
      .send({});
    expect(allowed.status).toBe(200);

    const denied = await request(
      buildTestApplication(
        createAuthenticationMiddleware(gateway, identity),
        requirePermission("organization.update"),
      ),
    )
      .post("/test")
      .send({});
    expect(denied.status).toBe(403);
    expect(denied.body).toMatchObject({
      error: { code: "AUTHORIZATION_DENIED" },
    });
  });

  it("rejects missing sessions and tenant context", async () => {
    const missingSession = await request(
      buildTestApplication(
        createAuthenticationMiddleware(
          createGateway(null),
          {} as IdentityRepository,
        ),
      ),
    )
      .post("/test")
      .send({});
    expect(missingSession.status).toBe(401);

    const gatewayError = createGateway(null);
    vi.mocked(gatewayError.getSession).mockRejectedValue(
      new AuthenticationGatewayError(500),
    );
    const failed = await request(
      buildTestApplication(
        createAuthenticationMiddleware(gatewayError, {} as IdentityRepository),
      ),
    )
      .post("/test")
      .send({});
    expect(failed.status).toBe(500);
  });

  it("rejects cross-site writes and exhausted rate limits", async () => {
    const untrusted = await request(
      buildTestApplication(createTrustedRequestMiddleware(environment)),
    )
      .post("/test")
      .set("origin", "https://attacker.example")
      .send({});
    expect(untrusted.status).toBe(403);

    const rateLimits = {
      consume: vi.fn().mockResolvedValue({
        allowed: false,
        remaining: 0,
        retryAfterSeconds: 30,
      }),
    } as unknown as AuthenticationRateLimitRepository;
    const limited = await request(
      buildTestApplication(
        createAuthenticationRateLimitMiddleware(rateLimits, environment),
      ),
    )
      .post("/test")
      .send({ email: "user@example.com" });
    expect(limited.status).toBe(429);
    expect(limited.headers["retry-after"]).toBe("30");
  });
});
