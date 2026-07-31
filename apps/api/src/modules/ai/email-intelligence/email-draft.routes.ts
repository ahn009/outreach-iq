import { Router, type RequestHandler } from "express";

import { requirePermission } from "../../authentication/authentication.middleware.js";
import type { EmailDraftController } from "./email-draft.controller.js";

export interface EmailDraftRouterDependencies {
  readonly authenticate: RequestHandler;
  readonly controller: EmailDraftController;
  readonly executionRateLimit: RequestHandler;
  readonly trustedRequest: RequestHandler;
}

export const createEmailDraftRouter = (
  dependencies: EmailDraftRouterDependencies,
): Router => {
  const router = Router();
  router.use(dependencies.trustedRequest, dependencies.authenticate);

  router.post(
    "/ai/artifacts/:id/review",
    requirePermission("ai.manage"),
    dependencies.controller.reviewArtifact,
  );
  router.get(
    "/email-drafts",
    requirePermission("email_drafts.read"),
    dependencies.controller.list,
  );
  router.get(
    "/email-drafts/:id",
    requirePermission("email_drafts.read"),
    dependencies.controller.get,
  );
  router.get(
    "/email-drafts/:id/versions/:versionNumber",
    requirePermission("email_drafts.read"),
    dependencies.controller.getVersion,
  );
  router.post(
    "/email-drafts/generate",
    requirePermission("email_drafts.generate"),
    dependencies.executionRateLimit,
    dependencies.controller.generate,
  );
  router.post(
    "/email-drafts/:id/regenerate",
    requirePermission("email_drafts.generate"),
    dependencies.executionRateLimit,
    dependencies.controller.regenerate,
  );
  router.post(
    "/email-drafts/:id/review",
    requirePermission("email_drafts.review"),
    dependencies.controller.review,
  );
  router.post(
    "/email-drafts/:id/approve",
    requirePermission("email_drafts.review"),
    dependencies.controller.approve,
  );
  router.post(
    "/email-drafts/:id/reject",
    requirePermission("email_drafts.review"),
    dependencies.controller.reject,
  );
  router.post(
    "/email-drafts/:id/archive",
    requirePermission("email_drafts.review"),
    dependencies.controller.archive,
  );
  return router;
};
