import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import type { FoundationRepositories } from "../repositories/contracts.js";
import { createFoundationRepositories } from "../repositories/prisma/factory.js";

export interface TransactionOptions {
  readonly isolationLevel?: Prisma.TransactionIsolationLevel;
  readonly maxWait?: number;
  readonly timeout?: number;
}

export type TransactionWork<Result> = (
  repositories: FoundationRepositories,
) => Promise<Result>;

export class PrismaUnitOfWork {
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
}
