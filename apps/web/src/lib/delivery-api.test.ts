import { afterEach, describe, expect, it, vi } from "vitest";

import { deliveryApi } from "./delivery-api";

const id = "70000000-0000-4000-8000-000000000001";
const otherId = "70000000-0000-4000-8000-000000000002";
const timestamp = "2026-07-31T00:00:00.000Z";
const delivery = {
  attemptCount: 0,
  cancelledAt: null,
  contactId: otherId,
  correlationId: otherId,
  createdAt: timestamp,
  createdByUserId: otherId,
  draftId: otherId,
  draftVersionId: otherId,
  id,
  idempotencyKey: "request-0001",
  lastFailureCode: null,
  lastFailureReason: null,
  organizationId: otherId,
  provider: "gmail",
  providerMessageId: null,
  providerThreadId: null,
  requestHash: "a".repeat(64),
  scheduledFor: timestamp,
  scheduleMode: "immediate",
  schedulePolicy: {},
  scheduleTimezone: "UTC",
  senderIdentityId: otherId,
  status: "pending",
  updatedAt: timestamp,
  version: 1,
  workspaceId: otherId,
};
const sender = {
  connected: false,
  createdAt: timestamp,
  dailyQuota: 100,
  displayName: "Sender",
  email: "sender@example.test",
  hourlyQuota: 20,
  id,
  provider: "gmail",
  signature: null,
  status: "inactive",
  timezone: "UTC",
  updatedAt: timestamp,
  version: 1,
};
const suppression = {
  createdAt: timestamp,
  id,
  isActive: true,
  normalizedEmail: "recipient@example.test",
  notes: null,
  reason: "manual",
  source: "manual",
  sourceReference: null,
  updatedAt: timestamp,
  version: 1,
};

afterEach(() => vi.unstubAllGlobals());

describe("delivery API client", () => {
  it("validates delivery, settings, queue, and webhook responses", async () => {
    const fetchMock = vi.fn(
      (input: string | URL | Request, init?: RequestInit) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        const method = init?.method ?? "GET";
        if (method === "DELETE") {
          return Promise.resolve(new Response(null, { status: 204 }));
        }
        let data: unknown = delivery;
        if (url.includes("/deliveries?")) {
          return Promise.resolve(
            Response.json({
              data: [delivery],
              meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
            }),
          );
        }
        if (url.endsWith(`/deliveries/${id}`)) {
          data = {
            ...delivery,
            attempts: [],
            events: [],
            message: {
              bodyHtml: "<p>Hello</p>",
              bodyText: "Hello",
              contentHash: "b".repeat(64),
              createdAt: timestamp,
              deliveryId: id,
              id: otherId,
              recipientEmail: "recipient@example.test",
              recipientName: "Recipient",
              stableMessageId: `<${id}@example.test>`,
              subject: "Hello",
            },
          };
        } else if (url.endsWith("/sender-identities")) {
          data = method === "GET" ? [sender] : sender;
        } else if (url.includes("/gmail/oauth")) {
          data = {
            authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth",
          };
        } else if (url.endsWith("/delivery-settings/compliance")) {
          data = {
            companyName: "Example",
            createdAt: timestamp,
            id,
            isEnabled: true,
            organizationId: otherId,
            postalAddress: "1 Example Street",
            unsubscribeText: "You may unsubscribe.",
            updatedAt: timestamp,
            version: 1,
            workspaceId: otherId,
          };
        } else if (url.endsWith("/suppressions")) {
          data = method === "GET" ? [suppression] : suppression;
        } else if (url.includes("/delivery-webhooks")) {
          data = [
            {
              createdAt: timestamp,
              deliveryId: null,
              eventType: "mailbox_history",
              failureReason: null,
              id,
              occurredAt: timestamp,
              organizationId: otherId,
              payload: {},
              processedAt: timestamp,
              provider: "gmail",
              providerEventId: "provider-event",
              providerMessageId: null,
              status: "ignored",
              updatedAt: timestamp,
              workspaceId: otherId,
            },
          ];
        } else if (url.endsWith("/delivery-providers/status")) {
          data = [
            {
              configured: true,
              provider: "gmail",
              supportsDeliveryEvents: false,
              supportsSending: true,
            },
          ];
        } else if (url.endsWith("/delivery-queues/status")) {
          data = {
            available: true,
            queues: [
              {
                counts: { failed: 0, waiting: 1 },
                jobs: [
                  {
                    attemptsMade: 0,
                    deliveryId: id,
                    failedReason: null,
                    id,
                    name: "deliver",
                    processedOn: null,
                    timestamp: Date.parse(timestamp),
                  },
                ],
                name: "sending-delivery-v1",
              },
            ],
          };
        }
        return Promise.resolve(Response.json({ data }));
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(deliveryApi.list()).resolves.toMatchObject({
      items: [expect.objectContaining({ id })],
    });
    await expect(deliveryApi.get(id)).resolves.toMatchObject({
      message: { subject: "Hello" },
    });
    await expect(deliveryApi.listSenders()).resolves.toHaveLength(1);
    await expect(
      deliveryApi.createSender({
        dailyQuota: 100,
        displayName: "Sender",
        email: "sender@example.test",
        hourlyQuota: 20,
        signature: null,
        timezone: "UTC",
      }),
    ).resolves.toMatchObject({ id });
    const authorization = await deliveryApi.connectGmail(id);
    expect(authorization.authorizationUrl).toContain("accounts.google.com");
    await expect(deliveryApi.getCompliance()).resolves.toMatchObject({
      companyName: "Example",
    });
    await expect(
      deliveryApi.upsertCompliance({
        companyName: "Example",
        expectedVersion: 1,
        isEnabled: true,
        postalAddress: "1 Example Street",
        unsubscribeText: "You may unsubscribe.",
      }),
    ).resolves.toMatchObject({ id });
    await expect(deliveryApi.listSuppressions()).resolves.toHaveLength(1);
    await expect(
      deliveryApi.addSuppression("recipient@example.test", null),
    ).resolves.toMatchObject({ id });
    await expect(deliveryApi.listWebhooks()).resolves.toHaveLength(1);
    await expect(deliveryApi.providerStatus()).resolves.toHaveLength(1);
    await expect(deliveryApi.queueStatus()).resolves.toMatchObject({
      available: true,
    });
    await expect(
      deliveryApi.send({
        draftId: otherId,
        idempotencyKey: "request-0001",
        senderIdentityId: id,
        timezone: "UTC",
      }),
    ).resolves.toMatchObject({ id });
    await expect(
      deliveryApi.schedule({
        draftId: otherId,
        idempotencyKey: "request-0002",
        requestedFor: timestamp,
        senderIdentityId: id,
        timezone: "UTC",
      }),
    ).resolves.toMatchObject({ id });
    await expect(deliveryApi.cancel(id, 1)).resolves.toMatchObject({ id });
    await expect(deliveryApi.removeSuppression(id, 1)).resolves.toBeUndefined();

    expect(
      fetchMock.mock.calls.some(
        ([, init]) =>
          typeof init?.body === "string" &&
          init.body.includes('"idempotencyKey"'),
      ),
    ).toBe(true);
  });

  it("surfaces safe API errors and rejects malformed responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json(
          {
            error: {
              code: "DELIVERY_RECIPIENT_SUPPRESSED",
              message: "The recipient is suppressed.",
            },
          },
          { status: 422 },
        ),
      ),
    );
    await expect(deliveryApi.list()).rejects.toThrow(
      "The recipient is suppressed.",
    );

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ data: { id: "invalid" } })),
    );
    await expect(deliveryApi.get(id)).rejects.toThrow();
  });
});
