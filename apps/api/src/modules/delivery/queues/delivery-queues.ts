import type { DeliveryOutboxEvent } from "@outreach-iq/database";
import type { DeliveryWebhookEvent } from "@outreach-iq/database";
import { Queue, type JobsOptions } from "bullmq";
import { Redis } from "ioredis";

import type { DeliveryOutboxPublisher } from "../outbox-relay.js";
import {
  DELIVERY_QUEUE_SCHEMA_VERSION,
  deliveryQueuePayloadSchema,
  type DeliveryJob,
  type RetryJob,
  type WebhookJob,
} from "./delivery-queue.contracts.js";
import { deliveryQueueNames } from "./delivery-queue-names.js";

const SECONDS_PER_DAY = 86_400;

export interface DeliveryQueueOptions {
  readonly prefix: string;
  readonly redisUrl: string;
}

const defaultJobOptions: JobsOptions = {
  attempts: 5,
  backoff: {
    delay: 2_000,
    jitter: 0.25,
    type: "exponential",
  },
  removeOnComplete: {
    age: 7 * SECONDS_PER_DAY,
    count: 10_000,
  },
  removeOnFail: {
    age: 30 * SECONDS_PER_DAY,
    count: 50_000,
  },
};

export class DeliveryQueues implements DeliveryOutboxPublisher {
  public readonly bounce: Queue;
  public readonly deadLetter: Queue;
  public readonly delivery: Queue<DeliveryJob>;
  public readonly reply: Queue;
  public readonly retry: Queue<RetryJob>;
  public readonly tracking: Queue;
  public readonly webhook: Queue<WebhookJob>;
  public readonly connection: Redis;

  public constructor(private readonly options: DeliveryQueueOptions) {
    this.connection = new Redis(options.redisUrl, {
      enableReadyCheck: true,
      lazyConnect: true,
      maxRetriesPerRequest: null,
    });
    const queueOptions = {
      connection: this.connection,
      defaultJobOptions,
      prefix: options.prefix,
    };
    this.delivery = new Queue<DeliveryJob>(
      deliveryQueueNames.delivery,
      queueOptions,
    );
    this.retry = new Queue<RetryJob>(deliveryQueueNames.retry, queueOptions);
    this.webhook = new Queue<WebhookJob>(
      deliveryQueueNames.webhook,
      queueOptions,
    );
    this.bounce = new Queue(deliveryQueueNames.bounce, queueOptions);
    this.reply = new Queue(deliveryQueueNames.reply, queueOptions);
    this.tracking = new Queue(deliveryQueueNames.tracking, queueOptions);
    this.deadLetter = new Queue(deliveryQueueNames.deadLetter, queueOptions);
  }

  public async connect(): Promise<void> {
    if (this.connection.status === "wait") {
      await this.connection.connect();
    }
  }

  public async publish(event: DeliveryOutboxEvent): Promise<void> {
    const payload = deliveryQueuePayloadSchema.parse(event.payload);
    const operation = event.eventType.startsWith("delivery.cancel.")
      ? "cancel"
      : "deliver";
    if (operation === "cancel") {
      const existing = await this.delivery.getJob(payload.deliveryId);
      if (existing !== undefined) {
        const state = await existing.getState();
        if (state !== "active") {
          await existing.remove();
        }
      }
      return;
    }
    const scheduledFor =
      payload.scheduledFor === undefined
        ? undefined
        : new Date(payload.scheduledFor);
    const delay =
      scheduledFor === undefined
        ? 0
        : Math.max(0, scheduledFor.getTime() - Date.now());
    await this.delivery.add(
      operation,
      {
        correlationId: payload.correlationId,
        deliveryId: payload.deliveryId,
        operation,
        organizationId: payload.organizationId,
        outboxEventId: event.id,
        schemaVersion: DELIVERY_QUEUE_SCHEMA_VERSION,
        ...(scheduledFor === undefined ? {} : { scheduledFor }),
        workspaceId: payload.workspaceId,
      },
      {
        delay,
        jobId: payload.deliveryId,
      },
    );
  }

  public async publishWebhook(
    event: DeliveryWebhookEvent,
    correlationId: string,
  ): Promise<void> {
    await this.webhook.add(
      "process",
      {
        correlationId,
        organizationId: event.organizationId,
        outboxEventId: event.id,
        schemaVersion: DELIVERY_QUEUE_SCHEMA_VERSION,
        webhookEventId: event.id,
        workspaceId: event.workspaceId,
      },
      { jobId: event.id },
    );
  }

  public async close(): Promise<void> {
    await Promise.all([
      this.bounce.close(),
      this.deadLetter.close(),
      this.delivery.close(),
      this.reply.close(),
      this.retry.close(),
      this.tracking.close(),
      this.webhook.close(),
    ]);
    await this.connection.quit();
  }
}
