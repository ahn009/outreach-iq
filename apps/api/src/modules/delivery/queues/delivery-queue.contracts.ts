import { z } from "zod";

export const DELIVERY_QUEUE_SCHEMA_VERSION = 1 as const;

const baseDeliveryJobSchema = z
  .object({
    correlationId: z.uuid(),
    deliveryId: z.uuid(),
    organizationId: z.uuid(),
    outboxEventId: z.uuid(),
    schemaVersion: z.literal(DELIVERY_QUEUE_SCHEMA_VERSION),
    workspaceId: z.uuid(),
  })
  .strict();

export const deliveryJobSchema = baseDeliveryJobSchema.extend({
  operation: z.enum(["deliver", "cancel"]),
  scheduledFor: z.coerce.date().optional(),
});

export const retryJobSchema = baseDeliveryJobSchema.extend({
  operation: z.literal("retry"),
  retryReason: z.string().trim().min(1).max(100),
});

export const webhookJobSchema = z
  .object({
    correlationId: z.uuid(),
    organizationId: z.uuid(),
    outboxEventId: z.uuid(),
    webhookEventId: z.uuid(),
    schemaVersion: z.literal(DELIVERY_QUEUE_SCHEMA_VERSION),
    workspaceId: z.uuid(),
  })
  .strict();

export const deliveryQueuePayloadSchema = z
  .object({
    correlationId: z.uuid(),
    deliveryId: z.uuid(),
    organizationId: z.uuid(),
    schemaVersion: z.literal(DELIVERY_QUEUE_SCHEMA_VERSION),
    scheduledFor: z.iso.datetime().optional(),
    workspaceId: z.uuid(),
  })
  .strict();

export type DeliveryJob = z.output<typeof deliveryJobSchema>;
export type RetryJob = z.output<typeof retryJobSchema>;
export type WebhookJob = z.output<typeof webhookJobSchema>;
export type DeliveryQueuePayload = z.output<typeof deliveryQueuePayloadSchema>;
