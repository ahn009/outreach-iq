import {
  BusinessIntelligenceAgent,
  companyEvidenceDependencyInput,
} from "../business-intelligence.agent.js";
import { contactPersonaInputSchema } from "../common.schemas.js";
import type { BusinessIntelligenceContextService } from "../intelligence-context.service.js";
import {
  communicationStyleOutputSchema,
  emptyCommunicationStyle,
} from "../strategy.schemas.js";

export const createCommunicationStyleAgent = (
  context: BusinessIntelligenceContextService,
): BusinessIntelligenceAgent =>
  new BusinessIntelligenceAgent(
    {
      buildVariables: (_input, intelligenceContext, dependencyOutputs) => ({
        context: intelligenceContext,
        upstream: dependencyOutputs,
      }),
      dependencies: ["company-profile", "contact-persona"],
      description:
        "Recommends formality, length, depth, reading level, CTA strength, and emotional tone.",
      estimatedCostUsd: 0.03,
      fallback: emptyCommunicationStyle,
      inputSchema: contactPersonaInputSchema,
      mapDependencyInput: (dependencyName, input) =>
        dependencyName === "contact-persona"
          ? {
              ...companyEvidenceDependencyInput(input),
              contactId: input.contactId,
            }
          : companyEvidenceDependencyInput(input),
      name: "communication-style",
      outputSchema: communicationStyleOutputSchema,
      producedOutputs: [
        "formality",
        "emailLength",
        "technicalDepth",
        "readingLevel",
        "ctaStrength",
        "emotionalTone",
      ],
      promptKey: "communication-style",
      promptVersionTag: "1.0.0",
      responseSchemaName: "communication_style",
      routeKey: "communication-style.standard",
    },
    context,
  );
