import { z } from "zod";

import {
  aiImmutableRecordSchema,
  aiJsonObjectSchema,
  aiMutableRecordSchema,
  aiSha256Schema,
  aiTenantScopeSchema,
} from "./ai-common.js";

export const emailProviderSchema = z.enum([
  "gmail",
  "smtp",
  "microsoft_graph",
  "amazon_ses",
  "resend",
  "sendgrid",
  "mailgun",
]);

export const senderIdentityStatusSchema = z.enum([
  "active",
  "inactive",
  "needs_reauthorization",
  "suspended",
]);

export const deliveryStatusSchema = z.enum([
  "pending",
  "queued",
  "sending",
  "sent",
  "delivered",
  "opened",
  "clicked",
  "deferred",
  "bounced",
  "complained",
  "unsubscribed",
  "failed",
  "cancelled",
]);

export const deliveryScheduleModeSchema = z.enum([
  "immediate",
  "scheduled",
  "business_hours",
]);

export const deliveryAttemptStatusSchema = z.enum([
  "started",
  "succeeded",
  "retryable_failure",
  "permanent_failure",
  "ambiguous",
]);

export const deliveryOutboxStatusSchema = z.enum([
  "pending",
  "publishing",
  "published",
  "failed",
  "dead_letter",
]);

export const suppressionReasonSchema = z.enum([
  "manual",
  "bounce",
  "complaint",
  "unsubscribe",
]);

export const deliveryWebhookStatusSchema = z.enum([
  "received",
  "processing",
  "processed",
  "ignored",
  "failed",
]);

const emailSchema = z
  .email()
  .max(320)
  .transform((value) => value.toLowerCase());
const nullableBoundedText = (maximum: number) =>
  z.string().trim().max(maximum).nullable();

export const encryptedSecretSchema = z
  .object({
    authTag: z.string().min(16).max(32),
    ciphertext: z.string().min(1),
    iv: z.string().min(16).max(32),
    keyVersion: z.number().int().positive(),
  })
  .strict();

export const senderIdentitySchema = aiMutableRecordSchema.extend({
  createdByUserId: z.uuid().nullable(),
  credentialKeyVersion: z.number().int().positive().nullable(),
  dailyQuota: z.number().int().positive(),
  displayName: z.string().trim().min(1).max(255),
  email: z.email().max(320),
  encryptedRefreshToken: z.string().min(1).nullable(),
  hourlyQuota: z.number().int().positive(),
  normalizedEmail: emailSchema,
  oauthScopes: z.array(z.string().trim().min(1).max(255)),
  oauthSubject: nullableBoundedText(255),
  provider: emailProviderSchema,
  refreshTokenAuthTag: nullableBoundedText(32),
  refreshTokenIv: nullableBoundedText(32),
  signature: nullableBoundedText(20_000),
  status: senderIdentityStatusSchema,
  timezone: z.string().trim().min(1).max(100),
});

export const deliveryComplianceProfileSchema = aiTenantScopeSchema.extend({
  companyName: z.string().trim().min(1).max(255),
  createdAt: z.coerce.date(),
  id: z.uuid(),
  isEnabled: z.boolean(),
  postalAddress: z.string().trim().min(1).max(2_000),
  unsubscribeText: z.string().trim().min(1).max(500),
  updatedAt: z.coerce.date(),
  version: z.number().int().positive(),
});

export const globalSuppressionSchema = z.object({
  createdAt: z.coerce.date(),
  emailHash: aiSha256Schema,
  id: z.uuid(),
  reason: suppressionReasonSchema,
  source: z.string().trim().min(1).max(100),
  sourceReference: nullableBoundedText(255),
});

export const workspaceSuppressionSchema = aiMutableRecordSchema.extend({
  emailHash: aiSha256Schema,
  isActive: z.boolean(),
  normalizedEmail: emailSchema,
  notes: nullableBoundedText(4_000),
  reason: suppressionReasonSchema,
  source: z.string().trim().min(1).max(100),
  sourceReference: nullableBoundedText(255),
});

export const deliverySchema = aiTenantScopeSchema.extend({
  attemptCount: z.number().int().nonnegative(),
  cancelledAt: z.coerce.date().nullable(),
  contactId: z.uuid(),
  correlationId: z.uuid(),
  createdAt: z.coerce.date(),
  createdByUserId: z.uuid().nullable(),
  draftId: z.uuid(),
  draftVersionId: z.uuid(),
  id: z.uuid(),
  idempotencyKey: z.string().trim().min(1).max(200),
  lastFailureCode: nullableBoundedText(100),
  lastFailureReason: nullableBoundedText(4_000),
  provider: emailProviderSchema,
  providerMessageId: nullableBoundedText(255),
  providerThreadId: nullableBoundedText(255),
  requestHash: aiSha256Schema,
  scheduledFor: z.coerce.date(),
  scheduleMode: deliveryScheduleModeSchema,
  schedulePolicy: aiJsonObjectSchema,
  scheduleTimezone: z.string().trim().min(1).max(100),
  senderIdentityId: z.uuid(),
  status: deliveryStatusSchema,
  updatedAt: z.coerce.date(),
  version: z.number().int().positive(),
});

export const deliveryMessageSchema = aiImmutableRecordSchema.extend({
  bodyHtml: z.string().min(1).max(500_000),
  bodyText: z.string().min(1).max(250_000),
  contentHash: aiSha256Schema,
  deliveryId: z.uuid(),
  recipientEmail: z.email().max(320),
  recipientName: nullableBoundedText(301),
  stableMessageId: z.string().trim().min(3).max(255),
  subject: z.string().trim().min(1).max(998),
  unsubscribeTokenHash: aiSha256Schema,
  unsubscribeUrl: z.url(),
});

export const deliveryEventSchema = aiImmutableRecordSchema
  .omit({ createdAt: true })
  .extend({
    actorUserId: z.uuid().nullable(),
    createdAt: z.coerce.date(),
    deliveryId: z.uuid(),
    fromStatus: deliveryStatusSchema.nullable(),
    metadata: aiJsonObjectSchema,
    occurredAt: z.coerce.date(),
    reason: nullableBoundedText(4_000),
    reasonCode: nullableBoundedText(100),
    toStatus: deliveryStatusSchema,
  });

export const deliveryAttemptSchema = aiImmutableRecordSchema.extend({
  attemptNumber: z.number().int().positive(),
  deliveryId: z.uuid(),
  failureCode: nullableBoundedText(100),
  failureReason: nullableBoundedText(4_000),
  finishedAt: z.coerce.date().nullable(),
  latencyMs: z.number().int().nonnegative().nullable(),
  provider: emailProviderSchema,
  providerMessageId: nullableBoundedText(255),
  providerResponse: aiJsonObjectSchema.nullable(),
  providerThreadId: nullableBoundedText(255),
  retryable: z.boolean(),
  sequence: z.number().int().positive(),
  startedAt: z.coerce.date(),
  status: deliveryAttemptStatusSchema,
});

export const deliveryOutboxEventSchema = aiTenantScopeSchema.extend({
  attemptCount: z.number().int().nonnegative(),
  availableAt: z.coerce.date(),
  createdAt: z.coerce.date(),
  deliveryId: z.uuid(),
  eventType: z.string().trim().min(1).max(100),
  id: z.uuid(),
  lastFailureReason: nullableBoundedText(4_000),
  payload: aiJsonObjectSchema,
  publishedAt: z.coerce.date().nullable(),
  status: deliveryOutboxStatusSchema,
  updatedAt: z.coerce.date(),
});

export const deliveryWebhookEventSchema = aiTenantScopeSchema.extend({
  createdAt: z.coerce.date(),
  deliveryId: z.uuid().nullable(),
  eventType: z.string().trim().min(1).max(100),
  failureReason: nullableBoundedText(4_000),
  id: z.uuid(),
  occurredAt: z.coerce.date(),
  payload: aiJsonObjectSchema,
  processedAt: z.coerce.date().nullable(),
  provider: emailProviderSchema,
  providerEventId: z.string().trim().min(1).max(255),
  providerMessageId: nullableBoundedText(255),
  status: deliveryWebhookStatusSchema,
  updatedAt: z.coerce.date(),
});

export const deliveryOAuthStateSchema = aiTenantScopeSchema.extend({
  codeVerifierAuthTag: z.string().min(16).max(32),
  codeVerifierIv: z.string().min(16).max(32),
  consumedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  credentialKeyVersion: z.number().int().positive(),
  encryptedCodeVerifier: z.string().min(1),
  expiresAt: z.coerce.date(),
  id: z.uuid(),
  redirectUri: z.url(),
  returnPath: z.string().startsWith("/").max(500),
  senderIdentityId: z.uuid(),
  stateHash: aiSha256Schema,
  userId: z.uuid(),
});

export const deliveryListQuerySchema = z.object({
  contactId: z.uuid().optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
  senderIdentityId: z.uuid().optional(),
  status: deliveryStatusSchema.optional(),
});

export type EmailProvider = z.output<typeof emailProviderSchema>;
export type SenderIdentityStatus = z.output<typeof senderIdentityStatusSchema>;
export type DeliveryStatus = z.output<typeof deliveryStatusSchema>;
export type DeliveryScheduleMode = z.output<typeof deliveryScheduleModeSchema>;
export type DeliveryAttemptStatus = z.output<
  typeof deliveryAttemptStatusSchema
>;
export type DeliveryOutboxStatus = z.output<typeof deliveryOutboxStatusSchema>;
export type SuppressionReason = z.output<typeof suppressionReasonSchema>;
export type DeliveryWebhookStatus = z.output<
  typeof deliveryWebhookStatusSchema
>;
export type EncryptedSecret = z.output<typeof encryptedSecretSchema>;
export type SenderIdentity = z.output<typeof senderIdentitySchema>;
export type DeliveryComplianceProfile = z.output<
  typeof deliveryComplianceProfileSchema
>;
export type GlobalSuppression = z.output<typeof globalSuppressionSchema>;
export type WorkspaceSuppression = z.output<typeof workspaceSuppressionSchema>;
export type Delivery = z.output<typeof deliverySchema>;
export type DeliveryMessage = z.output<typeof deliveryMessageSchema>;
export type DeliveryEvent = z.output<typeof deliveryEventSchema>;
export type DeliveryAttempt = z.output<typeof deliveryAttemptSchema>;
export type DeliveryOutboxEvent = z.output<typeof deliveryOutboxEventSchema>;
export type DeliveryWebhookEvent = z.output<typeof deliveryWebhookEventSchema>;
export type DeliveryOAuthState = z.output<typeof deliveryOAuthStateSchema>;
export type DeliveryListQuery = z.output<typeof deliveryListQuerySchema>;
