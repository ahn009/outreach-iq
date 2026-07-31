import { opportunityOutputSchema } from "../analysis.schemas.js";
import {
  BusinessIntelligenceAgent,
  companyEvidenceDependencyInput,
} from "../business-intelligence.agent.js";
import { companyEvidenceInputSchema } from "../common.schemas.js";
import type { BusinessIntelligenceContextService } from "../intelligence-context.service.js";

export const createOpportunityAgent = (
  context: BusinessIntelligenceContextService,
): BusinessIntelligenceAgent =>
  new BusinessIntelligenceAgent(
    {
      buildVariables: (_input, intelligenceContext, dependencyOutputs) => ({
        context: intelligenceContext,
        upstream: dependencyOutputs,
      }),
      dependencies: ["company-profile", "pain-point-analysis"],
      description:
        "Detects and prioritizes observable business improvement opportunities.",
      estimatedCostUsd: 0.04,
      fallback: () => ({
        analysisStatus: "insufficient_evidence",
        opportunities: [],
      }),
      inputSchema: companyEvidenceInputSchema,
      mapDependencyInput: (_dependencyName, input) =>
        companyEvidenceDependencyInput(input),
      name: "opportunity-detection",
      outputSchema: opportunityOutputSchema,
      producedOutputs: ["opportunities"],
      promptKey: "opportunity-detection",
      promptVersionTag: "1.0.0",
      responseSchemaName: "opportunity_detection",
      routeKey: "opportunity-detection.standard",
    },
    context,
  );
