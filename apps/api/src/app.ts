import { randomUUID } from "node:crypto";

import cors from "cors";
import express, { type Express, type Router } from "express";
import helmet from "helmet";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";

import { environment } from "./config/environment.js";
import { logger as defaultLogger } from "./config/logger.js";
import { createHealthRouter } from "./modules/health/health.routes.js";
import { errorHandler } from "./shared/http/error-handler.js";
import { notFoundHandler } from "./shared/http/not-found-handler.js";

export interface ApplicationDependencies {
  readonly aiRouter?: Router;
  readonly authenticationRouter?: Router;
  readonly deliveryRouter?: Router;
  readonly leadsRouter?: Router;
  readonly logger?: Logger;
  readonly researchRouter?: Router;
}

export const buildApplication = (
  dependencies: ApplicationDependencies = {},
): Express => {
  const application = express();
  const logger = dependencies.logger ?? defaultLogger;

  application.disable("x-powered-by");
  if (environment.TRUST_PROXY_HOPS > 0) {
    application.set("trust proxy", environment.TRUST_PROXY_HOPS);
  }
  application.use(
    pinoHttp({
      genReqId: (request, response) => {
        const incomingRequestId = request.headers["x-request-id"];
        const requestId =
          typeof incomingRequestId === "string"
            ? incomingRequestId
            : randomUUID();

        response.setHeader("x-request-id", requestId);
        return requestId;
      },
      logger,
    }),
  );
  application.use(helmet());
  application.use(
    cors({
      credentials: true,
      origin: environment.CORS_ORIGINS,
    }),
  );
  application.use(express.json({ limit: "1mb" }));

  application.use("/api/v1", createHealthRouter());
  if (dependencies.aiRouter !== undefined) {
    application.use("/api/v1", dependencies.aiRouter);
  }
  if (dependencies.authenticationRouter !== undefined) {
    application.use("/api/v1/auth", dependencies.authenticationRouter);
  }
  if (dependencies.deliveryRouter !== undefined) {
    application.use("/api/v1", dependencies.deliveryRouter);
  }
  if (dependencies.leadsRouter !== undefined) {
    application.use("/api/v1", dependencies.leadsRouter);
  }
  if (dependencies.researchRouter !== undefined) {
    application.use("/api/v1", dependencies.researchRouter);
  }

  application.use(notFoundHandler);
  application.use(errorHandler);

  return application;
};
