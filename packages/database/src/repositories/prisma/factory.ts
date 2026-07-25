import type { Prisma } from "../../generated/prisma/client.js";
import type { FoundationRepositories } from "../contracts.js";
import { PrismaAuditLogRepository } from "./audit-log-repository.js";
import { PrismaMembershipRepository } from "./membership-repository.js";
import { PrismaOrganizationRepository } from "./organization-repository.js";
import { PrismaRoleRepository } from "./role-repository.js";
import { PrismaSessionRepository } from "./session-repository.js";
import { PrismaSettingRepository } from "./setting-repository.js";
import { PrismaUserRepository } from "./user-repository.js";
import { PrismaWorkspaceRepository } from "./workspace-repository.js";

export const createFoundationRepositories = (
  client: Prisma.TransactionClient,
): FoundationRepositories => ({
  auditLogs: new PrismaAuditLogRepository(client),
  memberships: new PrismaMembershipRepository(client),
  organizations: new PrismaOrganizationRepository(client),
  roles: new PrismaRoleRepository(client),
  sessions: new PrismaSessionRepository(client),
  settings: new PrismaSettingRepository(client),
  users: new PrismaUserRepository(client),
  workspaces: new PrismaWorkspaceRepository(client),
});
