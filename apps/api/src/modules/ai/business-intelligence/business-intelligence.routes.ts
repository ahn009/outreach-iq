import { Router, type RequestHandler } from "express";

import { requirePermission } from "../../authentication/authentication.middleware.js";
import type { BusinessIntelligenceController } from "./business-intelligence.controller.js";

export interface BusinessIntelligenceRouterDependencies {
  readonly authenticate: RequestHandler;
  readonly controller: BusinessIntelligenceController;
  readonly executionRateLimit: RequestHandler;
  readonly trustedRequest: RequestHandler;
}

export const createBusinessIntelligenceRouter = (
  dependencies: BusinessIntelligenceRouterDependencies,
): Router => {
  const router = Router();
  router.use(dependencies.trustedRequest, dependencies.authenticate);

  router.get(
    "/ai/company-profile/:companyId",
    requirePermission("ai.read"),
    dependencies.controller.getCompanyProfile,
  );
  router.get(
    "/ai/pain-points/:companyId",
    requirePermission("ai.read"),
    dependencies.controller.getPainPoints,
  );
  router.get(
    "/ai/opportunities/:companyId",
    requirePermission("ai.read"),
    dependencies.controller.getOpportunities,
  );
  router.get(
    "/ai/offers/:companyId",
    requirePermission("ai.read"),
    dependencies.controller.getOffers,
  );
  router.get(
    "/ai/strategy/:companyId",
    requirePermission("ai.read"),
    dependencies.controller.getStrategy,
  );
  router.get(
    "/ai/persona/:companyId",
    requirePermission("ai.read"),
    dependencies.controller.getPersona,
  );
  router.get(
    "/ai/communication-style/:companyId",
    requirePermission("ai.read"),
    dependencies.controller.getCommunicationStyle,
  );
  router.get(
    "/ai/intelligence/:companyId/history",
    requirePermission("ai.read"),
    dependencies.controller.listHistory,
  );
  router.get(
    "/ai/artifacts/:id",
    requirePermission("ai.read"),
    dependencies.controller.getArtifact,
  );

  router.post(
    "/ai/run/company-profile",
    requirePermission("ai.execute"),
    dependencies.executionRateLimit,
    dependencies.controller.runCompanyProfile,
  );
  router.post(
    "/ai/run/pain-points",
    requirePermission("ai.execute"),
    dependencies.executionRateLimit,
    dependencies.controller.runPainPoints,
  );
  router.post(
    "/ai/run/opportunities",
    requirePermission("ai.execute"),
    dependencies.executionRateLimit,
    dependencies.controller.runOpportunities,
  );
  router.post(
    "/ai/run/offers",
    requirePermission("ai.execute"),
    dependencies.executionRateLimit,
    dependencies.controller.runOffers,
  );
  router.post(
    "/ai/run/strategy",
    requirePermission("ai.execute"),
    dependencies.executionRateLimit,
    dependencies.controller.runStrategy,
  );
  router.post(
    "/ai/run/persona",
    requirePermission("ai.execute"),
    dependencies.executionRateLimit,
    dependencies.controller.runPersona,
  );
  router.post(
    "/ai/run/communication-style",
    requirePermission("ai.execute"),
    dependencies.executionRateLimit,
    dependencies.controller.runCommunicationStyle,
  );
  return router;
};
