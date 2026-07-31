import { Router, type RequestHandler } from "express";

import { requirePermission } from "../authentication/authentication.middleware.js";
import type { AiController } from "./ai.controller.js";

export interface AiRouterDependencies {
  readonly authenticate: RequestHandler;
  readonly controller: AiController;
  readonly executionRateLimit: RequestHandler;
  readonly trustedRequest: RequestHandler;
}

export const createAiRouter = (dependencies: AiRouterDependencies): Router => {
  const router = Router();
  router.use(dependencies.trustedRequest, dependencies.authenticate);

  router.get(
    "/ai/agents",
    requirePermission("ai.read"),
    dependencies.controller.listAgents,
  );
  router.get(
    "/ai/prompts",
    requirePermission("ai.read"),
    dependencies.controller.listPrompts,
  );
  router.post(
    "/ai/prompts/:id/preview",
    requirePermission("ai.manage"),
    dependencies.controller.previewPrompt,
  );
  router.post(
    "/ai/test",
    requirePermission("ai.execute"),
    dependencies.executionRateLimit,
    dependencies.controller.test,
  );
  router.get(
    "/ai/executions",
    requirePermission("ai.read"),
    dependencies.controller.listExecutions,
  );
  router.get(
    "/ai/executions/:id",
    requirePermission("ai.read"),
    dependencies.controller.getExecution,
  );
  router.post(
    "/ai/executions/:id/cancel",
    requirePermission("ai.execute"),
    dependencies.controller.cancelExecution,
  );
  router.get(
    "/ai/models",
    requirePermission("ai.read"),
    dependencies.controller.listModels,
  );
  router.patch(
    "/ai/models/:id",
    requirePermission("ai.manage"),
    dependencies.controller.updateModel,
  );
  router.get(
    "/ai/costs",
    requirePermission("ai.read"),
    dependencies.controller.costSummary,
  );
  return router;
};
