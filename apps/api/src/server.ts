import {
  connectDatabase,
  disconnectDatabase,
  getDatabaseClient,
} from "@outreach-iq/database";

import { buildApplication } from "./app.js";
import { environment } from "./config/environment.js";
import { logger } from "./config/logger.js";
import { composeAuthenticationModule } from "./modules/authentication/authentication.module.js";
import { createAiModule } from "./modules/ai/ai.module.js";
import { createDeliveryModule } from "./modules/delivery/delivery.module.js";
import { createLeadsModule } from "./modules/leads/leads.module.js";
import { createResearchModule } from "./modules/research/research.module.js";

const databaseClient = getDatabaseClient();
await connectDatabase(databaseClient);
const authentication = composeAuthenticationModule(databaseClient);
const delivery = createDeliveryModule(databaseClient, authentication);

const application = buildApplication({
  aiRouter: createAiModule(databaseClient, authentication),
  authenticationRouter: authentication.router,
  deliveryRouter: delivery.router,
  leadsRouter: createLeadsModule(databaseClient, authentication),
  researchRouter: createResearchModule(databaseClient, authentication),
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
    await delivery.close();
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
