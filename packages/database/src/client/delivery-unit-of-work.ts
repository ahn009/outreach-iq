import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import type { AiTenantScope } from "../domain/index.js";
import type { AiRepositories } from "../repositories/ai-contracts.js";
import type { DeliveryRepositories } from "../repositories/delivery-contracts.js";
import type { EmailDraftRepositories } from "../repositories/email-draft-contracts.js";
import type { LeadRepositories } from "../repositories/lead-contracts.js";
import { createAiRepositories } from "../repositories/prisma/ai-factory.js";
import { createDeliveryRepositories } from "../repositories/prisma/delivery-factory.js";
import { createEmailDraftRepositories } from "../repositories/prisma/email-draft-factory.js";
import { createLeadRepositories } from "../repositories/prisma/lead-factory.js";

export interface DeliveryTransactionOptions {
  readonly isolationLevel?: Prisma.TransactionIsolationLevel;
  readonly maxWait?: number;
  readonly timeout?: number;
}

export interface DeliveryTransactionRepositories {
  readonly ai: AiRepositories;
  readonly delivery: DeliveryRepositories;
  readonly emailDrafts: EmailDraftRepositories;
  readonly leads: LeadRepositories;
}

export type DeliveryTransactionWork<Result> = (
  repositories: DeliveryTransactionRepositories,
) => Promise<Result>;

export interface DeliveryUnitOfWork {
  execute<Result>(
    scope: AiTenantScope,
    work: DeliveryTransactionWork<Result>,
    options?: DeliveryTransactionOptions,
  ): Promise<Result>;
}

export class PrismaDeliveryUnitOfWork implements DeliveryUnitOfWork {
  public constructor(private readonly client: PrismaClient) {}

  public execute<Result>(
    scope: AiTenantScope,
    work: DeliveryTransactionWork<Result>,
    options: DeliveryTransactionOptions = {},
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
        delivery: createDeliveryRepositories(transaction),
        emailDrafts: createEmailDraftRepositories(transaction),
        leads: createLeadRepositories(transaction),
      });
    }, options);
  }
}
