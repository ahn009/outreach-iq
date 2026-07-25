import { randomUUID } from "node:crypto";

import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";

import { environment } from "./config/environment.js";
import { logger as defaultLogger } from "./config/logger.js";
import { createHealthRouter } from "./modules/health/health.routes.js";
import { errorHandler } from "./shared/http/error-handler.js";
import { notFoundHandler } from "./shared/http/not-found-handler.js";

export interface ApplicationDependencies {
  readonly logger?: Logger;
}

export const buildApplication = (
  dependencies: ApplicationDependencies = {},
): Express => {
  const application = express();
  const logger = dependencies.logger ?? defaultLogger;

  application.disable("x-powered-by");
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

  application.use(notFoundHandler);
  application.use(errorHandler);

  return application;
};
