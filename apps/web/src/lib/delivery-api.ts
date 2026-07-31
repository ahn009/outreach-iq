import { pageMetaSchema, type PageMeta } from "@outreach-iq/shared-types";
import { z } from "zod";

const deliveryStatusSchema = z.enum([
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

const providerSchema = z.enum([
  "gmail",
  "smtp",
  "microsoft_graph",
  "amazon_ses",
  "resend",
  "sendgrid",
  "mailgun",
]);

const deliverySchema = z.object({
  attemptCount: z.number().int(),
  cancelledAt: z.string().nullable(),
  contactId: z.uuid(),
  correlationId: z.uuid(),
  createdAt: z.string(),
  createdByUserId: z.uuid().nullable(),
  draftId: z.uuid(),
  draftVersionId: z.uuid(),
  id: z.uuid(),
  idempotencyKey: z.string(),
  lastFailureCode: z.string().nullable(),
  lastFailureReason: z.string().nullable(),
  organizationId: z.uuid(),
  provider: providerSchema,
  providerMessageId: z.string().nullable(),
  providerThreadId: z.string().nullable(),
  requestHash: z.string(),
  scheduledFor: z.string(),
  scheduleMode: z.enum(["immediate", "scheduled", "business_hours"]),
  schedulePolicy: z.record(z.string(), z.unknown()),
  scheduleTimezone: z.string(),
  senderIdentityId: z.uuid(),
  status: deliveryStatusSchema,
  updatedAt: z.string(),
  version: z.number().int(),
  workspaceId: z.uuid(),
});

const deliveryEventSchema = z.object({
  actorUserId: z.uuid().nullable(),
  createdAt: z.string(),
  deliveryId: z.uuid(),
  fromStatus: deliveryStatusSchema.nullable(),
  id: z.uuid(),
  metadata: z.record(z.string(), z.unknown()),
  occurredAt: z.string(),
  organizationId: z.uuid(),
  reason: z.string().nullable(),
  reasonCode: z.string().nullable(),
  toStatus: deliveryStatusSchema,
  workspaceId: z.uuid(),
});

const deliveryAttemptSchema = z.object({
  attemptNumber: z.number().int(),
  createdAt: z.string(),
  deliveryId: z.uuid(),
  failureCode: z.string().nullable(),
  failureReason: z.string().nullable(),
  finishedAt: z.string().nullable(),
  id: z.uuid(),
  latencyMs: z.number().int().nullable(),
  organizationId: z.uuid(),
  provider: providerSchema,
  providerMessageId: z.string().nullable(),
  providerResponse: z.record(z.string(), z.unknown()).nullable(),
  providerThreadId: z.string().nullable(),
  retryable: z.boolean(),
  sequence: z.number().int(),
  startedAt: z.string(),
  status: z.enum([
    "started",
    "succeeded",
    "retryable_failure",
    "permanent_failure",
    "ambiguous",
  ]),
  workspaceId: z.uuid(),
});

const deliveryMessageSchema = z.object({
  bodyHtml: z.string(),
  bodyText: z.string(),
  contentHash: z.string(),
  createdAt: z.string(),
  deliveryId: z.uuid(),
  id: z.uuid(),
  recipientEmail: z.email(),
  recipientName: z.string().nullable(),
  stableMessageId: z.string(),
  subject: z.string(),
});

const deliveryDetailSchema = deliverySchema.extend({
  attempts: z.array(deliveryAttemptSchema),
  events: z.array(deliveryEventSchema),
  message: deliveryMessageSchema.nullable(),
});

const senderIdentitySchema = z.object({
  connected: z.boolean(),
  createdAt: z.string(),
  dailyQuota: z.number().int(),
  displayName: z.string(),
  email: z.email(),
  hourlyQuota: z.number().int(),
  id: z.uuid(),
  provider: providerSchema,
  signature: z.string().nullable(),
  status: z.enum(["active", "inactive", "needs_reauthorization", "suspended"]),
  timezone: z.string(),
  updatedAt: z.string(),
  version: z.number().int(),
});

const complianceSchema = z
  .object({
    companyName: z.string(),
    createdAt: z.string(),
    id: z.uuid(),
    isEnabled: z.boolean(),
    organizationId: z.uuid(),
    postalAddress: z.string(),
    unsubscribeText: z.string(),
    updatedAt: z.string(),
    version: z.number().int(),
    workspaceId: z.uuid(),
  })
  .nullable();

const suppressionSchema = z.object({
  createdAt: z.string(),
  id: z.uuid(),
  isActive: z.boolean(),
  normalizedEmail: z.email(),
  notes: z.string().nullable(),
  reason: z.enum(["manual", "bounce", "complaint", "unsubscribe"]),
  source: z.string(),
  sourceReference: z.string().nullable(),
  updatedAt: z.string(),
  version: z.number().int(),
});

const webhookSchema = z.object({
  createdAt: z.string(),
  deliveryId: z.uuid().nullable(),
  eventType: z.string(),
  failureReason: z.string().nullable(),
  id: z.uuid(),
  occurredAt: z.string(),
  organizationId: z.uuid(),
  payload: z.record(z.string(), z.unknown()),
  processedAt: z.string().nullable(),
  provider: providerSchema,
  providerEventId: z.string(),
  providerMessageId: z.string().nullable(),
  status: z.enum(["received", "processing", "processed", "ignored", "failed"]),
  updatedAt: z.string(),
  workspaceId: z.uuid(),
});

const queueStatusSchema = z.object({
  available: z.boolean(),
  queues: z.array(
    z.object({
      counts: z.record(z.string(), z.number()),
      jobs: z.array(
        z.object({
          attemptsMade: z.number().int(),
          deliveryId: z.string().nullable(),
          failedReason: z.string().nullable(),
          id: z.string().nullable(),
          name: z.string(),
          processedOn: z.number().nullable(),
          timestamp: z.number(),
        }),
      ),
      name: z.string(),
    }),
  ),
});

const providerStatusSchema = z.array(
  z.object({
    configured: z.boolean(),
    provider: providerSchema,
    supportsDeliveryEvents: z.boolean(),
    supportsSending: z.boolean(),
  }),
);

const errorEnvelopeSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

const baseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

const request = async <Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  init: RequestInit = {},
): Promise<z.output<Schema>> => {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init.body === undefined
        ? {}
        : { "content-type": "application/json" }),
      ...init.headers,
    },
  });
  const payload: unknown =
    response.status === 204 ? null : await response.json();
  if (!response.ok) {
    const parsed = errorEnvelopeSchema.safeParse(payload);
    throw new Error(
      parsed.success
        ? parsed.data.error.message
        : "The delivery request failed.",
    );
  }
  return schema.parse(payload);
};

const itemEnvelope = <Schema extends z.ZodType>(schema: Schema) =>
  z.object({ data: schema });

export type DeliveryView = z.output<typeof deliverySchema>;
export type DeliveryDetailView = z.output<typeof deliveryDetailSchema>;
export type DeliveryStatus = z.output<typeof deliveryStatusSchema>;
export type SenderIdentityView = z.output<typeof senderIdentitySchema>;
export type ComplianceView = z.output<typeof complianceSchema>;
export type SuppressionView = z.output<typeof suppressionSchema>;
export type WebhookView = z.output<typeof webhookSchema>;
export type QueueStatusView = z.output<typeof queueStatusSchema>;
export type ProviderStatusView = z.output<typeof providerStatusSchema>;

export interface DeliveryPage {
  readonly items: readonly DeliveryView[];
  readonly meta: PageMeta;
}

export const deliveryApi = {
  addSuppression: async (
    email: string,
    notes: string | null,
  ): Promise<SuppressionView> =>
    (
      await request("/suppressions", itemEnvelope(suppressionSchema), {
        body: JSON.stringify({ email, notes, reason: "manual" }),
        method: "POST",
      })
    ).data,
  cancel: async (id: string, expectedVersion: number): Promise<DeliveryView> =>
    (
      await request("/deliveries/cancel", itemEnvelope(deliverySchema), {
        body: JSON.stringify({ expectedVersion, id }),
        method: "POST",
      })
    ).data,
  connectGmail: async (
    id: string,
  ): Promise<{ readonly authorizationUrl: string }> =>
    (
      await request(
        `/sender-identities/${encodeURIComponent(id)}/gmail/oauth`,
        itemEnvelope(z.object({ authorizationUrl: z.url() })),
        {
          body: JSON.stringify({ returnPath: "/sender-identities" }),
          method: "POST",
        },
      )
    ).data,
  createSender: async (input: {
    readonly dailyQuota: number;
    readonly displayName: string;
    readonly email: string;
    readonly hourlyQuota: number;
    readonly signature: string | null;
    readonly timezone: string;
  }): Promise<SenderIdentityView> =>
    (
      await request("/sender-identities", itemEnvelope(senderIdentitySchema), {
        body: JSON.stringify({ ...input, provider: "gmail" }),
        method: "POST",
      })
    ).data,
  get: async (id: string): Promise<DeliveryDetailView> =>
    (
      await request(
        `/deliveries/${encodeURIComponent(id)}`,
        itemEnvelope(deliveryDetailSchema),
      )
    ).data,
  getCompliance: async (): Promise<ComplianceView> =>
    (
      await request(
        "/delivery-settings/compliance",
        itemEnvelope(complianceSchema),
      )
    ).data,
  list: async (page = 1, status?: DeliveryStatus): Promise<DeliveryPage> => {
    const query = new URLSearchParams({
      page: String(page),
      pageSize: "25",
      ...(status === undefined ? {} : { status }),
    });
    const result = await request(
      `/deliveries?${query.toString()}`,
      z.object({ data: z.array(deliverySchema), meta: pageMetaSchema }),
    );
    return { items: result.data, meta: result.meta };
  },
  listSenders: async (): Promise<readonly SenderIdentityView[]> =>
    (
      await request(
        "/sender-identities",
        itemEnvelope(z.array(senderIdentitySchema)),
      )
    ).data,
  listSuppressions: async (): Promise<readonly SuppressionView[]> =>
    (await request("/suppressions", itemEnvelope(z.array(suppressionSchema))))
      .data,
  listWebhooks: async (): Promise<readonly WebhookView[]> =>
    (
      await request(
        "/delivery-webhooks?limit=50",
        itemEnvelope(z.array(webhookSchema)),
      )
    ).data,
  providerStatus: async (): Promise<ProviderStatusView> =>
    (
      await request(
        "/delivery-providers/status",
        itemEnvelope(providerStatusSchema),
      )
    ).data,
  queueStatus: async (): Promise<QueueStatusView> =>
    (await request("/delivery-queues/status", itemEnvelope(queueStatusSchema)))
      .data,
  removeSuppression: async (
    id: string,
    expectedVersion: number,
  ): Promise<void> => {
    await request(`/suppressions/${encodeURIComponent(id)}`, z.null(), {
      body: JSON.stringify({ expectedVersion }),
      method: "DELETE",
    });
  },
  send: async (input: {
    readonly draftId: string;
    readonly idempotencyKey: string;
    readonly senderIdentityId: string;
    readonly timezone: string;
  }): Promise<DeliveryView> =>
    (
      await request("/deliveries/send", itemEnvelope(deliverySchema), {
        body: JSON.stringify({ ...input, mode: "immediate" }),
        method: "POST",
      })
    ).data,
  schedule: async (input: {
    readonly draftId: string;
    readonly idempotencyKey: string;
    readonly requestedFor: string;
    readonly senderIdentityId: string;
    readonly timezone: string;
  }): Promise<DeliveryView> =>
    (
      await request("/deliveries/schedule", itemEnvelope(deliverySchema), {
        body: JSON.stringify({ ...input, mode: "scheduled" }),
        method: "POST",
      })
    ).data,
  upsertCompliance: async (input: {
    readonly companyName: string;
    readonly expectedVersion: number | null;
    readonly isEnabled: boolean;
    readonly postalAddress: string;
    readonly unsubscribeText: string;
  }): Promise<Exclude<ComplianceView, null>> =>
    (
      await request(
        "/delivery-settings/compliance",
        itemEnvelope(complianceSchema.unwrap()),
        {
          body: JSON.stringify(input),
          method: "PUT",
        },
      )
    ).data,
};
