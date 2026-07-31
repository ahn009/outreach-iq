import {
  DelayedError,
  type Job,
  type Queue,
  UnrecoverableError,
  Worker,
} from "bullmq";
import type { Logger } from "pino";

import type { DeliveryExecutor } from "./delivery-executor.js";
import {
  deliveryJobSchema,
  retryJobSchema,
  type DeliveryJob,
  type RetryJob,
} from "../queues/delivery-queue.contracts.js";
import { deliveryQueueNames } from "../queues/delivery-queue-names.js";
import type { DeliveryQueues } from "../queues/delivery-queues.js";

const MAX_FAILURE_LENGTH = 500;

const safeFailure = (error: Error): string =>
  error.message.slice(0, MAX_FAILURE_LENGTH);

export interface DeliveryWorkerOptions {
  readonly concurrency: number;
  readonly prefix: string;
}

export class DeliveryWorkerRuntime {
  private readonly deliveryWorker: Worker<DeliveryJob>;
  private readonly retryWorker: Worker<RetryJob>;

  public constructor(
    private readonly queues: DeliveryQueues,
    private readonly executor: DeliveryExecutor,
    private readonly logger: Logger,
    options: DeliveryWorkerOptions,
  ) {
    const connection = queues.connection;
    this.deliveryWorker = new Worker<DeliveryJob>(
      deliveryQueueNames.delivery,
      (job) => this.processDelivery(job, false),
      {
        concurrency: options.concurrency,
        connection,
        prefix: options.prefix,
      },
    );
    this.retryWorker = new Worker<RetryJob>(
      deliveryQueueNames.retry,
      (job) => this.processRetry(job),
      {
        concurrency: options.concurrency,
        connection,
        prefix: options.prefix,
      },
    );
    this.deliveryWorker.on("failed", (job, error) => {
      void this.deadLetterIfExhausted(
        this.queues.deadLetter,
        "delivery",
        job,
        error,
      );
    });
    this.retryWorker.on("failed", (job, error) => {
      void this.deadLetterIfExhausted(
        this.queues.deadLetter,
        "retry",
        job,
        error,
      );
    });
  }

  public async close(): Promise<void> {
    await Promise.all([this.deliveryWorker.close(), this.retryWorker.close()]);
  }

  private async processDelivery(
    job: Job<DeliveryJob>,
    isRetry: boolean,
  ): Promise<void> {
    const data = deliveryJobSchema.parse(job.data);
    return this.processCommand(data, job, isRetry);
  }

  private async processCommand<Data extends DeliveryJob | RetryJob>(
    data: Data,
    job: Job<Data>,
    isRetry: boolean,
  ): Promise<void> {
    await job.updateProgress({ stage: "validating" });
    const result = await this.executor.execute({
      deliveryId: data.deliveryId,
      organizationId: data.organizationId,
      workspaceId: data.workspaceId,
    });
    await job.updateProgress({ outcome: result.outcome, stage: "completed" });
    if (result.outcome === "rate_limited" || result.outcome === "in_flight") {
      await this.delayJob(job, result.retryAfterMs ?? 1_000);
    }
    if (result.retryable) {
      if (isRetry) {
        throw new Error(`Retryable delivery result: ${result.outcome}`);
      }
      await this.queues.retry.add(
        "retry",
        {
          correlationId: data.correlationId,
          deliveryId: data.deliveryId,
          operation: "retry",
          organizationId: data.organizationId,
          outboxEventId: data.outboxEventId,
          retryReason: result.outcome,
          schemaVersion: data.schemaVersion,
          workspaceId: data.workspaceId,
        },
        {
          delay: result.retryAfterMs ?? 2_000,
          jobId: `${data.deliveryId}-retry-${job.attemptsStarted}`,
        },
      );
      return;
    }
    if (result.outcome === "failed") {
      throw new UnrecoverableError("Delivery failed permanently.");
    }
  }

  private processRetry(job: Job<RetryJob>): Promise<void> {
    const data = retryJobSchema.parse(job.data);
    return this.processCommand(data, job, true).catch((error: unknown) => {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error(`Retry processing failed for ${data.deliveryId}.`);
    });
  }

  private async delayJob<Data extends DeliveryJob | RetryJob>(
    job: Job<Data>,
    retryAfterMs: number,
  ): Promise<never> {
    if (job.token === undefined) {
      throw new Error("An active BullMQ job token is required for delay.");
    }
    await job.moveToDelayed(Date.now() + Math.max(1, retryAfterMs), job.token);
    throw new DelayedError();
  }

  private async deadLetterIfExhausted(
    queue: Queue,
    sourceQueue: string,
    job: Job<DeliveryJob | RetryJob> | undefined,
    error: Error,
  ): Promise<void> {
    if (job === undefined || job.attemptsMade < (job.opts.attempts ?? 1)) {
      return;
    }
    await queue.add(
      "dead-letter",
      {
        correlationId: job.data.correlationId,
        deliveryId: job.data.deliveryId,
        failure: safeFailure(error),
        organizationId: job.data.organizationId,
        sourceJobId: job.id,
        sourceQueue,
        workspaceId: job.data.workspaceId,
      },
      {
        jobId: `${sourceQueue}-${job.id ?? job.data.deliveryId}`,
      },
    );
    this.logger.error(
      {
        deliveryId: job.data.deliveryId,
        failure: safeFailure(error),
        jobId: job.id,
        sourceQueue,
      },
      "Delivery job moved to dead-letter queue",
    );
  }
}
