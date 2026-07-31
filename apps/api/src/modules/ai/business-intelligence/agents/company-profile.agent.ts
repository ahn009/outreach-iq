import {
  BusinessIntelligenceAgent,
  companyEvidenceDependencyInput,
} from "../business-intelligence.agent.js";
import {
  companyProfileOutputSchema,
  emptyCompanyProfile,
} from "../company-profile.schemas.js";
import { companyEvidenceInputSchema } from "../common.schemas.js";
import type { BusinessIntelligenceContextService } from "../intelligence-context.service.js";

export const createCompanyProfileAgent = (
  context: BusinessIntelligenceContextService,
): BusinessIntelligenceAgent =>
  new BusinessIntelligenceAgent(
    {
      buildVariables: (_input, intelligenceContext) => ({
        context: intelligenceContext,
      }),
      dependencies: [],
      description:
        "Builds an evidence-backed company, market, maturity, technology, and online-presence profile.",
      estimatedCostUsd: 0.05,
      fallback: emptyCompanyProfile,
      inputSchema: companyEvidenceInputSchema,
      mapDependencyInput: (_dependencyName, input) =>
        companyEvidenceDependencyInput(input),
      name: "company-profile",
      outputSchema: companyProfileOutputSchema,
      producedOutputs: [
        "companySummary",
        "industry",
        "productsAndServices",
        "targetAudience",
        "businessModel",
        "geographicFootprint",
        "companyMaturity",
        "technologyIndicators",
        "marketingMaturity",
        "onlinePresence",
      ],
      promptKey: "company-profile",
      promptVersionTag: "1.0.0",
      responseSchemaName: "company_profile",
      routeKey: "company-profile.standard",
    },
    context,
  );
