import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  connectDatabase,
  disconnectDatabase,
  getDatabaseClient,
} from "../../src/index.js";
import {
  connectTestDatabase,
  databaseClient,
  disconnectTestDatabase,
} from "./test-context.js";

interface ServerVersionRow {
  readonly serverVersion: number;
}

interface ExtensionRow {
  readonly extensionVersion: string;
}

interface MigrationRow {
  readonly migrationName: string;
}

describe("database connection and migrations", () => {
  beforeAll(connectTestDatabase);
  afterAll(disconnectTestDatabase);

  it("connects to PostgreSQL 16", async () => {
    const [result] = await databaseClient.$queryRaw<ServerVersionRow[]>`
      SELECT current_setting('server_version_num')::integer AS "serverVersion"
    `;

    expect(result?.serverVersion).toBeGreaterThanOrEqual(160_000);
    expect(result?.serverVersion).toBeLessThan(170_000);
  });

  it("records the database foundation migration", async () => {
    const migrations = await databaseClient.$queryRaw<MigrationRow[]>`
      SELECT migration_name AS "migrationName"
      FROM _prisma_migrations
      WHERE finished_at IS NOT NULL
    `;

    expect(migrations.map((migration) => migration.migrationName)).toContain(
      "20260725221842_database_foundation",
    );
    expect(migrations.map((migration) => migration.migrationName)).toContain(
      "20260729111934_research_infrastructure",
    );
  });

  it("enables pgvector through the migration", async () => {
    const [extension] = await databaseClient.$queryRaw<ExtensionRow[]>`
      SELECT extversion AS "extensionVersion"
      FROM pg_extension
      WHERE extname = 'vector'
    `;

    expect(extension?.extensionVersion).toBe("0.8.2");
  });

  it("reuses and releases the development client singleton", async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

    const firstClient = getDatabaseClient();
    const secondClient = getDatabaseClient();

    expect(secondClient).toBe(firstClient);

    await connectDatabase();
    await disconnectDatabase();

    expect(getDatabaseClient()).not.toBe(firstClient);
    await disconnectDatabase();
  });
});
