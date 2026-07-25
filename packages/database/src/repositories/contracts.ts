import type {
  AuditLog,
  CreateAuditLogInput,
  CreateMembershipInput,
  CreateOrganizationInput,
  CreateRoleInput,
  CreateSessionInput,
  CreateSettingInput,
  CreateUserInput,
  CreateWorkspaceInput,
  Membership,
  Organization,
  Role,
  Session,
  Setting,
  User,
  Workspace,
} from "../domain/index.js";

export interface SoftDeleteCommand {
  readonly expectedVersion: number;
  readonly id: string;
}

export interface UserRepository {
  create(input: CreateUserInput): Promise<User>;
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  softDelete(command: SoftDeleteCommand): Promise<void>;
}

export interface OrganizationRepository {
  create(input: CreateOrganizationInput): Promise<Organization>;
  findById(id: string): Promise<Organization | null>;
  findBySlug(slug: string): Promise<Organization | null>;
  softDelete(command: SoftDeleteCommand): Promise<void>;
}

export interface WorkspaceRepository {
  create(input: CreateWorkspaceInput): Promise<Workspace>;
  findById(id: string): Promise<Workspace | null>;
  listByOrganization(organizationId: string): Promise<readonly Workspace[]>;
  softDelete(command: SoftDeleteCommand): Promise<void>;
}

export interface RoleRepository {
  create(input: CreateRoleInput): Promise<Role>;
  findByKey(organizationId: string, key: string): Promise<Role | null>;
  listByOrganization(organizationId: string): Promise<readonly Role[]>;
  softDelete(command: SoftDeleteCommand): Promise<void>;
}

export interface MembershipRepository {
  create(input: CreateMembershipInput): Promise<Membership>;
  findByUser(
    organizationId: string,
    userId: string,
  ): Promise<Membership | null>;
  listByOrganization(organizationId: string): Promise<readonly Membership[]>;
  softDelete(command: SoftDeleteCommand): Promise<void>;
}

export interface SessionRepository {
  create(input: CreateSessionInput): Promise<Session>;
  deleteExpired(before: Date): Promise<number>;
  findActiveByToken(token: string, now?: Date): Promise<Session | null>;
  revoke(id: string, revokedAt?: Date): Promise<void>;
}

export interface AuditLogRepository {
  append(input: CreateAuditLogInput): Promise<AuditLog>;
  listByOrganization(
    organizationId: string,
    limit?: number,
  ): Promise<readonly AuditLog[]>;
}

export interface SettingRepository {
  create(input: CreateSettingInput): Promise<Setting>;
  findByKey(
    organizationId: string,
    workspaceId: string | null,
    key: string,
  ): Promise<Setting | null>;
  softDelete(command: SoftDeleteCommand): Promise<void>;
  updateValue(
    id: string,
    expectedVersion: number,
    value: CreateSettingInput["value"],
  ): Promise<Setting>;
}

export interface FoundationRepositories {
  readonly auditLogs: AuditLogRepository;
  readonly memberships: MembershipRepository;
  readonly organizations: OrganizationRepository;
  readonly roles: RoleRepository;
  readonly sessions: SessionRepository;
  readonly settings: SettingRepository;
  readonly users: UserRepository;
  readonly workspaces: WorkspaceRepository;
}
