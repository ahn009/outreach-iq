import type {
  DeliveryRepositories,
  DeliveryWebhookEvent,
} from "@outreach-iq/database";

import type { GmailWebhookAdapter } from "./providers/gmail/gmail-webhook.adapter.js";

export interface DeliveryWebhookPublisher {
  publishWebhook(
    event: DeliveryWebhookEvent,
    correlationId: string,
  ): Promise<void>;
}

export interface GmailWebhookRequest {
  readonly authorizationHeader: string | undefined;
  readonly body: unknown;
  readonly correlationId: string;
}

export interface GmailWebhookResult {
  readonly accepted: true;
  readonly persisted: boolean;
}

export class DeliveryWebhookService {
  public constructor(
    private readonly repositories: DeliveryRepositories,
    private readonly gmail: GmailWebhookAdapter,
    private readonly publisher: DeliveryWebhookPublisher,
  ) {}

  public async receiveGmail(
    request: GmailWebhookRequest,
  ): Promise<GmailWebhookResult> {
    const event = await this.gmail.verifyAndNormalize({
      authorizationHeader: request.authorizationHeader,
      body: request.body,
    });
    const emailAddress = event.safePayload.emailAddress;
    if (emailAddress === undefined) {
      return { accepted: true, persisted: false };
    }
    const sender =
      await this.repositories.senderIdentities.findActiveByProviderEmail(
        "gmail",
        emailAddress,
      );
    if (sender === null) {
      return { accepted: true, persisted: false };
    }
    const existing = await this.repositories.webhooks.findByProviderEvent(
      "gmail",
      event.eventId,
    );
    const persisted =
      existing ??
      (await this.repositories.webhooks.create({
        deliveryId: null,
        eventType: event.eventType,
        occurredAt: event.occurredAt,
        organizationId: sender.organizationId,
        payload: event.safePayload,
        provider: "gmail",
        providerEventId: event.eventId,
        providerMessageId: null,
        workspaceId: sender.workspaceId,
      }));
    if (persisted.status === "received") {
      await this.publisher.publishWebhook(persisted, request.correlationId);
    }
    return { accepted: true, persisted: existing === null };
  }
}
