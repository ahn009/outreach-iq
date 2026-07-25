import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  connectDatabase,
  createDatabaseClient,
  disconnectDatabase,
  readDatabaseEnvironment,
} from "@outreach-iq/database";
import pino from "pino";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { buildApplication } from "../../src/app.js";
import {
  environment as defaultEnvironment,
  type ServerEnvironment,
} from "../../src/config/environment.js";
import { createAuthenticationModule } from "../../src/modules/authentication/authentication.module.js";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (databaseUrl === undefined || databaseUrl.length === 0) {
  throw new Error("TEST_DATABASE_URL is required for API integration tests.");
}

const client = createDatabaseClient(
  readDatabaseEnvironment({
    ...process.env,
    DATABASE_POOL_MAX: "5",
    DATABASE_URL: databaseUrl,
  }),
);
let notificationDirectory = "";

const resetDatabase = async (): Promise<void> => {
  await client.$transaction([
    client.authenticationRateLimit.deleteMany(),
    client.verification.deleteMany(),
    client.auditLog.deleteMany(),
    client.session.deleteMany(),
    client.setting.deleteMany(),
    client.membership.deleteMany(),
    client.workspace.deleteMany(),
    client.role.deleteMany(),
    client.organization.deleteMany(),
    client.user.deleteMany(),
  ]);
};

const readLatestNotificationToken = async (
  kind: "email_verification" | "password_reset",
): Promise<string> => {
  const files = (await readdir(notificationDirectory)).sort().reverse();

  for (const file of files) {
    const payload: unknown = JSON.parse(
      await readFile(join(notificationDirectory, file), "utf8"),
    );
    if (
      typeof payload === "object" &&
      payload !== null &&
      "kind" in payload &&
      payload.kind === kind &&
      "url" in payload &&
      typeof payload.url === "string"
    ) {
      const token = new URL(payload.url).searchParams.get("token");
      if (token !== null) {
        return token;
      }
    }
  }

  throw new Error(`No ${kind} notification was found.`);
};

describe("authentication integration", () => {
  beforeAll(async () => {
    notificationDirectory = await mkdtemp(
      join(tmpdir(), "outreach-iq-auth-integration-"),
    );
    await connectDatabase(client);
  });

  beforeEach(resetDatabase);

  afterAll(async () => {
    await disconnectDatabase(client);
    await rm(notificationDirectory, { force: true, recursive: true });
  });

  it("executes the complete credential and session lifecycle", async () => {
    const environment: ServerEnvironment = {
      ...defaultEnvironment,
      ARGON2_MEMORY_COST_KIB: 19_456,
      ARGON2_TIME_COST: 2,
      AUTH_NOTIFICATION_DIRECTORY: notificationDirectory,
      AUTH_NOTIFICATION_MODE: "file",
      AUTH_RATE_LIMIT_MAX: 100,
      BETTER_AUTH_SECRET: "integration-secret-with-at-least-32-characters",
      NODE_ENV: "test",
    };
    const application = buildApplication({
      authenticationRouter: createAuthenticationModule(client, environment),
      logger: pino({ level: "silent" }),
    });
    const browser = request.agent(application);
    const email = "integration@example.com";
    const password = "correct-horse-battery-staple";
    const changedPassword = "changed-horse-battery-staple";
    const resetPassword = "reset-horse-battery-staple";
    const trustedOrigin = "http://localhost:3000";

    const registration = await browser
      .post("/api/v1/auth/register")
      .set("origin", trustedOrigin)
      .send({
        email,
        name: "Integration User",
        organizationName: "Integration Organization",
        password,
        workspaceName: "Integration Workspace",
      });
    expect(registration.status).toBe(201);

    const preVerificationLogin = await browser
      .post("/api/v1/auth/login")
      .set("origin", trustedOrigin)
      .send({ email, password });
    expect(preVerificationLogin.status).toBe(401);

    const verificationToken =
      await readLatestNotificationToken("email_verification");
    const verification = await browser
      .post("/api/v1/auth/verify-email")
      .set("origin", trustedOrigin)
      .send({ token: verificationToken });
    expect(verification.status).toBe(200);

    const login = await browser
      .post("/api/v1/auth/login")
      .set("origin", trustedOrigin)
      .send({ email, password, rememberMe: true });
    expect(login.status).toBe(200);
    expect(login.headers["set-cookie"]?.[0]).toContain("HttpOnly");
    expect(login.headers["set-cookie"]?.[0]).toContain("SameSite=Lax");
    expect(login.body).toMatchObject({
      data: {
        tenant: { roleKey: "owner" },
        user: { email, emailVerified: true },
      },
    });

    const profile = await browser
      .patch("/api/v1/auth/profile")
      .set("origin", trustedOrigin)
      .send({ name: "Updated Integration User" });
    expect(profile.status).toBe(200);
    expect(profile.body).toMatchObject({
      data: { name: "Updated Integration User" },
    });

    const changed = await browser
      .post("/api/v1/auth/change-password")
      .set("origin", trustedOrigin)
      .send({
        currentPassword: password,
        newPassword: changedPassword,
        revokeOtherSessions: true,
      });
    expect(changed.status).toBe(200);

    const logout = await browser
      .post("/api/v1/auth/logout")
      .set("origin", trustedOrigin);
    expect(logout.status).toBe(200);
    expect(await browser.get("/api/v1/auth/me")).toMatchObject({ status: 401 });

    const forgot = await browser
      .post("/api/v1/auth/forgot-password")
      .set("origin", trustedOrigin)
      .send({ email });
    expect(forgot.status).toBe(202);
    const passwordResetToken =
      await readLatestNotificationToken("password_reset");
    const completedReset = await browser
      .post("/api/v1/auth/reset-password")
      .set("origin", trustedOrigin)
      .send({ newPassword: resetPassword, token: passwordResetToken });
    expect(completedReset.status).toBe(200);

    const productionApplication = buildApplication({
      authenticationRouter: createAuthenticationModule(client, {
        ...environment,
        AUTH_NOTIFICATION_MODE: "disabled",
        NODE_ENV: "production",
      }),
      logger: pino({ level: "silent" }),
    });
    const secureLogin = await request(productionApplication)
      .post("/api/v1/auth/login")
      .set("origin", trustedOrigin)
      .send({ email, password: resetPassword });
    expect(secureLogin.status).toBe(200);
    expect(secureLogin.headers["set-cookie"]?.[0]).toContain("Secure");

    const firstDevice = request.agent(application);
    const secondDevice = request.agent(application);
    for (const device of [firstDevice, secondDevice]) {
      const deviceLogin = await device
        .post("/api/v1/auth/login")
        .set("origin", trustedOrigin)
        .send({ email, password: resetPassword });
      expect(deviceLogin.status).toBe(200);
    }
    const revokeAll = await firstDevice
      .post("/api/v1/auth/logout-all")
      .set("origin", trustedOrigin);
    expect(revokeAll.status).toBe(200);
    expect(await secondDevice.get("/api/v1/auth/session")).toMatchObject({
      status: 401,
    });

    const auditActions = await client.auditLog.findMany({
      select: { action: true, outcome: true },
    });
    expect(auditActions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "auth.registration",
          outcome: "success",
        }),
        expect.objectContaining({
          action: "auth.login",
          outcome: "failure",
        }),
        expect.objectContaining({
          action: "auth.password_reset_completed",
          outcome: "success",
        }),
        expect.objectContaining({
          action: "auth.session_revocation",
          outcome: "success",
        }),
      ]),
    );
  });
});
