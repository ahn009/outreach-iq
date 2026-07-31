import { deliveryOutboxEventSchema } from "@outreach-iq/database";
import pino from "pino";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { vi } from "vitest";

import { DeliveryStateMachine } from "../../src/modules/delivery/delivery-state-machine.js";
import { DeliveryQueues } from "../../src/modules/delivery/queues/delivery-queues.js";
import type { SuppressionService } from "../../src/modules/delivery/suppression.service.js";
import type { DeliveryExecutor } from "../../src/modules/delivery/workers/delivery-executor.js";
import { DeliveryWorkerRuntime } from "../../src/modules/delivery/workers/delivery.worker.js";
import { DeliveryWebhookWorker } from "../../src/modules/delivery/workers/webhook.worker.js";

const redisUrl = process.env.TEST_REDIS_URL;
if (redisUrl === undefined || redisUrl.length === 0) {
  throw new Error("TEST_REDIS_URL is required for delivery queue tests.");
}

const prefix = `outreach-iq:test:${crypto.randomUUID()}`;
const queues = new DeliveryQueues({ prefix, redisUrl });

describe("delivery queues", () => {
  beforeAll(() => queues.connect());
  afterAll(async () => {
    await Promise.all([
      queues.bounce.obliterate({ force: true }),
      queues.deadLetter.obliterate({ force: true }),
      queues.delivery.obliterate({ force: true }),
      queues.reply.obliterate({ force: true }),
      queues.retry.obliterate({ force: true }),
      queues.tracking.obliterate({ force: true }),
      queues.webhook.obliterate({ force: true }),
    ]);
    await queues.close();
  });

  it("publishes identifier-only delayed jobs idempotently and cancels them", async () => {
    const deliveryId = crypto.randomUUID();
    const scope = {
      organizationId: crypto.randomUUID(),
      workspaceId: crypto.randomUUID(),
    };
    const payload = {
      correlationId: crypto.randomUUID(),
      deliveryId,
      organizationId: scope.organizationId,
      schemaVersion: 1,
      scheduledFor: new Date(Date.now() + 60_000).toISOString(),
      workspaceId: scope.workspaceId,
    };
    const enqueue = deliveryOutboxEventSchema.parse({
      ...scope,
      attemptCount: 0,
      availableAt: new Date(),
      createdAt: new Date(),
      deliveryId,
      eventType: "delivery.enqueue.1",
      id: crypto.randomUUID(),
      lastFailureReason: null,
      payload,
      publishedAt: null,
      status: "pending",
      updatedAt: new Date(),
    });
    await queues.publish(enqueue);
    await queues.publish(enqueue);
    const job = await queues.delivery.getJob(deliveryId);
    expect(job).toBeDefined();
    await expect(job?.getState()).resolves.toBe("delayed");
    expect(job?.data).toEqual(
      expect.objectContaining({
        deliveryId,
        organizationId: scope.organizationId,
        workspaceId: scope.workspaceId,
      }),
    );
    expect(JSON.stringify(job?.data)).not.toContain("@");

    const cancel = deliveryOutboxEventSchema.parse({
      ...enqueue,
      eventType: "delivery.cancel.2",
      id: crypto.randomUUID(),
      payload: {
        correlationId: payload.correlationId,
        deliveryId,
        organizationId: scope.organizationId,
        schemaVersion: 1,
        workspaceId: scope.workspaceId,
      },
    });
    await queues.publish(cancel);
    await expect(queues.delivery.getJob(deliveryId)).resolves.toBeUndefined();
  });

  it("executes delivery and retry jobs through BullMQ workers", async () => {
    const executor = {
      execute: vi
        .fn()
        .mockResolvedValueOnce({
          outcome: "deferred",
          retryAfterMs: 1,
          retryable: true,
        })
        .mockResolvedValueOnce({
          outcome: "sent",
          retryAfterMs: null,
          retryable: false,
        }),
    };
    const workers = new DeliveryWorkerRuntime(
      queues,
      executor as unknown as DeliveryExecutor,
      pino({ level: "silent" }),
      { concurrency: 1, prefix },
    );
    const deliveryId = crypto.randomUUID();
    try {
      await queues.delivery.add(
        "deliver",
        {
          correlationId: crypto.randomUUID(),
          deliveryId,
          operation: "deliver",
          organizationId: crypto.randomUUID(),
          outboxEventId: crypto.randomUUID(),
          schemaVersion: 1,
          workspaceId: crypto.randomUUID(),
        },
        { jobId: deliveryId },
      );
      await vi.waitFor(
        () => {
          expect(executor.execute).toHaveBeenCalledTimes(2);
        },
        { interval: 50, timeout: 5_000 },
      );
      expect(executor.execute).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ deliveryId }),
      );
    } finally {
      await workers.close();
    }
  });

  it("processes persisted webhook identifiers and ignores Gmail mailbox history", async () => {
    const webhookEventId = crypto.randomUUID();
    const event = {
      deliveryId: null,
      eventType: "mailbox_history",
      id: webhookEventId,
      organizationId: crypto.randomUUID(),
      status: "received",
      workspaceId: crypto.randomUUID(),
    };
    const updateStatus = vi.fn().mockResolvedValue({
      ...event,
      status: "ignored",
    });
    const repositories = {
      webhooks: {
        findById: vi.fn().mockResolvedValue(event),
      },
    };
    const unitOfWork = {
      execute: vi.fn(
        (_scope: unknown, work: (repositories: unknown) => Promise<unknown>) =>
          work({
            delivery: {
              webhooks: { updateStatus },
            },
          }),
      ),
    };
    const worker = new DeliveryWebhookWorker(
      queues,
      repositories as never,
      unitOfWork as never,
      new DeliveryStateMachine(),
      {} as SuppressionService,
      prefix,
      1,
    );
    try {
      await queues.webhook.add(
        "process",
        {
          correlationId: crypto.randomUUID(),
          organizationId: event.organizationId,
          outboxEventId: webhookEventId,
          schemaVersion: 1,
          webhookEventId,
          workspaceId: event.workspaceId,
        },
        { jobId: webhookEventId },
      );
      await vi.waitFor(
        () => {
          expect(updateStatus).toHaveBeenCalledOnce();
        },
        { interval: 50, timeout: 5_000 },
      );
      expect(updateStatus.mock.calls[0]?.slice(0, 4)).toEqual([
        {
          organizationId: event.organizationId,
          workspaceId: event.workspaceId,
        },
        webhookEventId,
        "received",
        "ignored",
      ]);
      const updateInput: unknown = updateStatus.mock.calls[0]?.[4];
      if (
        typeof updateInput !== "object" ||
        updateInput === null ||
        !("failureReason" in updateInput) ||
        typeof updateInput.failureReason !== "string"
      ) {
        throw new Error("Expected a typed ignored webhook update.");
      }
      expect(updateInput.failureReason).toContain("mailbox history");
    } finally {
      await worker.close();
    }
  });
});
