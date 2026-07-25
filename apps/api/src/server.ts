import { buildApplication } from "./app.js";
import { environment } from "./config/environment.js";
import { logger } from "./config/logger.js";

const application = buildApplication();

const server = application.listen(
  environment.API_PORT,
  environment.API_HOST,
  () => {
    logger.info(
      {
        host: environment.API_HOST,
        port: environment.API_PORT,
      },
      "API server started",
    );
  },
);

const shutdown = (signal: NodeJS.Signals): void => {
  logger.info({ signal }, "Graceful shutdown started");

  server.close((error) => {
    if (error !== undefined) {
      logger.error({ error }, "API server shutdown failed");
      process.exitCode = 1;
      return;
    }

    logger.info("API server stopped");
  });
};

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
