import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaUnitOfWork } from "../../src/index.js";
import {
  connectTestDatabase,
  databaseClient,
  disconnectTestDatabase,
  repositories,
  resetTestDatabase,
} from "./test-context.js";

describe("database transactions", () => {
  const unitOfWork = new PrismaUnitOfWork(databaseClient);

  beforeAll(connectTestDatabase);
  beforeEach(resetTestDatabase);
  afterAll(disconnectTestDatabase);

  it("commits repository writes atomically", async () => {
    await unitOfWork.execute(async (transactionRepositories) => {
      await transactionRepositories.users.create({
        email: "committed@example.com",
        name: "Committed",
      });
      await transactionRepositories.organizations.create({
        name: "Committed",
        slug: "committed",
      });
    });

    await expect(
      repositories.users.findByEmail("committed@example.com"),
    ).resolves.not.toBeNull();
    await expect(
      repositories.organizations.findBySlug("committed"),
    ).resolves.not.toBeNull();
  });

  it("rolls back every repository write when work fails", async () => {
    await expect(
      unitOfWork.execute(async (transactionRepositories) => {
        await transactionRepositories.users.create({
          email: "rolled-back@example.com",
          name: "Rolled Back",
        });
        await transactionRepositories.organizations.create({
          name: "Rolled Back",
          slug: "rolled-back",
        });

        throw new Error("Force rollback");
      }),
    ).rejects.toThrow("Force rollback");

    await expect(
      repositories.users.findByEmail("rolled-back@example.com"),
    ).resolves.toBeNull();
    await expect(
      repositories.organizations.findBySlug("rolled-back"),
    ).resolves.toBeNull();
  });
});
