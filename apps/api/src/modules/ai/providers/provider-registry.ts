import type { AiProvider } from "@outreach-iq/database";

import { AiRuntimeError } from "../ai.errors.js";
import type { AiProviderAdapter } from "./provider-contracts.js";

export class ProviderRegistry {
  private readonly providers = new Map<AiProvider, AiProviderAdapter>();

  public register(adapter: AiProviderAdapter): void {
    if (this.providers.has(adapter.provider)) {
      throw new AiRuntimeError(
        "AI_PROVIDER_DUPLICATE",
        `Provider ${adapter.provider} is already registered.`,
        "configuration",
        false,
      );
    }
    this.providers.set(adapter.provider, adapter);
  }

  public get(provider: AiProvider): AiProviderAdapter {
    const adapter = this.providers.get(provider);
    if (adapter === undefined) {
      throw new AiRuntimeError(
        "AI_PROVIDER_NOT_REGISTERED",
        `Provider ${provider} is not configured.`,
        "configuration",
        false,
      );
    }
    if (!adapter.ready) {
      throw new AiRuntimeError(
        "AI_PROVIDER_NOT_READY",
        `Provider ${provider} is not ready for execution.`,
        "configuration",
        false,
      );
    }
    return adapter;
  }

  public status(): readonly {
    readonly provider: AiProvider;
    readonly ready: boolean;
  }[] {
    return [...this.providers.values()]
      .map(({ provider, ready }) => ({ provider, ready }))
      .sort((left, right) => left.provider.localeCompare(right.provider));
  }
}
