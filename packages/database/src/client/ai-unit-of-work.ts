import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import type { AiTenantScope } from "../domain/index.js";
import type { AiRepositories } from "../repositories/ai-contracts.js";
import { createAiRepositories } from "../repositories/prisma/ai-factory.js";

export interface AiTransactionOptions {
  readonly isolationLevel?: Prisma.TransactionIsolationLevel;
  readonly maxWait?: number;
  readonly timeout?: number;
}

export type AiTransactionWork<Result> = (
  repositories: AiRepositories,
) => Promise<Result>;

export interface AiUnitOfWork {
  execute<Result>(
    scope: AiTenantScope,
    work: AiTransactionWork<Result>,
    options?: AiTransactionOptions,
  ): Promise<Result>;
}

export class PrismaAiUnitOfWork implements AiUnitOfWork {
  public constructor(private readonly client: PrismaClient) {}

  public execute<Result>(
    scope: AiTenantScope,
    work: AiTransactionWork<Result>,
    options: AiTransactionOptions = {},
  ): Promise<Result> {
    return this.client.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT set_config('app.organization_id', ${scope.organizationId}, true)
      `;
      await transaction.$queryRaw`
        SELECT set_config('app.workspace_id', ${scope.workspaceId}, true)
      `;
      return work(createAiRepositories(transaction));
    }, options);
  }
}
