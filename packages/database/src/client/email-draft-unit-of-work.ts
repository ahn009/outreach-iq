import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import type { AiTenantScope } from "../domain/index.js";
import type { AiRepositories } from "../repositories/ai-contracts.js";
import type { EmailDraftRepositories } from "../repositories/email-draft-contracts.js";
import { createAiRepositories } from "../repositories/prisma/ai-factory.js";
import { createEmailDraftRepositories } from "../repositories/prisma/email-draft-factory.js";

export interface EmailDraftTransactionOptions {
  readonly isolationLevel?: Prisma.TransactionIsolationLevel;
  readonly maxWait?: number;
  readonly timeout?: number;
}

export interface EmailDraftTransactionRepositories {
  readonly ai: AiRepositories;
  readonly emailDrafts: EmailDraftRepositories;
}

export type EmailDraftTransactionWork<Result> = (
  repositories: EmailDraftTransactionRepositories,
) => Promise<Result>;

export interface EmailDraftUnitOfWork {
  execute<Result>(
    scope: AiTenantScope,
    work: EmailDraftTransactionWork<Result>,
    options?: EmailDraftTransactionOptions,
  ): Promise<Result>;
}

export class PrismaEmailDraftUnitOfWork implements EmailDraftUnitOfWork {
  public constructor(private readonly client: PrismaClient) {}

  public execute<Result>(
    scope: AiTenantScope,
    work: EmailDraftTransactionWork<Result>,
    options: EmailDraftTransactionOptions = {},
  ): Promise<Result> {
    return this.client.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT set_config('app.organization_id', ${scope.organizationId}, true)
      `;
      await transaction.$queryRaw`
        SELECT set_config('app.workspace_id', ${scope.workspaceId}, true)
      `;
      return work({
        ai: createAiRepositories(transaction),
        emailDrafts: createEmailDraftRepositories(transaction),
      });
    }, options);
  }
}
