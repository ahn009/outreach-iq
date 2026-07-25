import { Router } from "express";

import { HealthController } from "./health.controller.js";
import { HealthService } from "./health.service.js";

export const createHealthRouter = (
  healthService: HealthService = new HealthService(),
): Router => {
  const router = Router();
  const controller = new HealthController(healthService);

  router.get("/health", controller.health);
  router.get("/ready", controller.readiness);

  return router;
};
