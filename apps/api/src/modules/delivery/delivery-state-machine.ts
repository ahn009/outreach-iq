import type { DeliveryStatus } from "@outreach-iq/database";

import { ApplicationError } from "../../shared/errors/application-error.js";

const transitions: Readonly<Record<DeliveryStatus, readonly DeliveryStatus[]>> =
  {
    bounced: [],
    cancelled: [],
    clicked: ["bounced", "complained", "unsubscribed"],
    complained: [],
    deferred: ["queued", "cancelled", "failed"],
    delivered: ["opened", "clicked", "bounced", "complained", "unsubscribed"],
    failed: [],
    opened: ["clicked", "bounced", "complained", "unsubscribed"],
    pending: ["queued", "cancelled", "failed"],
    queued: ["sending", "deferred", "cancelled", "failed"],
    sending: ["sent", "deferred", "failed"],
    sent: ["delivered", "bounced", "complained", "unsubscribed"],
    unsubscribed: [],
  };

export class DeliveryStateMachine {
  public canTransition(
    current: DeliveryStatus,
    target: DeliveryStatus,
  ): boolean {
    return transitions[current].includes(target);
  }

  public assertTransition(
    current: DeliveryStatus,
    target: DeliveryStatus,
  ): void {
    if (!this.canTransition(current, target)) {
      throw new ApplicationError(
        "DELIVERY_TRANSITION_INVALID",
        `A ${current} delivery cannot transition to ${target}.`,
        409,
      );
    }
  }

  public isTerminal(status: DeliveryStatus): boolean {
    return transitions[status].length === 0;
  }
}
