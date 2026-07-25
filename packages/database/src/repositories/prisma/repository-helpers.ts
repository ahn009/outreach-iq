import { Prisma } from "../../generated/prisma/client.js";
import { OptimisticConcurrencyError } from "../../errors/optimistic-concurrency.js";

export const toPrismaJson = (
  value: Prisma.JsonValue,
): Prisma.InputJsonValue | typeof Prisma.JsonNull =>
  value === null ? Prisma.JsonNull : value;

export const assertVersionedWrite = (
  count: number,
  entityName: string,
  entityId: string,
): void => {
  if (count === 0) {
    throw new OptimisticConcurrencyError(entityName, entityId);
  }
};
