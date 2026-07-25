import { Router } from "express";

import type {
  AuthenticationRateLimitRepository,
  IdentityRepository,
} from "@outreach-iq/database";

import type { ServerEnvironment } from "../../config/environment.js";
import type { AuthenticationController } from "./authentication.controller.js";
import type { AuthenticationGateway } from "./authentication.gateway.js";
import {
  createAuthenticationMiddleware,
  createAuthenticationRateLimitMiddleware,
  createTrustedRequestMiddleware,
} from "./authentication.middleware.js";

export interface AuthenticationRouterDependencies {
  readonly controller: AuthenticationController;
  readonly environment: ServerEnvironment;
  readonly gateway: AuthenticationGateway;
  readonly identityRepository: IdentityRepository;
  readonly rateLimitRepository: AuthenticationRateLimitRepository;
}

export const createAuthenticationRouter = (
  dependencies: AuthenticationRouterDependencies,
): Router => {
  const router = Router();
  const authenticate = createAuthenticationMiddleware(
    dependencies.gateway,
    dependencies.identityRepository,
  );
  const rateLimit = createAuthenticationRateLimitMiddleware(
    dependencies.rateLimitRepository,
    dependencies.environment,
  );
  const trustedRequest = createTrustedRequestMiddleware(
    dependencies.environment,
  );

  router.use(trustedRequest);

  router.post("/register", rateLimit, dependencies.controller.register);
  router.post("/login", rateLimit, dependencies.controller.login);
  router.post(
    "/forgot-password",
    rateLimit,
    dependencies.controller.forgotPassword,
  );
  router.post(
    "/reset-password",
    rateLimit,
    dependencies.controller.resetPassword,
  );
  router.post("/verify-email", rateLimit, dependencies.controller.verifyEmail);

  router.post("/logout", authenticate, dependencies.controller.logout);
  router.post("/logout-all", authenticate, dependencies.controller.logoutAll);
  router.post(
    "/change-password",
    authenticate,
    rateLimit,
    dependencies.controller.changePassword,
  );
  router.get("/me", authenticate, dependencies.controller.me);
  router.get("/session", authenticate, dependencies.controller.session);
  router.patch("/profile", authenticate, dependencies.controller.updateProfile);

  return router;
};
