import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { RecordNotFoundError } from "../../src/index.js";
import {
  connectTestDatabase,
  disconnectTestDatabase,
  repositories,
  resetTestDatabase,
} from "./test-context.js";

describe("repository lifecycle operations", () => {
  beforeAll(connectTestDatabase);
  beforeEach(resetTestDatabase);
  afterAll(disconnectTestDatabase);

  it("finds and soft-deletes organization-owned records", async () => {
    const user = await repositories.users.create({
      email: "lifecycle@example.com",
      name: "Lifecycle",
    });
    const organization = await repositories.organizations.create({
      metadata: { source: "test" },
      name: "Lifecycle",
      slug: "lifecycle",
    });
    const workspace = await repositories.workspaces.create({
      isDefault: true,
      metadata: { region: "us" },
      name: "Default",
      organizationId: organization.id,
      slug: "default",
    });
    const role = await repositories.roles.create({
      key: "operator",
      name: "Operator",
      organizationId: organization.id,
      permissions: ["workspace.read"],
    });
    const membership = await repositories.memberships.create({
      organizationId: organization.id,
      roleKey: role.key,
      userId: user.id,
    });
    const setting = await repositories.settings.create({
      key: "workspace.locale",
      organizationId: organization.id,
      value: "en-US",
      workspaceId: workspace.id,
    });

    await expect(
      repositories.organizations.findById(organization.id),
    ).resolves.toEqual(organization);
    await expect(
      repositories.workspaces.findById(workspace.id),
    ).resolves.toEqual(workspace);
    await expect(
      repositories.roles.findByKey(organization.id, role.key),
    ).resolves.toEqual(role);

    await repositories.settings.softDelete({
      expectedVersion: setting.version,
      id: setting.id,
    });
    await repositories.memberships.softDelete({
      expectedVersion: membership.version,
      id: membership.id,
    });
    await repositories.roles.softDelete({
      expectedVersion: role.version,
      id: role.id,
    });
    await repositories.workspaces.softDelete({
      expectedVersion: workspace.version,
      id: workspace.id,
    });

    await expect(
      repositories.settings.findByKey(
        organization.id,
        workspace.id,
        setting.key,
      ),
    ).resolves.toBeNull();
    await expect(
      repositories.memberships.findByUser(organization.id, user.id),
    ).resolves.toBeNull();
    await expect(
      repositories.roles.findByKey(organization.id, role.key),
    ).resolves.toBeNull();
    await expect(
      repositories.workspaces.findById(workspace.id),
    ).resolves.toBeNull();

    await repositories.organizations.softDelete({
      expectedVersion: organization.version,
      id: organization.id,
    });

    await expect(
      repositories.organizations.findById(organization.id),
    ).resolves.toBeNull();
  });

  it("reports a missing session when revocation cannot be applied", async () => {
    await expect(
      repositories.sessions.revoke("00000000-0000-4000-8000-000000000000"),
    ).rejects.toBeInstanceOf(RecordNotFoundError);
  });
});
