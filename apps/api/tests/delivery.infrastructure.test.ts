import express from "express";
import pino from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DeliveryAuditService } from "../src/modules/delivery/delivery-audit.service.js";
import { DeliveryOperationsService } from "../src/modules/delivery/delivery-operations.service.js";
import { createDeliveryWebhookRateLimit } from "../src/modules/delivery/delivery-webhook-rate-limit.middleware.js";
import {
  StaticProviderRegistry,
  type EmailProviderAdapter,
} from "../src/modules/delivery/providers/email-provider.js";
import { RecipientHasher } from "../src/modules/delivery/recipient-hasher.js";
import { SuppressionService } from "../src/modules/delivery/suppression.service.js";
import { OutboxPoller } from "../src/modules/delivery/workers/outbox-poller.js";
import { errorHandler } from "../src/shared/http/error-handler.js";

const scope = {
  organizationId: crypto.randomUUID(),
  workspaceId: crypto.randomUUID(),
};

describe("delivery audit and suppression infrastructure", () => {
  it("writes tenant-scoped redacted audit metadata", async () => {
    const repository = { append: vi.fn().mockResolvedValue({}) };
    const service = new DeliveryAuditService(repository as never);
    await service.record(
      {
        action: "delivery.planned",
        entityId: crypto.randomUUID(),
        entityType: "delivery",
        metadata: { provider: "gmail" },
      },
      {
        organization: { id: scope.organizationId },
        user: { id: crypto.randomUUID() },
        workspace: { id: scope.workspaceId },
      } as never,
      {
        correlationId: crypto.randomUUID(),
        ipAddress: "127.0.0.1",
        requestId: crypto.randomUUID(),
        userAgent: "vitest",
      },
    );
    expect(repository.append).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "delivery.planned",
        organizationId: scope.organizationId,
        workspaceId: scope.workspaceId,
      }),
    );
  });

  it("normalizes additions and denies global or workspace suppressions", async () => {
    const repository = {
      createWorkspace: vi.fn().mockImplementation((input) =>
        Promise.resolve({
          ...input,
          id: crypto.randomUUID(),
        }),
      ),
      findActiveGlobal: vi.fn().mockResolvedValue(null),
      findActiveWorkspace: vi.fn().mockResolvedValue(null),
    };
    const service = new SuppressionService(
      repository as never,
      new RecipientHasher("x".repeat(32)),
    );
    await expect(
      service.assertAllowed(scope, "Recipient@Example.test"),
    ).resolves.toBeUndefined();
    await expect(
      service.add(scope, {
        email: "Recipient@Example.test",
        notes: null,
        reason: "manual",
        source: "test",
        sourceReference: null,
      }),
    ).resolves.toMatchObject({
      normalizedEmail: "recipient@example.test",
    });
    expect(repository.createWorkspace).toHaveBeenCalledOnce();
    const createInput: unknown = repository.createWorkspace.mock.calls[0]?.[0];
    expect(createInput).toMatchObject({
      normalizedEmail: "recipient@example.test",
    });
    if (
      typeof createInput !== "object" ||
      createInput === null ||
      !("emailHash" in createInput) ||
      typeof createInput.emailHash !== "string"
    ) {
      throw new Error("Expected a typed workspace suppression input.");
    }
    expect(createInput.emailHash).toMatch(/^[0-9a-f]{64}$/u);
    repository.findActiveGlobal.mockResolvedValueOnce({
      id: crypto.randomUUID(),
    });
    await expect(
      service.assertAllowed(scope, "recipient@example.test"),
    ).rejects.toMatchObject({ code: "DELIVERY_RECIPIENT_SUPPRESSED" });
    repository.findActiveWorkspace.mockResolvedValueOnce({
      id: crypto.randomUUID(),
    });
    await expect(
      service.assertAllowed(scope, "recipient@example.test"),
    ).rejects.toMatchObject({ code: "DELIVERY_RECIPIENT_SUPPRESSED" });
  });
});

describe("delivery operational infrastructure", () => {
  it("reports safe queue counts and identifiers without job payloads", async () => {
    const queue = {
      getJobCounts: vi
        .fn()
        .mockResolvedValue({ active: 0, delayed: 1, failed: 0, waiting: 0 }),
      getJobs: vi.fn().mockResolvedValue([
        {
          attemptsMade: 1,
          data: {
            deliveryId: crypto.randomUUID(),
            secret: "must-not-be-returned",
          },
          failedReason: undefined,
          id: "job-id",
          name: "deliver",
          processedOn: undefined,
          timestamp: Date.now(),
        },
      ]),
      name: "delivery",
    };
    const service = new DeliveryOperationsService({
      bounce: queue,
      deadLetter: queue,
      delivery: queue,
      reply: queue,
      retry: queue,
      tracking: queue,
      webhook: queue,
    } as never);
    const status = await service.status();
    expect(status.available).toBe(true);
    expect(status.queues).toHaveLength(7);
    expect(status.queues[0]?.jobs[0]).not.toHaveProperty("secret");
    expect(status.queues[0]?.jobs[0]).toMatchObject({
      failedReason: null,
      id: "job-id",
      processedOn: null,
    });
    await expect(new DeliveryOperationsService(null).status()).resolves.toEqual(
      { available: false, queues: [] },
    );
  });

  it("registers one provider adapter and rejects duplicates or missing providers", () => {
    const adapter = {
      capabilities: {
        deliveryEvents: false,
        messageThreads: true,
        openEvents: false,
        providerScheduling: false,
        signedWebhooks: false,
      },
      provider: "gmail",
      send: vi.fn(),
    } as unknown as EmailProviderAdapter;
    const registry = new StaticProviderRegistry([adapter]);
    expect(registry.get("gmail")).toBe(adapter);
    expect(() => registry.get("smtp")).toThrow(/not configured/i);
    expect(() => new StaticProviderRegistry([adapter, adapter])).toThrow(
      /duplicate/i,
    );
  });

  it("rate limits public webhook boundaries with safe errors", async () => {
    const consume = vi
      .fn()
      .mockResolvedValueOnce({
        allowed: true,
        remaining: 4,
        retryAfterSeconds: 0,
      })
      .mockResolvedValueOnce({
        allowed: false,
        remaining: 0,
        retryAfterSeconds: 30,
      });
    const application = express();
    application.use(pinoHttp({ logger: pino({ level: "silent" }) }));
    application.get(
      "/webhook",
      createDeliveryWebhookRateLimit({ consume } as never, 5, 60_000),
      (_incoming, response) => response.status(204).send(),
    );
    application.use(errorHandler);
    const allowed = await request(application).get("/webhook");
    const denied = await request(application).get("/webhook");
    expect(allowed.status).toBe(204);
    expect(allowed.headers["x-ratelimit-remaining"]).toBe("4");
    expect(denied.status).toBe(429);
    expect(denied.headers["retry-after"]).toBe("30");
  });

  it("polls the outbox without overlap and survives relay failures", async () => {
    vi.useFakeTimers();
    const logger = {
      error: vi.fn(),
      info: vi.fn(),
    };
    const relay = {
      runOnce: vi
        .fn()
        .mockResolvedValueOnce({ deadLettered: 0, failed: 0, published: 1 })
        .mockRejectedValueOnce(new Error("redis unavailable")),
    };
    const poller = new OutboxPoller(relay as never, logger as never, 100);
    poller.start();
    poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(relay.runOnce).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(100);
    expect(relay.runOnce).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledOnce();
    await poller.close();
    await vi.advanceTimersByTimeAsync(500);
    expect(relay.runOnce).toHaveBeenCalledTimes(2);
  });
});

afterEach(() => {
  vi.useRealTimers();
});
