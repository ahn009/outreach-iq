import { EmailIntelligenceAgent } from "../email-intelligence.agent.js";
import type { EmailIntelligenceContextService } from "../email-intelligence-context.service.js";
import { openingLineOutputSchema } from "../email-intelligence.schemas.js";

export const createOpeningLineAgent = (
  context: EmailIntelligenceContextService,
): EmailIntelligenceAgent =>
  new EmailIntelligenceAgent(
    {
      buildVariables: (_input, approved, dependencies) => ({
        approvedIntelligence: approved.upstreamArtifacts,
        emailPlan: dependencies["email-planning"],
      }),
      dependencies: ["email-planning"],
      description:
        "Generates ranked personalized openings using only approved evidence.",
      estimatedCostUsd: 0.025,
      name: "opening-line",
      outputSchema: openingLineOutputSchema,
      producedOutputs: ["openingCandidates"],
      responseSchemaName: "opening_lines",
    },
    context,
  );
