import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../generated/prisma/client.js";
import {
  readDatabaseEnvironment,
  type DatabaseEnvironment,
} from "./database-environment.js";

interface DatabaseGlobal {
  databaseClient?: PrismaClient;
}

const databaseGlobal = globalThis as DatabaseGlobal;

export const createDatabaseClient = (
  environment: DatabaseEnvironment,
): PrismaClient => {
  const adapter = new PrismaPg({
    connectionString: environment.DATABASE_URL,
    connectionTimeoutMillis: environment.DATABASE_CONNECT_TIMEOUT_MS,
    idleTimeoutMillis: environment.DATABASE_IDLE_TIMEOUT_MS,
    max: environment.DATABASE_POOL_MAX,
  });

  return new PrismaClient({
    adapter,
    transactionOptions: {
      maxWait: 5_000,
      timeout: 10_000,
    },
  });
};

export const getDatabaseClient = (): PrismaClient => {
  if (databaseGlobal.databaseClient !== undefined) {
    return databaseGlobal.databaseClient;
  }

  const client = createDatabaseClient(readDatabaseEnvironment());

  if (process.env.NODE_ENV !== "production") {
    databaseGlobal.databaseClient = client;
  }

  return client;
};

export const connectDatabase = async (
  client: PrismaClient = getDatabaseClient(),
): Promise<void> => {
  await client.$connect();
};

export const disconnectDatabase = async (
  client: PrismaClient = getDatabaseClient(),
): Promise<void> => {
  await client.$disconnect();

  if (databaseGlobal.databaseClient === client) {
    delete databaseGlobal.databaseClient;
  }
};
