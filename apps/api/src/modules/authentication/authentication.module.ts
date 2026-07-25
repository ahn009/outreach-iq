import {
  createFoundationRepositories,
  createIdentityRepositories,
  PrismaUnitOfWork,
  type PrismaClient,
} from "@outreach-iq/database";
import type { Router } from "express";

import {
  environment as defaultEnvironment,
  type ServerEnvironment,
} from "../../config/environment.js";
import { AuthenticationController } from "./authentication.controller.js";
import {
  DisabledAuthenticationNotification,
  FileAuthenticationNotification,
} from "./authentication-notification.js";
import { createAuthenticationRouter } from "./authentication.routes.js";
import { AuthenticationService } from "./authentication.service.js";
import { BetterAuthGateway } from "./better-auth.gateway.js";
import { createBetterAuth } from "./better-auth.factory.js";
import { createArgon2idPasswordHasher } from "./password-hasher.js";
import { SecurityAuditService } from "./security-audit.service.js";

export const createAuthenticationModule = (
  client: PrismaClient,
  environment: ServerEnvironment = defaultEnvironment,
): Router => {
  const foundationRepositories = createFoundationRepositories(client);
  const identityRepositories = createIdentityRepositories(client);
  const notification =
    environment.AUTH_NOTIFICATION_MODE === "file"
      ? new FileAuthenticationNotification(
          environment.AUTH_NOTIFICATION_DIRECTORY,
        )
      : new DisabledAuthenticationNotification();
  const betterAuth = createBetterAuth(
    client,
    identityRepositories.identity,
    notification,
    createArgon2idPasswordHasher(environment),
    environment,
  );
  const gateway = new BetterAuthGateway(betterAuth);
  const service = new AuthenticationService({
    audit: new SecurityAuditService(foundationRepositories.auditLogs),
    gateway,
    identityRepository: identityRepositories.identity,
    repositories: foundationRepositories,
    unitOfWork: new PrismaUnitOfWork(client),
  });

  return createAuthenticationRouter({
    controller: new AuthenticationController(service),
    environment,
    gateway,
    identityRepository: identityRepositories.identity,
    rateLimitRepository: identityRepositories.rateLimits,
  });
};
