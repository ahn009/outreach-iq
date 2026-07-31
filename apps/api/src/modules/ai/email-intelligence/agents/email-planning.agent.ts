import { EmailIntelligenceAgent } from "../email-intelligence.agent.js";
import type { EmailIntelligenceContextService } from "../email-intelligence-context.service.js";
import { emailPlanOutputSchema } from "../email-intelligence.schemas.js";

export const createEmailPlanningAgent = (
  context: EmailIntelligenceContextService,
): EmailIntelligenceAgent =>
  new EmailIntelligenceAgent(
    {
      buildVariables: (_input, approved) => ({
        approvedIntelligence: approved.upstreamArtifacts,
      }),
      dependencies: [],
      description:
        "Creates the canonical evidence-bound plan used by all draft agents.",
      estimatedCostUsd: 0.04,
      name: "email-planning",
      outputSchema: emailPlanOutputSchema,
      producedOutputs: ["emailPlan"],
      responseSchemaName: "email_plan",
    },
    context,
  );
