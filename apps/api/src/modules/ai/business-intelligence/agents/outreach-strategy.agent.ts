import {
  BusinessIntelligenceAgent,
  companyEvidenceDependencyInput,
} from "../business-intelligence.agent.js";
import { outreachStrategyInputSchema } from "../common.schemas.js";
import type { BusinessIntelligenceContextService } from "../intelligence-context.service.js";
import {
  emptyOutreachStrategy,
  outreachStrategyOutputSchema,
} from "../strategy.schemas.js";

export const createOutreachStrategyAgent = (
  context: BusinessIntelligenceContextService,
): BusinessIntelligenceAgent =>
  new BusinessIntelligenceAgent(
    {
      buildVariables: (input, intelligenceContext, dependencyOutputs) => ({
        context: intelligenceContext,
        serviceCatalog: "serviceCatalog" in input ? input.serviceCatalog : [],
        upstream: dependencyOutputs,
      }),
      dependencies: [
        "company-profile",
        "pain-point-analysis",
        "opportunity-detection",
        "offer-matching",
        "contact-persona",
        "communication-style",
      ],
      description:
        "Creates an evidence-backed outreach plan without generating email content.",
      estimatedCostUsd: 0.06,
      fallback: emptyOutreachStrategy,
      inputSchema: outreachStrategyInputSchema,
      mapDependencyInput: (dependencyName, input) => {
        const common = companyEvidenceDependencyInput(input);
        if (dependencyName === "offer-matching") {
          return {
            ...common,
            serviceCatalog:
              "serviceCatalog" in input ? input.serviceCatalog : [],
          };
        }
        if (
          dependencyName === "contact-persona" ||
          dependencyName === "communication-style"
        ) {
          return { ...common, contactId: input.contactId };
        }
        return common;
      },
      name: "outreach-strategy",
      outputSchema: outreachStrategyOutputSchema,
      producedOutputs: [
        "primaryObjective",
        "recommendedTone",
        "personalizationThemes",
        "openingAngle",
        "valueProposition",
        "ctaStrategy",
        "objectionHandlingIdeas",
        "topicsToAvoid",
      ],
      promptKey: "outreach-strategy",
      promptVersionTag: "1.0.0",
      responseSchemaName: "outreach_strategy",
      routeKey: "outreach-strategy.standard",
    },
    context,
  );
