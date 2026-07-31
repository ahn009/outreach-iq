import type { EmailProvider } from "@outreach-iq/database";

export interface StandardProviderEvent {
  readonly eventId: string;
  readonly eventType:
    | "delivered"
    | "opened"
    | "clicked"
    | "bounced"
    | "deferred"
    | "complained"
    | "unsubscribed"
    | "failed"
    | "mailbox_history";
  readonly occurredAt: Date;
  readonly provider: EmailProvider;
  readonly providerMessageId: string | null;
  readonly safePayload: Readonly<Record<string, string>>;
}

export interface ProviderWebhookAdapter<Input> {
  verifyAndNormalize(input: Input): Promise<StandardProviderEvent>;
}
