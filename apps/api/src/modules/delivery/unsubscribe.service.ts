import { createHash } from "node:crypto";

import type {
  DeliveryRepositories,
  DeliveryUnitOfWork,
} from "@outreach-iq/database";

import type { DeliveryStateMachine } from "./delivery-state-machine.js";
import type { SuppressionService } from "./suppression.service.js";

export interface UnsubscribeResult {
  readonly accepted: true;
  readonly changed: boolean;
}

export class UnsubscribeService {
  public constructor(
    private readonly repositories: DeliveryRepositories,
    private readonly unitOfWork: DeliveryUnitOfWork,
    private readonly suppressions: SuppressionService,
    private readonly stateMachine: DeliveryStateMachine,
    private readonly now: () => Date = () => new Date(),
  ) {}

  public async unsubscribe(token: string): Promise<UnsubscribeResult> {
    const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
    const message =
      await this.repositories.messages.findByUnsubscribeTokenHash(tokenHash);
    if (message === null) {
      return { accepted: true, changed: false };
    }
    const scope = {
      organizationId: message.organizationId,
      workspaceId: message.workspaceId,
    };
    const changed = await this.unitOfWork.execute(
      scope,
      async ({ delivery }) => {
        let didChange = false;
        const currentMessage = await delivery.messages.findByDeliveryId(
          scope,
          message.deliveryId,
        );
        if (
          currentMessage === null ||
          currentMessage.unsubscribeTokenHash !== tokenHash
        ) {
          return false;
        }
        const existing = await this.suppressions.findActiveWorkspace(
          scope,
          currentMessage.recipientEmail,
          delivery.suppressions,
        );
        if (existing === null) {
          await this.suppressions.add(
            scope,
            {
              email: currentMessage.recipientEmail,
              notes: "Recipient used the one-click unsubscribe endpoint.",
              reason: "unsubscribe",
              source: "one_click_unsubscribe",
              sourceReference: currentMessage.deliveryId,
            },
            delivery.suppressions,
          );
          didChange = true;
        }
        const aggregate = await delivery.deliveries.findById(
          scope,
          currentMessage.deliveryId,
        );
        const targetStatus =
          aggregate !== null &&
          ["pending", "queued", "deferred"].includes(aggregate.status)
            ? "cancelled"
            : "unsubscribed";
        if (
          aggregate !== null &&
          aggregate.status !== targetStatus &&
          this.stateMachine.canTransition(aggregate.status, targetStatus)
        ) {
          await delivery.deliveries.updateProjection(
            scope,
            aggregate.id,
            aggregate.version,
            {
              ...(targetStatus === "cancelled"
                ? { cancelledAt: this.now() }
                : {}),
              status: targetStatus,
            },
          );
          await delivery.events.append({
            ...scope,
            actorUserId: null,
            deliveryId: aggregate.id,
            fromStatus: aggregate.status,
            metadata: { source: "one_click_unsubscribe" },
            occurredAt: this.now(),
            reason: "The recipient unsubscribed.",
            reasonCode: "recipient_unsubscribed",
            toStatus: targetStatus,
          });
          didChange = true;
        }
        return didChange;
      },
      { isolationLevel: "Serializable" },
    );
    return { accepted: true, changed };
  }
}
