import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import type {
  LeadRepositories,
  TenantScope,
} from "../repositories/lead-contracts.js";
import { createLeadRepositories } from "../repositories/prisma/lead-factory.js";

export interface LeadTransactionOptions {
  readonly isolationLevel?: Prisma.TransactionIsolationLevel;
  readonly maxWait?: number;
  readonly timeout?: number;
}

export type LeadTransactionWork<Result> = (
  repositories: LeadRepositories,
) => Promise<Result>;

export interface LeadUnitOfWork {
  execute<Result>(
    scope: TenantScope,
    work: LeadTransactionWork<Result>,
    options?: LeadTransactionOptions,
  ): Promise<Result>;
}

export class PrismaLeadUnitOfWork implements LeadUnitOfWork {
  public constructor(private readonly client: PrismaClient) {}

  public execute<Result>(
    scope: TenantScope,
    work: LeadTransactionWork<Result>,
    options: LeadTransactionOptions = {},
  ): Promise<Result> {
    return this.client.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT set_config('app.organization_id', ${scope.organizationId}, true)
      `;
      await transaction.$queryRaw`
        SELECT set_config('app.workspace_id', ${scope.workspaceId}, true)
      `;
      return work(createLeadRepositories(transaction));
    }, options);
  }
}
