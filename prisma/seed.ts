import {
  connectDatabase,
  createDatabaseClient,
  disconnectDatabase,
  PrismaUnitOfWork,
  readDatabaseEnvironment,
  type FoundationRepositories,
} from "@outreach-iq/database";
import { z } from "zod";

const optionalText = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim().length === 0 ? undefined : value,
  z.string().trim().min(1).optional(),
);

const seedEnvironmentSchema = z.object({
  SEED_ORGANIZATION_NAME: optionalText,
  SEED_ORGANIZATION_SLUG: optionalText.pipe(
    z
      .string()
      .max(100)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
  ),
  SEED_USER_EMAIL: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim().length === 0
        ? undefined
        : value,
    z.email().max(320).optional(),
  ),
  SEED_USER_NAME: optionalText,
  SEED_WORKSPACE_NAME: optionalText,
  SEED_WORKSPACE_SLUG: optionalText.pipe(
    z
      .string()
      .max(100)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
  ),
});

const systemRoles = [
  {
    description: "Full organization access, including billing and ownership.",
    key: "owner",
    name: "Owner",
    permissions: [
      "organization.manage",
      "workspace.manage",
      "member.manage",
      "billing.manage",
      "campaign.manage",
      "settings.manage",
    ],
  },
  {
    description: "Organization administration without ownership or billing.",
    key: "admin",
    name: "Admin",
    permissions: [
      "organization.update",
      "workspace.manage",
      "member.manage",
      "campaign.manage",
      "settings.manage",
    ],
  },
  {
    description: "Create and manage assigned outreach work.",
    key: "member",
    name: "Member",
    permissions: ["campaign.manage", "workspace.read", "settings.read"],
  },
  {
    description: "Read-only access to organization data.",
    key: "viewer",
    name: "Viewer",
    permissions: ["campaign.read", "workspace.read", "settings.read"],
  },
] as const;

const requiredSeedValue = (
  value: string | undefined,
  variableName: string,
): string => {
  if (value === undefined) {
    throw new Error(
      `${variableName} is required when SEED_USER_EMAIL is configured.`,
    );
  }

  return value;
};

const seedFoundation = async (
  repositories: FoundationRepositories,
  environment: z.output<typeof seedEnvironmentSchema>,
): Promise<void> => {
  const email = requiredSeedValue(
    environment.SEED_USER_EMAIL,
    "SEED_USER_EMAIL",
  );
  const userName = requiredSeedValue(
    environment.SEED_USER_NAME,
    "SEED_USER_NAME",
  );
  const organizationName = requiredSeedValue(
    environment.SEED_ORGANIZATION_NAME,
    "SEED_ORGANIZATION_NAME",
  );
  const organizationSlug = requiredSeedValue(
    environment.SEED_ORGANIZATION_SLUG,
    "SEED_ORGANIZATION_SLUG",
  );
  const workspaceName = requiredSeedValue(
    environment.SEED_WORKSPACE_NAME,
    "SEED_WORKSPACE_NAME",
  );
  const workspaceSlug = requiredSeedValue(
    environment.SEED_WORKSPACE_SLUG,
    "SEED_WORKSPACE_SLUG",
  );

  const user =
    (await repositories.users.findByEmail(email)) ??
    (await repositories.users.create({
      email,
      name: userName,
    }));

  const organization =
    (await repositories.organizations.findBySlug(organizationSlug)) ??
    (await repositories.organizations.create({
      name: organizationName,
      slug: organizationSlug,
    }));

  for (const roleDefinition of systemRoles) {
    const existingRole = await repositories.roles.findByKey(
      organization.id,
      roleDefinition.key,
    );

    if (existingRole === null) {
      await repositories.roles.create({
        ...roleDefinition,
        isSystem: true,
        organizationId: organization.id,
        permissions: [...roleDefinition.permissions],
      });
    }
  }

  const workspaces = await repositories.workspaces.listByOrganization(
    organization.id,
  );

  if (!workspaces.some((workspace) => workspace.slug === workspaceSlug)) {
    await repositories.workspaces.create({
      isDefault: workspaces.length === 0,
      name: workspaceName,
      organizationId: organization.id,
      slug: workspaceSlug,
    });
  }

  const existingMembership = await repositories.memberships.findByUser(
    organization.id,
    user.id,
  );

  if (existingMembership === null) {
    await repositories.memberships.create({
      organizationId: organization.id,
      roleKey: "owner",
      userId: user.id,
    });
  }
};

const main = async (): Promise<void> => {
  const seedEnvironment = seedEnvironmentSchema.parse(process.env);

  if (seedEnvironment.SEED_USER_EMAIL === undefined) {
    console.info(
      "Seed skipped: configure SEED_USER_EMAIL and the related seed variables to create a development workspace.",
    );
    return;
  }

  const client = createDatabaseClient(readDatabaseEnvironment());

  try {
    await connectDatabase(client);
    const unitOfWork = new PrismaUnitOfWork(client);
    await unitOfWork.execute((repositories) =>
      seedFoundation(repositories, seedEnvironment),
    );
    console.info("Database seed completed.");
  } finally {
    await disconnectDatabase(client);
  }
};

main().catch((error: unknown) => {
  console.error("Database seed failed.", error);
  process.exitCode = 1;
});
