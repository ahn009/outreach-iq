import type { EmailProvider } from "@outreach-iq/database";

export interface ProviderCapabilities {
  readonly deliveryEvents: boolean;
  readonly messageThreads: boolean;
  readonly openEvents: boolean;
  readonly providerScheduling: boolean;
  readonly signedWebhooks: boolean;
}

export interface ProviderCredential {
  readonly accessToken: string;
}

export interface ProviderMessage {
  readonly bodyHtml: string;
  readonly bodyText: string;
  readonly deliveryId: string;
  readonly recipientEmail: string;
  readonly recipientName: string | null;
  readonly senderDisplayName: string;
  readonly senderEmail: string;
  readonly stableMessageId: string;
  readonly subject: string;
  readonly unsubscribeUrl: string;
}

export interface ProviderSendResult {
  readonly latencyMs: number;
  readonly providerMessageId: string;
  readonly providerResponse: Readonly<Record<string, string>>;
  readonly providerThreadId: string | null;
}

export interface EmailProviderAdapter {
  readonly capabilities: ProviderCapabilities;
  readonly provider: EmailProvider;
  send(
    message: ProviderMessage,
    credential: ProviderCredential,
    signal?: AbortSignal,
  ): Promise<ProviderSendResult>;
}

export interface ProviderRegistry {
  get(provider: EmailProvider): EmailProviderAdapter;
}

export class StaticProviderRegistry implements ProviderRegistry {
  private readonly adapters: ReadonlyMap<EmailProvider, EmailProviderAdapter>;

  public constructor(adapters: readonly EmailProviderAdapter[]) {
    const registry = new Map<EmailProvider, EmailProviderAdapter>();
    for (const adapter of adapters) {
      if (registry.has(adapter.provider)) {
        throw new Error(`Duplicate ${adapter.provider} email provider.`);
      }
      registry.set(adapter.provider, adapter);
    }
    this.adapters = registry;
  }

  public get(provider: EmailProvider): EmailProviderAdapter {
    const adapter = this.adapters.get(provider);
    if (adapter === undefined) {
      throw new Error(`The ${provider} email provider is not configured.`);
    }
    return adapter;
  }
}
