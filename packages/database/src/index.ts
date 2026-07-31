export {
  connectDatabase,
  createDatabaseClient,
  disconnectDatabase,
  getDatabaseClient,
} from "./client/client-manager.js";
export {
  readDatabaseEnvironment,
  type DatabaseEnvironment,
} from "./client/database-environment.js";
export {
  PrismaUnitOfWork,
  type FoundationUnitOfWork,
  type TenantScope,
  type TransactionOptions,
  type TransactionWork,
} from "./client/unit-of-work.js";
export {
  PrismaLeadUnitOfWork,
  type LeadTransactionOptions,
  type LeadTransactionWork,
  type LeadUnitOfWork,
} from "./client/lead-unit-of-work.js";
export {
  PrismaResearchUnitOfWork,
  type ResearchTransactionOptions,
  type ResearchTransactionWork,
  type ResearchUnitOfWork,
} from "./client/research-unit-of-work.js";
export {
  PrismaAiUnitOfWork,
  type AiTransactionOptions,
  type AiTransactionWork,
  type AiUnitOfWork,
} from "./client/ai-unit-of-work.js";
export {
  PrismaEmailDraftUnitOfWork,
  type EmailDraftTransactionOptions,
  type EmailDraftTransactionRepositories,
  type EmailDraftTransactionWork,
  type EmailDraftUnitOfWork,
} from "./client/email-draft-unit-of-work.js";
export {
  PrismaDeliveryUnitOfWork,
  type DeliveryTransactionOptions,
  type DeliveryTransactionRepositories,
  type DeliveryTransactionWork,
  type DeliveryUnitOfWork,
} from "./client/delivery-unit-of-work.js";
export * from "./domain/index.js";
export { OptimisticConcurrencyError } from "./errors/optimistic-concurrency.js";
export { RecordNotFoundError } from "./errors/record-not-found.js";
export * from "./repositories/index.js";
export type { Prisma, PrismaClient } from "./generated/prisma/client.js";
