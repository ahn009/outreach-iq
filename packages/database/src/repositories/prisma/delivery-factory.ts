import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { DeliveryRepositories } from "../delivery-contracts.js";
import {
  PrismaDeliveryAttemptRepository,
  PrismaDeliveryEventRepository,
  PrismaDeliveryMessageRepository,
  PrismaDeliveryRepository,
} from "./delivery-repository.js";
import {
  PrismaDeliveryOAuthStateRepository,
  PrismaDeliveryOutboxRepository,
  PrismaDeliveryWebhookRepository,
} from "./delivery-infrastructure-repository.js";
import {
  PrismaDeliveryComplianceRepository,
  PrismaSenderIdentityRepository,
} from "./sender-identity-repository.js";
import { PrismaSuppressionRepository } from "./suppression-repository.js";

type DatabaseClient = Prisma.TransactionClient | PrismaClient;

export const createDeliveryRepositories = (
  client: DatabaseClient,
): DeliveryRepositories => ({
  attempts: new PrismaDeliveryAttemptRepository(client),
  compliance: new PrismaDeliveryComplianceRepository(client),
  deliveries: new PrismaDeliveryRepository(client),
  events: new PrismaDeliveryEventRepository(client),
  messages: new PrismaDeliveryMessageRepository(client),
  oauthStates: new PrismaDeliveryOAuthStateRepository(client),
  outbox: new PrismaDeliveryOutboxRepository(client),
  senderIdentities: new PrismaSenderIdentityRepository(client),
  suppressions: new PrismaSuppressionRepository(client),
  webhooks: new PrismaDeliveryWebhookRepository(client),
});
