import type { TenantContext, User } from "../domain/index.js";

export interface ProfileUpdate {
  readonly image?: string | null;
  readonly name?: string;
}

export interface AuthenticationRateLimitDecision {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly retryAfterSeconds: number;
}

export interface IdentityRepository {
  deleteRegistrationIdentity(userId: string): Promise<boolean>;
  findUserById(userId: string): Promise<User | null>;
  resolveTenantContext(
    userId: string,
    organizationId?: string,
    workspaceId?: string,
  ): Promise<TenantContext | null>;
  updateProfile(userId: string, update: ProfileUpdate): Promise<User>;
}

export interface AuthenticationRateLimitRepository {
  consume(
    key: string,
    limit: number,
    windowMilliseconds: number,
  ): Promise<AuthenticationRateLimitDecision>;
  deleteExpired(before: Date): Promise<number>;
}

export interface IdentityRepositories {
  readonly identity: IdentityRepository;
  readonly rateLimits: AuthenticationRateLimitRepository;
}
