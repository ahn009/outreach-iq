import {
  deliveryOutboxEventSchema,
  type DeliveryOutboxEvent,
  type DeliveryOutboxRepository,
  type DeliveryOutboxStatus,
} from "@outreach-iq/database";
import pino from "pino";
import { describe, expect, it } from "vitest";

import {
  OutboxRelay,
  type DeliveryOutboxPublisher,
} from "../src/modules/delivery/outbox-relay.js";

class InMemoryOutboxRepository implements DeliveryOutboxRepository {
  public event: DeliveryOutboxEvent;

  public constructor(event: DeliveryOutboxEvent) {
    this.event = event;
  }

  public create(): Promise<DeliveryOutboxEvent> {
    return Promise.resolve(this.event);
  }

  public findById(id: string): Promise<DeliveryOutboxEvent | null> {
    return Promise.resolve(this.event.id === id ? this.event : null);
  }

  public listReady(): Promise<readonly DeliveryOutboxEvent[]> {
    return Promise.resolve(
      ["failed", "pending"].includes(this.event.status) ? [this.event] : [],
    );
  }

  public updateStatus(
    id: string,
    expectedStatus: DeliveryOutboxStatus,
    status: DeliveryOutboxStatus,
    input: {
      readonly attemptCount: number;
      readonly availableAt: Date;
      readonly lastFailureReason: string | null;
      readonly publishedAt: Date | null;
    },
  ): Promise<DeliveryOutboxEvent | null> {
    if (id !== this.event.id || expectedStatus !== this.event.status) {
      return Promise.resolve(null);
    }
    this.event = deliveryOutboxEventSchema.parse({
      ...this.event,
      ...input,
      status,
      updatedAt: new Date(),
    });
    return Promise.resolve(this.event);
  }
}

const createEvent = (): DeliveryOutboxEvent =>
  deliveryOutboxEventSchema.parse({
    attemptCount: 0,
    availableAt: new Date("2026-07-31T00:00:00.000Z"),
    createdAt: new Date("2026-07-31T00:00:00.000Z"),
    deliveryId: crypto.randomUUID(),
    eventType: "delivery.enqueue.1",
    id: crypto.randomUUID(),
    lastFailureReason: null,
    organizationId: crypto.randomUUID(),
    payload: { deliveryId: crypto.randomUUID(), schemaVersion: 1 },
    publishedAt: null,
    status: "pending",
    updatedAt: new Date("2026-07-31T00:00:00.000Z"),
    workspaceId: crypto.randomUUID(),
  });

describe("delivery outbox relay", () => {
  it("publishes with the durable outbox identifier and marks completion", async () => {
    const repository = new InMemoryOutboxRepository(createEvent());
    const published: string[] = [];
    const publisher: DeliveryOutboxPublisher = {
      publish: (event) => {
        published.push(event.id);
        return Promise.resolve();
      },
    };
    const now = new Date("2026-07-31T00:01:00.000Z");
    const relay = new OutboxRelay(
      repository,
      publisher,
      pino({ enabled: false }),
      {
        batchSize: 10,
        maximumAttempts: 3,
        maximumBackoffMs: 60_000,
        minimumBackoffMs: 1_000,
      },
      () => now,
    );
    await expect(relay.runOnce()).resolves.toEqual({
      deadLettered: 0,
      failed: 0,
      published: 1,
    });
    expect(published).toEqual([repository.event.id]);
    expect(repository.event).toMatchObject({
      attemptCount: 1,
      publishedAt: now,
      status: "published",
    });
  });

  it("backs off failures and dead-letters exhausted events", async () => {
    const repository = new InMemoryOutboxRepository(createEvent());
    const publisher: DeliveryOutboxPublisher = {
      publish: () => Promise.reject(new Error("Redis unavailable")),
    };
    const now = new Date("2026-07-31T00:01:00.000Z");
    const relay = new OutboxRelay(
      repository,
      publisher,
      pino({ enabled: false }),
      {
        batchSize: 10,
        maximumAttempts: 2,
        maximumBackoffMs: 60_000,
        minimumBackoffMs: 1_000,
      },
      () => now,
    );
    await expect(relay.runOnce()).resolves.toMatchObject({ failed: 1 });
    expect(repository.event).toMatchObject({
      attemptCount: 1,
      status: "failed",
    });
    await expect(relay.runOnce()).resolves.toMatchObject({ deadLettered: 1 });
    expect(repository.event).toMatchObject({
      attemptCount: 2,
      lastFailureReason: "Redis unavailable",
      status: "dead_letter",
    });
  });
});
