import { EmailIntelligenceAgent } from "../email-intelligence.agent.js";
import type { EmailIntelligenceContextService } from "../email-intelligence-context.service.js";
import { subjectLineOutputSchema } from "../email-intelligence.schemas.js";

export const createSubjectLineAgent = (
  context: EmailIntelligenceContextService,
): EmailIntelligenceAgent =>
  new EmailIntelligenceAgent(
    {
      buildVariables: (_input, approved, dependencies) => ({
        approvedIntelligence: approved.upstreamArtifacts,
        emailPlan: dependencies["email-planning"],
      }),
      dependencies: ["email-planning"],
      description: "Generates and ranks concise outreach subject candidates.",
      estimatedCostUsd: 0.02,
      name: "subject-line",
      outputSchema: subjectLineOutputSchema,
      producedOutputs: ["subjectCandidates"],
      responseSchemaName: "subject_lines",
    },
    context,
  );
