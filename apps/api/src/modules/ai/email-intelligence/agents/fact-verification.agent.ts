import { EmailIntelligenceAgent } from "../email-intelligence.agent.js";
import type { EmailIntelligenceContextService } from "../email-intelligence-context.service.js";
import { factVerificationOutputSchema } from "../email-intelligence.schemas.js";

export const createFactVerificationAgent = (
  context: EmailIntelligenceContextService,
): EmailIntelligenceAgent =>
  new EmailIntelligenceAgent(
    {
      buildVariables: (_input, approved, dependencies) => ({
        approvedIntelligence: approved.upstreamArtifacts,
        emailBody: dependencies["email-writer"],
      }),
      dependencies: ["email-writer"],
      description:
        "Maps every factual statement to approved evidence and rejects unsupported claims.",
      estimatedCostUsd: 0.03,
      name: "fact-verification",
      outputSchema: factVerificationOutputSchema,
      producedOutputs: ["verificationResults"],
      responseSchemaName: "fact_verification",
    },
    context,
  );
