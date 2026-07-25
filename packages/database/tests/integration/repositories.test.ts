import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  connectTestDatabase,
  databaseClient,
  disconnectTestDatabase,
  repositories,
  resetTestDatabase,
} from "./test-context.js";

describe("foundation repositories", () => {
  beforeAll(connectTestDatabase);
  beforeEach(resetTestDatabase);
  afterAll(disconnectTestDatabase);

  it("persists and retrieves the complete foundation aggregate", async () => {
    const user = await repositories.users.create({
      email: "owner@example.com",
      name: "Owner",
    });
    const organization = await repositories.organizations.create({
      name: "Acme",
      slug: "acme",
    });
    const workspace = await repositories.workspaces.create({
      isDefault: true,
      name: "Primary",
      organizationId: organization.id,
      slug: "primary",
    });
    const role = await repositories.roles.create({
      isSystem: true,
      key: "owner",
      name: "Owner",
      organizationId: organization.id,
      permissions: ["organization.manage"],
    });
    const membership = await repositories.memberships.create({
      organizationId: organization.id,
      roleKey: role.key,
      userId: user.id,
    });
    const setting = await repositories.settings.create({
      key: "outreach.daily_limit",
      organizationId: organization.id,
      value: 50,
      workspaceId: workspace.id,
    });
    const session = await repositories.sessions.create({
      activeOrganizationId: organization.id,
      activeWorkspaceId: workspace.id,
      expiresAt: new Date(Date.now() + 60_000),
      token: "a".repeat(64),
      userId: user.id,
    });
    const auditLog = await repositories.auditLogs.append({
      action: "organization.created",
      actorUserId: user.id,
      entityId: organization.id,
      entityType: "organization",
      organizationId: organization.id,
      workspaceId: workspace.id,
    });

    await expect(repositories.users.findById(user.id)).resolves.toEqual(user);
    await expect(
      repositories.users.findByEmail("OWNER@EXAMPLE.COM"),
    ).resolves.toEqual(user);
    await expect(
      repositories.organizations.findBySlug("acme"),
    ).resolves.toEqual(organization);
    await expect(
      repositories.workspaces.listByOrganization(organization.id),
    ).resolves.toEqual([workspace]);
    await expect(
      repositories.roles.listByOrganization(organization.id),
    ).resolves.toEqual([role]);
    await expect(
      repositories.memberships.findByUser(organization.id, user.id),
    ).resolves.toEqual(membership);
    await expect(
      repositories.memberships.listByOrganization(organization.id),
    ).resolves.toEqual([membership]);
    await expect(
      repositories.settings.findByKey(
        organization.id,
        workspace.id,
        setting.key,
      ),
    ).resolves.toEqual(setting);
    await expect(
      repositories.sessions.findActiveByToken(session.token),
    ).resolves.toEqual(session);
    await expect(
      repositories.auditLogs.listByOrganization(organization.id),
    ).resolves.toEqual([auditLog]);
  });

  it("enforces one active setting key per scope", async () => {
    const organization = await repositories.organizations.create({
      name: "Acme",
      slug: "acme",
    });

    await repositories.settings.create({
      key: "email.style",
      organizationId: organization.id,
      value: "professional",
    });

    await expect(
      repositories.settings.create({
        key: "email.style",
        organizationId: organization.id,
        value: "friendly",
      }),
    ).rejects.toThrow();
  });

  it("deletes revoked sessions and removes expired sessions", async () => {
    const user = await repositories.users.create({
      email: "owner@example.com",
      name: "Owner",
    });
    const expiredSession = await repositories.sessions.create({
      expiresAt: new Date(Date.now() - 60_000),
      token: "b".repeat(64),
      userId: user.id,
    });
    const activeSession = await repositories.sessions.create({
      expiresAt: new Date(Date.now() + 60_000),
      token: "c".repeat(64),
      userId: user.id,
    });

    await repositories.sessions.revoke(activeSession.id);
    await expect(
      repositories.sessions.findActiveByToken(activeSession.token),
    ).resolves.toBeNull();
    await expect(
      databaseClient.session.count({ where: { id: activeSession.id } }),
    ).resolves.toBe(0);

    await expect(repositories.sessions.deleteExpired(new Date())).resolves.toBe(
      1,
    );
    await expect(
      repositories.sessions.findActiveByToken(expiredSession.token),
    ).resolves.toBeNull();
  });
});
