import { offerMatchingOutputSchema } from "../analysis.schemas.js";
import {
  BusinessIntelligenceAgent,
  companyEvidenceDependencyInput,
} from "../business-intelligence.agent.js";
import { offerMatchingInputSchema } from "../common.schemas.js";
import type { BusinessIntelligenceContextService } from "../intelligence-context.service.js";

export const createOfferMatchingAgent = (
  context: BusinessIntelligenceContextService,
): BusinessIntelligenceAgent =>
  new BusinessIntelligenceAgent(
    {
      buildVariables: (input, intelligenceContext, dependencyOutputs) => ({
        context: intelligenceContext,
        serviceCatalog: "serviceCatalog" in input ? input.serviceCatalog : [],
        upstream: dependencyOutputs,
      }),
      dependencies: ["opportunity-detection"],
      description:
        "Matches explicit user services to specific evidence-supported opportunities.",
      estimatedCostUsd: 0.04,
      fallback: () => ({
        analysisStatus: "insufficient_evidence",
        recommendations: [],
      }),
      inputSchema: offerMatchingInputSchema,
      mapDependencyInput: (_dependencyName, input) =>
        companyEvidenceDependencyInput(input),
      name: "offer-matching",
      outputSchema: offerMatchingOutputSchema,
      producedOutputs: ["recommendations"],
      promptKey: "offer-matching",
      promptVersionTag: "1.0.0",
      responseSchemaName: "offer_matching",
      routeKey: "offer-matching.standard",
    },
    context,
  );
