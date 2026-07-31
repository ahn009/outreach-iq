import {
  BusinessIntelligenceAgent,
  companyEvidenceDependencyInput,
} from "../business-intelligence.agent.js";
import { contactPersonaInputSchema } from "../common.schemas.js";
import type { BusinessIntelligenceContextService } from "../intelligence-context.service.js";
import {
  contactPersonaOutputSchema,
  emptyContactPersona,
} from "../strategy.schemas.js";

export const createContactPersonaAgent = (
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
        "Infers a qualified contact decision persona from CRM context and company evidence.",
      estimatedCostUsd: 0.04,
      fallback: emptyContactPersona,
      inputSchema: contactPersonaInputSchema,
      mapDependencyInput: (_dependencyName, input) =>
        companyEvidenceDependencyInput(input),
      name: "contact-persona",
      outputSchema: contactPersonaOutputSchema,
      producedOutputs: [
        "personaSummary",
        "decisionPriorities",
        "communicationPreferences",
        "likelyConcerns",
        "buyingMotivations",
      ],
      promptKey: "contact-persona",
      promptVersionTag: "1.0.0",
      responseSchemaName: "contact_persona",
      routeKey: "contact-persona.standard",
    },
    context,
  );
