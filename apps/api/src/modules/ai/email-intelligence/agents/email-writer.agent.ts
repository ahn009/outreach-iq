import { EmailIntelligenceAgent } from "../email-intelligence.agent.js";
import type { EmailIntelligenceContextService } from "../email-intelligence-context.service.js";
import { emailBodyOutputSchema } from "../email-intelligence.schemas.js";

export const createEmailWriterAgent = (
  context: EmailIntelligenceContextService,
): EmailIntelligenceAgent =>
  new EmailIntelligenceAgent(
    {
      buildVariables: (_input, approved, dependencies) => ({
        approvedIntelligence: approved.upstreamArtifacts,
        emailPlan: dependencies["email-planning"],
        selectedCta: dependencies["cta-generator"],
        selectedOpening: dependencies["opening-line"],
        selectedSubject: dependencies["subject-line"],
      }),
      dependencies: [
        "email-planning",
        "subject-line",
        "opening-line",
        "cta-generator",
      ],
      description:
        "Writes a structured outreach body without a signature or sending data.",
      estimatedCostUsd: 0.05,
      name: "email-writer",
      outputSchema: emailBodyOutputSchema,
      producedOutputs: ["emailBody"],
      responseSchemaName: "email_body",
    },
    context,
  );
