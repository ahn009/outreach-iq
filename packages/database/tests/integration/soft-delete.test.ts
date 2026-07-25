import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { OptimisticConcurrencyError } from "../../src/index.js";
import {
  connectTestDatabase,
  databaseClient,
  disconnectTestDatabase,
  repositories,
  resetTestDatabase,
} from "./test-context.js";

describe("soft deletion and optimistic concurrency", () => {
  beforeAll(connectTestDatabase);
  beforeEach(resetTestDatabase);
  afterAll(disconnectTestDatabase);

  it("hides soft-deleted records and increments their version", async () => {
    const user = await repositories.users.create({
      email: "deleted@example.com",
      name: "Deleted",
    });

    await repositories.users.softDelete({
      expectedVersion: user.version,
      id: user.id,
    });

    await expect(repositories.users.findById(user.id)).resolves.toBeNull();

    const persistedUser = await databaseClient.user.findUniqueOrThrow({
      where: {
        id: user.id,
      },
    });

    expect(persistedUser.deletedAt).toBeInstanceOf(Date);
    expect(persistedUser.version).toBe(2);
  });

  it("rejects a stale version instead of overwriting newer state", async () => {
    const user = await repositories.users.create({
      email: "concurrent@example.com",
      name: "Concurrent",
    });

    await repositories.users.softDelete({
      expectedVersion: user.version,
      id: user.id,
    });

    await expect(
      repositories.users.softDelete({
        expectedVersion: user.version,
        id: user.id,
      }),
    ).rejects.toBeInstanceOf(OptimisticConcurrencyError);
  });

  it("updates settings with optimistic concurrency", async () => {
    const organization = await repositories.organizations.create({
      name: "Acme",
      slug: "acme",
    });
    const setting = await repositories.settings.create({
      key: "campaign.daily_limit",
      organizationId: organization.id,
      value: 25,
    });

    const updatedSetting = await repositories.settings.updateValue(
      setting.id,
      setting.version,
      50,
    );

    expect(updatedSetting.value).toBe(50);
    expect(updatedSetting.version).toBe(2);

    await expect(
      repositories.settings.updateValue(setting.id, setting.version, 75),
    ).rejects.toBeInstanceOf(OptimisticConcurrencyError);
  });
});
