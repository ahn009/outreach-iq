import {
  createIdentityRepositories,
  PrismaUnitOfWork,
} from "../../src/index.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  connectTestDatabase,
  databaseClient,
  disconnectTestDatabase,
  repositories,
  resetTestDatabase,
} from "./test-context.js";

const createTenantIdentity = async () => {
  const user = await repositories.users.create({
    email: "identity@example.com",
    emailVerified: true,
    name: "Identity User",
  });
  const organization = await repositories.organizations.create({
    name: "Identity Organization",
    slug: "identity-organization",
  });
  await repositories.roles.create({
    description: "Owner",
    isSystem: true,
    key: "owner",
    name: "Owner",
    organizationId: organization.id,
    permissions: ["organization.read", "organization.transfer"],
  });
  const workspace = await repositories.workspaces.create({
    isDefault: true,
    name: "Identity Workspace",
    organizationId: organization.id,
    slug: "identity-workspace",
  });
  const membership = await repositories.memberships.create({
    organizationId: organization.id,
    roleKey: "owner",
    status: "active",
    userId: user.id,
  });

  return { membership, organization, user, workspace };
};

describe("identity and authentication repositories", () => {
  beforeAll(connectTestDatabase);
  beforeEach(resetTestDatabase);
  afterAll(disconnectTestDatabase);

  it("resolves a complete tenant context and updates profiles", async () => {
    const identityRepositories = createIdentityRepositories(databaseClient);
    const expected = await createTenantIdentity();

    const context = await identityRepositories.identity.resolveTenantContext(
      expected.user.id,
    );
    const updated = await identityRepositories.identity.updateProfile(
      expected.user.id,
      {
        image: "https://example.com/avatar.png",
        name: "Updated Identity User",
      },
    );

    expect(context).toMatchObject({
      membership: { id: expected.membership.id },
      organization: { id: expected.organization.id },
      role: { key: "owner" },
      workspace: { id: expected.workspace.id },
    });
    expect(updated).toMatchObject({
      image: "https://example.com/avatar.png",
      name: "Updated Identity User",
      version: 2,
    });
  });

  it("atomically consumes and resets authentication rate-limit windows", async () => {
    const { rateLimits } = createIdentityRepositories(databaseClient);

    const first = await rateLimits.consume("login-key", 2, 60_000);
    const second = await rateLimits.consume("login-key", 2, 60_000);
    const exhausted = await rateLimits.consume("login-key", 2, 60_000);

    expect(first).toMatchObject({ allowed: true, remaining: 1 });
    expect(second).toMatchObject({ allowed: true, remaining: 0 });
    expect(exhausted).toMatchObject({ allowed: false, remaining: 0 });

    await databaseClient.authenticationRateLimit.update({
      data: {
        expiresAt: new Date(Date.now() - 2_000),
        windowStartedAt: new Date(Date.now() - 62_000),
      },
      where: { key: "login-key" },
    });
    const reset = await rateLimits.consume("login-key", 2, 60_000);
    expect(reset).toMatchObject({ allowed: true, remaining: 1 });
    await expect(rateLimits.deleteExpired(new Date())).resolves.toBe(0);
  });

  it("cleans up failed registration identities", async () => {
    const { identity } = createIdentityRepositories(databaseClient);
    const { user } = await createTenantIdentity();

    await expect(identity.deleteRegistrationIdentity(user.id)).resolves.toBe(
      true,
    );
    await expect(identity.findUserById(user.id)).resolves.toBeNull();
  });

  it("sets transaction-local tenant context for future RLS policies", async () => {
    const expected = await createTenantIdentity();
    const unitOfWork = new PrismaUnitOfWork(databaseClient);

    const setting = await unitOfWork.executeInTenant(
      {
        organizationId: expected.organization.id,
        workspaceId: expected.workspace.id,
      },
      (scopedRepositories) =>
        scopedRepositories.settings.create({
          key: "rls.test",
          organizationId: expected.organization.id,
          value: { enabled: true },
          workspaceId: expected.workspace.id,
        }),
    );
    const settings = await databaseClient.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT set_config(
          'app.organization_id',
          ${expected.organization.id},
          true
        )
      `;
      await transaction.$queryRaw`
        SELECT set_config(
          'app.workspace_id',
          ${expected.workspace.id},
          true
        )
      `;
      const rows = await transaction.$queryRaw<
        readonly {
          organizationId: string | null;
          workspaceId: string | null;
        }[]
      >`
          SELECT
            app_current_organization_id()::text AS "organizationId",
            app_current_workspace_id()::text AS "workspaceId"
        `;

      return rows[0];
    });

    expect(setting.key).toBe("rls.test");
    expect(settings).toEqual({
      organizationId: expected.organization.id,
      workspaceId: expected.workspace.id,
    });
  });
});
