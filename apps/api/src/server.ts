import {
  connectDatabase,
  disconnectDatabase,
  getDatabaseClient,
} from "@outreach-iq/database";

import { buildApplication } from "./app.js";
import { environment } from "./config/environment.js";
import { logger } from "./config/logger.js";
import { createAuthenticationModule } from "./modules/authentication/authentication.module.js";

const databaseClient = getDatabaseClient();
await connectDatabase(databaseClient);

const application = buildApplication({
  authenticationRouter: createAuthenticationModule(databaseClient),
});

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

let isShuttingDown = false;

const closeServer = (): Promise<void> =>
  new Promise((resolve, reject) => {
    server.close((error) => {
      if (error === undefined) {
        resolve();
        return;
      }

      reject(error);
    });
  });

const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  logger.info({ signal }, "Graceful shutdown started");

  try {
    await closeServer();
    await disconnectDatabase(databaseClient);
    logger.info("API server stopped");
  } catch (error: unknown) {
    logger.error({ error }, "API server shutdown failed");
    process.exitCode = 1;
  }
};

process.once("SIGINT", () => {
  void shutdown("SIGINT");
});
process.once("SIGTERM", () => {
  void shutdown("SIGTERM");
});
