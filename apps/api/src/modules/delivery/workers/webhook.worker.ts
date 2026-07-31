import type {
  DeliveryRepositories,
  DeliveryStatus,
  DeliveryUnitOfWork,
  SuppressionReason,
} from "@outreach-iq/database";
import { type Job, Worker } from "bullmq";

import {
  webhookJobSchema,
  type WebhookJob,
} from "../queues/delivery-queue.contracts.js";
import { deliveryQueueNames } from "../queues/delivery-queue-names.js";
import type { DeliveryQueues } from "../queues/delivery-queues.js";
import type { DeliveryStateMachine } from "../delivery-state-machine.js";
import type { SuppressionService } from "../suppression.service.js";

const targetStatus: Readonly<Record<string, DeliveryStatus | undefined>> = {
  bounced: "bounced",
  clicked: "clicked",
  complained: "complained",
  deferred: "deferred",
  delivered: "delivered",
  failed: "failed",
  opened: "opened",
  unsubscribed: "unsubscribed",
};

const suppressionReason: Readonly<
  Record<string, SuppressionReason | undefined>
> = {
  bounced: "bounce",
  complained: "complaint",
  unsubscribed: "unsubscribe",
};

export class DeliveryWebhookWorker {
  private readonly worker: Worker<WebhookJob>;

  public constructor(
    queues: DeliveryQueues,
    private readonly repositories: DeliveryRepositories,
    private readonly unitOfWork: DeliveryUnitOfWork,
    private readonly stateMachine: DeliveryStateMachine,
    private readonly suppressions: SuppressionService,
    prefix: string,
    concurrency: number,
  ) {
    this.worker = new Worker<WebhookJob>(
      deliveryQueueNames.webhook,
      (job) => this.process(job),
      {
        concurrency,
        connection: queues.connection,
        prefix,
      },
    );
  }

  public close(): Promise<void> {
    return this.worker.close();
  }

  private async process(job: Job<WebhookJob>): Promise<void> {
    const data = webhookJobSchema.parse(job.data);
    const scope = {
      organizationId: data.organizationId,
      workspaceId: data.workspaceId,
    };
    const event = await this.repositories.webhooks.findById(
      scope,
      data.webhookEventId,
    );
    if (event === null || event.status !== "received") {
      return;
    }
    await this.unitOfWork.execute(
      scope,
      async ({ delivery }) => {
        const target = targetStatus[event.eventType];
        if (target === undefined || event.deliveryId === null) {
          await delivery.webhooks.updateStatus(
            scope,
            event.id,
            "received",
            "ignored",
            {
              failureReason:
                event.eventType === "mailbox_history"
                  ? "Gmail mailbox history is not a transactional delivery event."
                  : "No delivery transition is available for this provider event.",
              processedAt: new Date(),
            },
          );
          return;
        }
        const aggregate = await delivery.deliveries.findById(
          scope,
          event.deliveryId,
        );
        if (aggregate === null) {
          await delivery.webhooks.updateStatus(
            scope,
            event.id,
            "received",
            "ignored",
            {
              failureReason: "The provider event delivery was not found.",
              processedAt: new Date(),
            },
          );
          return;
        }
        if (
          aggregate.status !== target &&
          !this.stateMachine.canTransition(aggregate.status, target)
        ) {
          await delivery.webhooks.updateStatus(
            scope,
            event.id,
            "received",
            "ignored",
            {
              failureReason: `The ${aggregate.status} delivery cannot transition to ${target}.`,
              processedAt: new Date(),
            },
          );
          return;
        }
        if (aggregate.status !== target) {
          await delivery.deliveries.updateProjection(
            scope,
            aggregate.id,
            aggregate.version,
            { status: target },
          );
          await delivery.events.append({
            ...scope,
            actorUserId: null,
            deliveryId: aggregate.id,
            fromStatus: aggregate.status,
            metadata: {
              provider: event.provider,
              providerEventId: event.providerEventId,
            },
            occurredAt: event.occurredAt,
            reason: null,
            reasonCode: `provider_${event.eventType}`,
            toStatus: target,
          });
        }
        const reason = suppressionReason[event.eventType];
        if (reason !== undefined) {
          const message = await delivery.messages.findByDeliveryId(
            scope,
            aggregate.id,
          );
          if (message !== null) {
            const existing = await this.suppressions.findActiveWorkspace(
              scope,
              message.recipientEmail,
              delivery.suppressions,
            );
            if (existing === null) {
              await this.suppressions.add(
                scope,
                {
                  email: message.recipientEmail,
                  notes: "Created from a verified provider event.",
                  reason,
                  source: "provider_webhook",
                  sourceReference: event.id,
                },
                delivery.suppressions,
              );
            }
          }
        }
        await delivery.webhooks.updateStatus(
          scope,
          event.id,
          "received",
          "processed",
          { failureReason: null, processedAt: new Date() },
        );
      },
      { isolationLevel: "Serializable" },
    );
  }
}
