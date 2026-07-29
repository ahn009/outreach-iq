import { Router, type RequestHandler } from "express";

import { requirePermission } from "../authentication/authentication.middleware.js";
import type { ResearchController } from "./research.controller.js";

export interface ResearchRouterDependencies {
  readonly authenticate: RequestHandler;
  readonly controller: ResearchController;
  readonly createJobRateLimit: RequestHandler;
  readonly trustedRequest: RequestHandler;
}

export const createResearchRouter = (
  dependencies: ResearchRouterDependencies,
): Router => {
  const router = Router();
  router.use(dependencies.trustedRequest, dependencies.authenticate);
  router.post(
    "/research/jobs",
    requirePermission("research.manage"),
    dependencies.createJobRateLimit,
    dependencies.controller.createJob,
  );
  router.get(
    "/research/jobs",
    requirePermission("research.read"),
    dependencies.controller.listJobs,
  );
  router.get(
    "/research/jobs/:id",
    requirePermission("research.read"),
    dependencies.controller.getJob,
  );
  router.get(
    "/research/profiles/:companyId",
    requirePermission("research.read"),
    dependencies.controller.getProfile,
  );
  router.get(
    "/research/sources/:id",
    requirePermission("research.read"),
    dependencies.controller.getSource,
  );
  router.get(
    "/research/snapshots/:id",
    requirePermission("research.read"),
    dependencies.controller.getSnapshot,
  );
  router.get(
    "/research/evidence/:id",
    requirePermission("research.read"),
    dependencies.controller.getEvidence,
  );
  return router;
};
