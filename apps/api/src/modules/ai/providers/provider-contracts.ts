import type { AiProvider } from "@outreach-iq/database";

import type {
  ProviderStructuredRequest,
  ProviderStructuredResponse,
} from "../agent-contracts.js";

export interface AiProviderAdapter {
  readonly provider: AiProvider;
  readonly ready: boolean;
  generateStructured(
    request: ProviderStructuredRequest,
  ): Promise<ProviderStructuredResponse>;
}
