import {
  connectDatabase,
  disconnectDatabase,
  getDatabaseClient,
} from "@outreach-iq/database";

import { environment } from "./config/environment.js";
import { logger } from "./config/logger.js";
import { createOutboundDeliveryWorker } from "./modules/delivery/workers/delivery-worker.module.js";

const databaseClient = getDatabaseClient();
await connectDatabase(databaseClient);
const worker = createOutboundDeliveryWorker(
  databaseClient,
  environment,
  logger,
);
await worker.start();
logger.info("Outbound delivery worker started");

let isShuttingDown = false;

const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  logger.info({ signal }, "Outbound delivery worker shutdown started");
  try {
    await worker.close();
    await disconnectDatabase(databaseClient);
    logger.info("Outbound delivery worker stopped");
  } catch (error: unknown) {
    logger.error({ error }, "Outbound delivery worker shutdown failed");
    process.exitCode = 1;
  }
};

process.once("SIGINT", () => {
  void shutdown("SIGINT");
});
process.once("SIGTERM", () => {
  void shutdown("SIGTERM");
});
