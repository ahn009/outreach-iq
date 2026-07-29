import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import type {
  ResearchRepositories,
  ResearchTenantScope,
} from "../repositories/research-contracts.js";
import { createResearchRepositories } from "../repositories/prisma/research-factory.js";

export interface ResearchTransactionOptions {
  readonly isolationLevel?: Prisma.TransactionIsolationLevel;
  readonly maxWait?: number;
  readonly timeout?: number;
}

export type ResearchTransactionWork<Result> = (
  repositories: ResearchRepositories,
) => Promise<Result>;

export interface ResearchUnitOfWork {
  execute<Result>(
    scope: ResearchTenantScope,
    work: ResearchTransactionWork<Result>,
    options?: ResearchTransactionOptions,
  ): Promise<Result>;
}

export class PrismaResearchUnitOfWork implements ResearchUnitOfWork {
  public constructor(private readonly client: PrismaClient) {}

  public execute<Result>(
    scope: ResearchTenantScope,
    work: ResearchTransactionWork<Result>,
    options: ResearchTransactionOptions = {},
  ): Promise<Result> {
    return this.client.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT set_config('app.organization_id', ${scope.organizationId}, true)
      `;
      await transaction.$queryRaw`
        SELECT set_config('app.workspace_id', ${scope.workspaceId}, true)
      `;
      return work(createResearchRepositories(transaction));
    }, options);
  }
}
