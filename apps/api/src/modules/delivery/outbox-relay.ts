import type {
  DeliveryOutboxEvent,
  DeliveryOutboxRepository,
} from "@outreach-iq/database";
import type { Logger } from "pino";

const MAX_FAILURE_MESSAGE_LENGTH = 500;

export interface DeliveryOutboxPublisher {
  publish(event: DeliveryOutboxEvent): Promise<void>;
}

export interface OutboxRelayOptions {
  readonly batchSize: number;
  readonly maximumAttempts: number;
  readonly maximumBackoffMs: number;
  readonly minimumBackoffMs: number;
}

const failureMessage = (error: unknown): string => {
  const message = error instanceof Error ? error.message : "Unknown failure";
  return message.slice(0, MAX_FAILURE_MESSAGE_LENGTH);
};

export class OutboxRelay {
  public constructor(
    private readonly repository: DeliveryOutboxRepository,
    private readonly publisher: DeliveryOutboxPublisher,
    private readonly logger: Logger,
    private readonly options: OutboxRelayOptions,
    private readonly now: () => Date = () => new Date(),
  ) {
    if (
      options.batchSize <= 0 ||
      options.maximumAttempts <= 0 ||
      options.minimumBackoffMs <= 0 ||
      options.maximumBackoffMs < options.minimumBackoffMs
    ) {
      throw new Error("Outbox relay options are invalid.");
    }
  }

  public async runOnce(): Promise<{
    readonly deadLettered: number;
    readonly failed: number;
    readonly published: number;
  }> {
    const events = await this.repository.listReady(
      this.now(),
      this.options.batchSize,
    );
    let deadLettered = 0;
    let failed = 0;
    let published = 0;
    for (const event of events) {
      try {
        await this.publisher.publish(event);
        const result = await this.repository.updateStatus(
          event.id,
          event.status,
          "published",
          {
            attemptCount: event.attemptCount + 1,
            availableAt: event.availableAt,
            lastFailureReason: null,
            publishedAt: this.now(),
          },
        );
        if (result !== null) {
          published += 1;
        }
      } catch (error: unknown) {
        const attemptCount = event.attemptCount + 1;
        const isDeadLetter = attemptCount >= this.options.maximumAttempts;
        const safeFailure = failureMessage(error);
        const backoffMs = Math.min(
          this.options.maximumBackoffMs,
          this.options.minimumBackoffMs * 2 ** (attemptCount - 1),
        );
        await this.repository.updateStatus(
          event.id,
          event.status,
          isDeadLetter ? "dead_letter" : "failed",
          {
            attemptCount,
            availableAt: new Date(this.now().getTime() + backoffMs),
            lastFailureReason: safeFailure,
            publishedAt: null,
          },
        );
        this.logger.error(
          {
            attemptCount,
            deliveryId: event.deliveryId,
            failure: safeFailure,
            outboxEventId: event.id,
          },
          isDeadLetter
            ? "Delivery outbox event dead-lettered"
            : "Delivery outbox publish failed",
        );
        if (isDeadLetter) {
          deadLettered += 1;
        } else {
          failed += 1;
        }
      }
    }
    return { deadLettered, failed, published };
  }
}
