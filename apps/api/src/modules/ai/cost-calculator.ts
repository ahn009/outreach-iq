import type { AiModelRoute } from "@outreach-iq/database";

import type { ProviderUsage } from "./agent-contracts.js";

const tokensPerMillion = 1_000_000;

export interface CostCalculation {
  readonly estimatedCost: number;
  readonly pricingSnapshot: Readonly<Record<string, number | string>>;
}

export const calculateExecutionCost = (
  route: AiModelRoute,
  usage: ProviderUsage,
): CostCalculation => {
  const uncachedInputTokens = Math.max(
    0,
    usage.promptTokens - usage.cachedInputTokens,
  );
  const estimatedCost =
    (uncachedInputTokens * route.inputCostPerMillion +
      usage.cachedInputTokens * route.cachedInputCostPerMillion +
      usage.completionTokens * route.outputCostPerMillion) /
    tokensPerMillion;
  return {
    estimatedCost: Number(estimatedCost.toFixed(8)),
    pricingSnapshot: {
      cachedInputCostPerMillion: route.cachedInputCostPerMillion,
      inputCostPerMillion: route.inputCostPerMillion,
      model: route.model,
      outputCostPerMillion: route.outputCostPerMillion,
      provider: route.provider,
      routeKey: route.routeKey,
    },
  };
};
