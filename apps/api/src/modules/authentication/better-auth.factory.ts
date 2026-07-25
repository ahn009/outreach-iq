import { prismaAdapter } from "@better-auth/prisma-adapter";
import type { IdentityRepository, PrismaClient } from "@outreach-iq/database";
import { betterAuth } from "better-auth";

import type { ServerEnvironment } from "../../config/environment.js";
import type { AuthenticationNotificationPort } from "./authentication-notification.js";
import type { PasswordHasher } from "./password-hasher.js";

export const createBetterAuth = (
  client: PrismaClient,
  identityRepository: IdentityRepository,
  notificationPort: AuthenticationNotificationPort,
  passwordHasher: PasswordHasher,
  environment: ServerEnvironment,
) =>
  betterAuth({
    advanced: {
      cookiePrefix: "outreach-iq",
      database: {
        generateId: false,
      },
      defaultCookieAttributes: {
        httpOnly: true,
        path: "/",
        sameSite: "lax",
        secure: environment.NODE_ENV === "production",
      },
      ipAddress: {
        ipAddressHeaders: ["x-client-ip"],
      },
      useSecureCookies: environment.NODE_ENV === "production",
    },
    basePath: "/api/v1/auth/internal",
    baseURL: environment.BETTER_AUTH_URL,
    database: prismaAdapter(client, {
      provider: "postgresql",
      transaction: true,
    }),
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const tenant = await identityRepository.resolveTenantContext(
              session.userId,
            );

            if (tenant === null) {
              return false;
            }

            return {
              data: {
                ...session,
                activeOrganizationId: tenant.organization.id,
                activeWorkspaceId: tenant.workspace.id,
              },
            };
          },
        },
      },
    },
    emailAndPassword: {
      autoSignIn: false,
      enabled: true,
      maxPasswordLength: 128,
      minPasswordLength: 12,
      password: {
        hash: (password) => passwordHasher.hash(password),
        verify: ({ hash: passwordHash, password }) =>
          passwordHasher.verify(passwordHash, password),
      },
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ token, user }) => {
        await notificationPort.deliver({
          kind: "password_reset",
          recipient: user.email,
          url: `${environment.AUTH_WEB_URL}/reset-password?token=${encodeURIComponent(token)}`,
        });
      },
    },
    emailVerification: {
      autoSignInAfterVerification: false,
      expiresIn: 3_600,
      sendOnSignIn: false,
      sendOnSignUp: true,
      sendVerificationEmail: async ({ token, user }) => {
        await notificationPort.deliver({
          kind: "email_verification",
          recipient: user.email,
          url: `${environment.AUTH_WEB_URL}/verify-email?token=${encodeURIComponent(token)}`,
        });
      },
    },
    logger: {
      disabled: true,
    },
    rateLimit: {
      enabled: false,
    },
    secret: environment.BETTER_AUTH_SECRET,
    session: {
      additionalFields: {
        activeOrganizationId: {
          fieldName: "activeOrganizationId",
          input: false,
          required: false,
          type: "string",
        },
        activeWorkspaceId: {
          fieldName: "activeWorkspaceId",
          input: false,
          required: false,
          type: "string",
        },
      },
      cookieCache: {
        enabled: false,
      },
      expiresIn: environment.AUTH_SESSION_EXPIRES_IN_SECONDS,
      updateAge: environment.AUTH_SESSION_UPDATE_AGE_SECONDS,
    },
    trustedOrigins: environment.CORS_ORIGINS,
  });

export type BetterAuthInstance = ReturnType<typeof createBetterAuth>;
