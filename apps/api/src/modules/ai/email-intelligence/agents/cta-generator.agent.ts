import { EmailIntelligenceAgent } from "../email-intelligence.agent.js";
import type { EmailIntelligenceContextService } from "../email-intelligence-context.service.js";
import { ctaOutputSchema } from "../email-intelligence.schemas.js";

export const createCtaGeneratorAgent = (
  context: EmailIntelligenceContextService,
): EmailIntelligenceAgent =>
  new EmailIntelligenceAgent(
    {
      buildVariables: (_input, approved, dependencies) => ({
        approvedIntelligence: approved.upstreamArtifacts,
        emailPlan: dependencies["email-planning"],
      }),
      dependencies: ["email-planning"],
      description: "Generates ranked CTA options with friction estimates.",
      estimatedCostUsd: 0.02,
      name: "cta-generator",
      outputSchema: ctaOutputSchema,
      producedOutputs: ["ctaCandidates"],
      responseSchemaName: "cta_options",
    },
    context,
  );
