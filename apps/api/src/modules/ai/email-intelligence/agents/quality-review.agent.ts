import { EmailIntelligenceAgent } from "../email-intelligence.agent.js";
import type { EmailIntelligenceContextService } from "../email-intelligence-context.service.js";
import { qualityReviewOutputSchema } from "../email-intelligence.schemas.js";

export const createQualityReviewAgent = (
  context: EmailIntelligenceContextService,
): EmailIntelligenceAgent =>
  new EmailIntelligenceAgent(
    {
      buildVariables: (_input, approved, dependencies) => ({
        approvedIntelligence: approved.upstreamArtifacts,
        deliverabilityReview: dependencies["deliverability-review"],
        emailBody: dependencies["email-writer"],
        factVerification: dependencies["fact-verification"],
      }),
      dependencies: [
        "email-writer",
        "fact-verification",
        "deliverability-review",
      ],
      description:
        "Produces the final evidence, quality, grammar, and readiness assessment.",
      estimatedCostUsd: 0.03,
      name: "quality-review",
      outputSchema: qualityReviewOutputSchema,
      producedOutputs: ["qualityReview"],
      responseSchemaName: "quality_review",
    },
    context,
  );
