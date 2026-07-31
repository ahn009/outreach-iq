import { painPointOutputSchema } from "../analysis.schemas.js";
import {
  BusinessIntelligenceAgent,
  companyEvidenceDependencyInput,
} from "../business-intelligence.agent.js";
import { companyEvidenceInputSchema } from "../common.schemas.js";
import type { BusinessIntelligenceContextService } from "../intelligence-context.service.js";

export const createPainPointAgent = (
  context: BusinessIntelligenceContextService,
): BusinessIntelligenceAgent =>
  new BusinessIntelligenceAgent(
    {
      buildVariables: (_input, intelligenceContext, dependencyOutputs) => ({
        context: intelligenceContext,
        upstream: dependencyOutputs,
      }),
      dependencies: ["company-profile"],
      description:
        "Identifies qualified operational, marketing, sales, technical, and customer-experience pain points.",
      estimatedCostUsd: 0.04,
      fallback: () => ({
        analysisStatus: "insufficient_evidence",
        painPoints: [],
      }),
      inputSchema: companyEvidenceInputSchema,
      mapDependencyInput: (_dependencyName, input) =>
        companyEvidenceDependencyInput(input),
      name: "pain-point-analysis",
      outputSchema: painPointOutputSchema,
      producedOutputs: ["painPoints"],
      promptKey: "pain-point-analysis",
      promptVersionTag: "1.0.0",
      responseSchemaName: "pain_point_analysis",
      routeKey: "pain-point-analysis.standard",
    },
    context,
  );
