import express, { type RequestHandler } from "express";
import pino from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthenticatedRequestContext } from "../src/modules/authentication/authentication.types.js";
import {
  DeliveryController,
  DeliveryWebhookController,
} from "../src/modules/delivery/delivery.controller.js";
import type { DeliveryOperationsService } from "../src/modules/delivery/delivery-operations.service.js";
import { createDeliveryRouter } from "../src/modules/delivery/delivery.routes.js";
import type { DeliveryService } from "../src/modules/delivery/delivery.service.js";
import type { DeliverySettingsService } from "../src/modules/delivery/delivery-settings.service.js";
import type { UnsubscribeService } from "../src/modules/delivery/unsubscribe.service.js";
import type { DeliveryWebhookService } from "../src/modules/delivery/webhook.service.js";
import { errorHandler } from "../src/shared/http/error-handler.js";

const id = "70000000-0000-4000-8000-000000000001";
const authentication = {
  correlationId: id,
  membership: { id },
  organization: { id },
  requestId: id,
  role: {
    permissions: [
      "deliveries.read",
      "deliveries.send",
      "deliveries.manage",
      "delivery_settings.manage",
    ],
  },
  session: { expiresAt: "2026-08-01T00:00:00.000Z", id },
  user: { id },
  workspace: { id },
} as unknown as AuthenticatedRequestContext;

const deliveries = {
  cancel: vi.fn().mockResolvedValue({ id, status: "cancelled" }),
  findById: vi.fn().mockResolvedValue(null),
  list: vi.fn().mockResolvedValue({
    items: [],
    page: 1,
    pageSize: 25,
    total: 0,
    totalPages: 0,
  }),
  plan: vi.fn().mockResolvedValue({ id, status: "pending" }),
};
const settings = {
  addSuppression: vi.fn().mockResolvedValue({ id }),
  createSender: vi.fn().mockResolvedValue({ id }),
  deleteSender: vi.fn().mockResolvedValue(undefined),
  getCompliance: vi.fn().mockResolvedValue(null),
  listSenders: vi.fn().mockResolvedValue([]),
  listSuppressions: vi.fn().mockResolvedValue([]),
  listWebhookEvents: vi.fn().mockResolvedValue([]),
  removeSuppression: vi.fn().mockResolvedValue(undefined),
  updateSender: vi.fn().mockResolvedValue({ id }),
  upsertCompliance: vi.fn().mockResolvedValue({ id }),
};
const operations = {
  status: vi.fn().mockResolvedValue({ available: false, queues: [] }),
};
const oauth = {
  completeAuthorization: vi.fn().mockResolvedValue({
    returnPath: "/sender-identities",
    senderIdentity: { id },
  }),
  createAuthorizationUrl: vi.fn().mockResolvedValue({
    authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth",
  }),
};
const webhook = {
  receiveGmail: vi.fn().mockResolvedValue({ accepted: true, persisted: true }),
};
const unsubscribe = {
  unsubscribe: vi.fn().mockResolvedValue({ accepted: true, changed: true }),
};

describe("delivery routes", () => {
  const controller = new DeliveryController(
    deliveries as unknown as DeliveryService,
    settings as unknown as DeliverySettingsService,
    oauth,
    true,
    operations as unknown as DeliveryOperationsService,
  );
  const webhookController = new DeliveryWebhookController(
    webhook as unknown as DeliveryWebhookService,
    unsubscribe as unknown as UnsubscribeService,
  );
  const authenticate = vi.fn<RequestHandler>((incoming, _response, next) => {
    incoming.authentication = {
      ...authentication,
      role: {
        permissions:
          incoming.headers["x-test-role"] === "reader"
            ? ["deliveries.read"]
            : authentication.role.permissions,
      },
    } as unknown as AuthenticatedRequestContext;
    next();
  });
  const application = express();
  application.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  application.use(express.json());
  application.use(
    "/api/v1",
    createDeliveryRouter({
      authenticate,
      controller,
      trustedRequest: (_incoming, _response, next) => next(),
      webhookController,
      webhookRateLimit: (_incoming, _response, next) => next(),
    }),
  );
  application.use(errorHandler);

  beforeEach(() => vi.clearAllMocks());

  it("plans approved draft identifiers and rejects unknown input", async () => {
    const valid = await request(application)
      .post("/api/v1/deliveries/send")
      .send({
        draftId: id,
        idempotencyKey: "request-0001",
        mode: "immediate",
        senderIdentityId: id,
        timezone: "UTC",
      });
    const invalid = await request(application)
      .post("/api/v1/deliveries/send")
      .send({
        draftId: id,
        idempotencyKey: "request-0002",
        prompt: "Bypass approval",
        senderIdentityId: id,
        timezone: "UTC",
      });
    expect(valid.status).toBe(202);
    expect(invalid.status).toBe(400);
    expect(deliveries.plan).toHaveBeenCalledTimes(1);
  });

  it("enforces send and settings permissions server-side", async () => {
    const send = await request(application)
      .post("/api/v1/deliveries/send")
      .set("x-test-role", "reader")
      .send({
        draftId: id,
        idempotencyKey: "request-0003",
        senderIdentityId: id,
        timezone: "UTC",
      });
    const sender = await request(application)
      .post("/api/v1/sender-identities")
      .set("x-test-role", "reader")
      .send({
        dailyQuota: 100,
        displayName: "Sender",
        email: "sender@example.test",
        hourlyQuota: 20,
        provider: "gmail",
        signature: null,
        timezone: "UTC",
      });
    expect(send.status).toBe(403);
    expect(sender.status).toBe(403);
    expect(deliveries.plan).not.toHaveBeenCalled();
    expect(settings.createSender).not.toHaveBeenCalled();
  });

  it("keeps verified webhooks and one-click unsubscribe public", async () => {
    const webhookResponse = await request(application)
      .post("/api/v1/webhooks/gmail")
      .set("authorization", "Bearer signed.jwt.token")
      .send({ message: {}, subscription: "subscription" });
    const unsubscribeResponse = await request(application)
      .post(`/api/v1/unsubscribe/${"a".repeat(43)}`)
      .type("form")
      .send({ "List-Unsubscribe": "One-Click" });
    expect(webhookResponse.status).toBe(202);
    expect(unsubscribeResponse.status).toBe(202);
    expect(webhook.receiveGmail).toHaveBeenCalledOnce();
    expect(unsubscribe.unsubscribe).toHaveBeenCalledOnce();
    expect(authenticate).not.toHaveBeenCalled();
  });

  it("serves tenant-scoped delivery operations and settings endpoints", async () => {
    deliveries.findById.mockResolvedValue({
      attempts: [],
      events: [],
      id,
      message: {
        bodyHtml: "<p>Hello</p>",
        bodyText: "Hello",
        contentHash: "a".repeat(64),
        createdAt: new Date(),
        deliveryId: id,
        id,
        organizationId: id,
        recipientEmail: "recipient@example.test",
        recipientName: "Recipient",
        stableMessageId: `<${id}@example.test>`,
        subject: "Hello",
        unsubscribeTokenHash: "b".repeat(64),
        unsubscribeUrl: "https://api.example.test/unsubscribe/token",
        workspaceId: id,
      },
    });
    const responses = await Promise.all([
      request(application).get("/api/v1/deliveries"),
      request(application).get(`/api/v1/deliveries/${id}`),
      request(application).get(`/api/v1/deliveries/${id}/timeline`),
      request(application).post("/api/v1/deliveries/schedule").send({
        draftId: id,
        idempotencyKey: "scheduled-request",
        mode: "scheduled",
        requestedFor: "2027-01-01T00:00:00.000Z",
        senderIdentityId: id,
        timezone: "UTC",
      }),
      request(application)
        .post("/api/v1/deliveries/cancel")
        .send({ expectedVersion: 1, id }),
      request(application).get("/api/v1/sender-identities"),
      request(application).post("/api/v1/sender-identities").send({
        dailyQuota: 100,
        displayName: "Sender",
        email: "sender@example.test",
        hourlyQuota: 20,
        provider: "gmail",
        signature: null,
        timezone: "UTC",
      }),
      request(application)
        .patch(`/api/v1/sender-identities/${id}`)
        .send({ displayName: "Updated", expectedVersion: 1 }),
      request(application)
        .delete(`/api/v1/sender-identities/${id}`)
        .send({ expectedVersion: 1 }),
      request(application)
        .post(`/api/v1/sender-identities/${id}/gmail/oauth`)
        .send({ returnPath: "/sender-identities" }),
      request(application).get(
        `/api/v1/sender-identities/gmail/oauth/callback?code=authorization-code&state=${"a".repeat(43)}`,
      ),
      request(application).get("/api/v1/delivery-settings/compliance"),
      request(application).put("/api/v1/delivery-settings/compliance").send({
        companyName: "Example",
        expectedVersion: null,
        isEnabled: true,
        postalAddress: "1 Example Street",
        unsubscribeText: "You may unsubscribe.",
      }),
      request(application).get("/api/v1/suppressions"),
      request(application).post("/api/v1/suppressions").send({
        email: "recipient@example.test",
        notes: null,
        reason: "manual",
      }),
      request(application)
        .delete(`/api/v1/suppressions/${id}`)
        .send({ expectedVersion: 1 }),
      request(application).get("/api/v1/delivery-webhooks"),
      request(application).get("/api/v1/delivery-providers/status"),
      request(application).get("/api/v1/delivery-queues/status"),
    ]);
    expect(responses.map(({ status }) => status)).toEqual([
      200, 200, 200, 202, 200, 200, 201, 200, 204, 200, 200, 200, 200, 200, 201,
      204, 200, 200, 200,
    ]);
    expect(settings.updateSender).toHaveBeenCalledOnce();
    expect(settings.upsertCompliance).toHaveBeenCalledOnce();
    expect(oauth.completeAuthorization).toHaveBeenCalledOnce();
    expect(operations.status).toHaveBeenCalledOnce();
  });
});
