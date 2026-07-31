import type {
  AiModelRoute,
  AiModelRouteRepository,
  AiProvider,
  AiReasoningEffort,
  AiTenantScope,
} from "@outreach-iq/database";

import { AiRuntimeError } from "./ai.errors.js";

export interface ModelRouteDefinition {
  readonly agentName: string;
  readonly cachedInputCostPerMillion: number;
  readonly enabled: boolean;
  readonly inputCostPerMillion: number;
  readonly isDefault: boolean;
  readonly maxOutputTokens: number;
  readonly model: string;
  readonly outputCostPerMillion: number;
  readonly provider: AiProvider;
  readonly reasoningEffort: AiReasoningEffort;
  readonly routeKey: string;
}

export class ModelRouter {
  public constructor(
    private readonly repository: AiModelRouteRepository,
    private readonly defaults: readonly ModelRouteDefinition[],
  ) {}

  public async synchronize(scope: AiTenantScope): Promise<void> {
    for (const definition of this.defaults) {
      const existing = await this.repository.findByKey(
        scope,
        definition.routeKey,
      );
      if (existing === null) {
        try {
          await this.repository.create({ ...definition, ...scope });
        } catch (error: unknown) {
          const concurrentlyCreated = await this.repository.findByKey(
            scope,
            definition.routeKey,
          );
          if (concurrentlyCreated === null) throw error;
        }
      }
    }
  }

  public async select(
    scope: AiTenantScope,
    agentName: string,
    requestedRouteKey?: string,
  ): Promise<AiModelRoute> {
    if (requestedRouteKey !== undefined) {
      const requested = await this.repository.findByKey(
        scope,
        requestedRouteKey,
      );
      if (
        requested === null ||
        !requested.enabled ||
        requested.agentName !== agentName
      ) {
        throw new AiRuntimeError(
          "AI_MODEL_ROUTE_UNAVAILABLE",
          "The requested model route is unavailable for this agent.",
          "configuration",
          false,
        );
      }
      return requested;
    }
    const routes = await this.repository.listForAgent(scope, agentName);
    const selected = routes.find(({ isDefault }) => isDefault) ?? routes[0];
    if (selected === undefined) {
      throw new AiRuntimeError(
        "AI_MODEL_ROUTE_NOT_FOUND",
        `No model route is configured for agent ${agentName}.`,
        "configuration",
        false,
      );
    }
    return selected;
  }

  public list(scope: AiTenantScope): Promise<readonly AiModelRoute[]> {
    return this.repository.list(scope);
  }
}
