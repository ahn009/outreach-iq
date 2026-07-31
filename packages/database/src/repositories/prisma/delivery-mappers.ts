import type {
  Delivery as PrismaDelivery,
  DeliveryAttempt as PrismaDeliveryAttempt,
  DeliveryComplianceProfile as PrismaDeliveryComplianceProfile,
  DeliveryEvent as PrismaDeliveryEvent,
  DeliveryMessage as PrismaDeliveryMessage,
  DeliveryOAuthState as PrismaDeliveryOAuthState,
  DeliveryOutboxEvent as PrismaDeliveryOutboxEvent,
  DeliveryWebhookEvent as PrismaDeliveryWebhookEvent,
  GlobalSuppression as PrismaGlobalSuppression,
  SenderIdentity as PrismaSenderIdentity,
  WorkspaceSuppression as PrismaWorkspaceSuppression,
} from "../../generated/prisma/client.js";
import {
  deliveryAttemptSchema,
  deliveryComplianceProfileSchema,
  deliveryEventSchema,
  deliveryMessageSchema,
  deliveryOAuthStateSchema,
  deliveryOutboxEventSchema,
  deliverySchema,
  deliveryWebhookEventSchema,
  globalSuppressionSchema,
  senderIdentitySchema,
  workspaceSuppressionSchema,
  type Delivery,
  type DeliveryAttempt,
  type DeliveryComplianceProfile,
  type DeliveryEvent,
  type DeliveryMessage,
  type DeliveryOAuthState,
  type DeliveryOutboxEvent,
  type DeliveryWebhookEvent,
  type GlobalSuppression,
  type SenderIdentity,
  type WorkspaceSuppression,
} from "../../domain/index.js";

export const toSenderIdentity = (
  record: PrismaSenderIdentity,
): SenderIdentity => senderIdentitySchema.parse(record);

export const toComplianceProfile = (
  record: PrismaDeliveryComplianceProfile,
): DeliveryComplianceProfile => deliveryComplianceProfileSchema.parse(record);

export const toGlobalSuppression = (
  record: PrismaGlobalSuppression,
): GlobalSuppression => globalSuppressionSchema.parse(record);

export const toWorkspaceSuppression = (
  record: PrismaWorkspaceSuppression,
): WorkspaceSuppression => workspaceSuppressionSchema.parse(record);

export const toDelivery = (record: PrismaDelivery): Delivery =>
  deliverySchema.parse(record);

export const toDeliveryMessage = (
  record: PrismaDeliveryMessage,
): DeliveryMessage => deliveryMessageSchema.parse(record);

export const toDeliveryEvent = (record: PrismaDeliveryEvent): DeliveryEvent =>
  deliveryEventSchema.parse(record);

export const toDeliveryAttempt = (
  record: PrismaDeliveryAttempt,
): DeliveryAttempt => deliveryAttemptSchema.parse(record);

export const toDeliveryOutboxEvent = (
  record: PrismaDeliveryOutboxEvent,
): DeliveryOutboxEvent => deliveryOutboxEventSchema.parse(record);

export const toDeliveryWebhookEvent = (
  record: PrismaDeliveryWebhookEvent,
): DeliveryWebhookEvent => deliveryWebhookEventSchema.parse(record);

export const toDeliveryOAuthState = (
  record: PrismaDeliveryOAuthState,
): DeliveryOAuthState => deliveryOAuthStateSchema.parse(record);
