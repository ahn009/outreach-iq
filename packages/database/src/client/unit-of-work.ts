import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import type { FoundationRepositories } from "../repositories/contracts.js";
import { createFoundationRepositories } from "../repositories/prisma/factory.js";

export interface TransactionOptions {
  readonly isolationLevel?: Prisma.TransactionIsolationLevel;
  readonly maxWait?: number;
  readonly timeout?: number;
}

export interface TenantScope {
  readonly organizationId: string;
  readonly workspaceId: string;
}

export type TransactionWork<Result> = (
  repositories: FoundationRepositories,
) => Promise<Result>;

export interface FoundationUnitOfWork {
  execute<Result>(
    work: TransactionWork<Result>,
    options?: TransactionOptions,
  ): Promise<Result>;
  executeInTenant<Result>(
    scope: TenantScope,
    work: TransactionWork<Result>,
    options?: TransactionOptions,
  ): Promise<Result>;
}

export class PrismaUnitOfWork implements FoundationUnitOfWork {
  public constructor(private readonly client: PrismaClient) {}

  public execute<Result>(
    work: TransactionWork<Result>,
    options: TransactionOptions = {},
  ): Promise<Result> {
    return this.client.$transaction(
      (transaction) => work(createFoundationRepositories(transaction)),
      options,
    );
  }

  public executeInTenant<Result>(
    scope: TenantScope,
    work: TransactionWork<Result>,
    options: TransactionOptions = {},
  ): Promise<Result> {
    return this.client.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT set_config(
          'app.organization_id',
          ${scope.organizationId},
          true
        )
      `;
      await transaction.$queryRaw`
        SELECT set_config(
          'app.workspace_id',
          ${scope.workspaceId},
          true
        )
      `;

      return work(createFoundationRepositories(transaction));
    }, options);
  }
}
