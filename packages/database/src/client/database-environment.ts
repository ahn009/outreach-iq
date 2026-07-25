import { parseEnvironment } from "@outreach-iq/config";
import { z } from "zod";

const databaseEnvironmentSchema = z.object({
  DATABASE_CONNECT_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(5_000),
  DATABASE_IDLE_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
  DATABASE_POOL_MAX: z.coerce.number().int().positive().max(100).default(10),
  DATABASE_URL: z.url(),
});

export type DatabaseEnvironment = z.output<typeof databaseEnvironmentSchema>;

export const readDatabaseEnvironment = (
  values: Record<string, string | undefined> = process.env,
): DatabaseEnvironment => parseEnvironment(databaseEnvironmentSchema, values);
