import { EmailIntelligenceAgent } from "../email-intelligence.agent.js";
import { AiRuntimeError } from "../../ai.errors.js";
import type { EmailIntelligenceContextService } from "../email-intelligence-context.service.js";
import { DeliverabilityAnalyzer } from "../deliverability-analyzer.js";
import { deliverabilityReviewOutputSchema } from "../email-intelligence.schemas.js";

export const createDeliverabilityReviewAgent = (
  context: EmailIntelligenceContextService,
): EmailIntelligenceAgent => {
  const analyzer = new DeliverabilityAnalyzer();
  return new EmailIntelligenceAgent(
    {
      buildVariables: (_input, _approved, dependencies) => ({
        ctaCandidates: dependencies["cta-generator"],
        deterministicReview: analyzer.analyze(dependencies["email-writer"]),
        emailBody: dependencies["email-writer"],
      }),
      dependencies: ["email-writer", "cta-generator"],
      description:
        "Reviews draft language and structure for spam and deliverability risk.",
      estimatedCostUsd: 0.02,
      name: "deliverability-review",
      outputSchema: deliverabilityReviewOutputSchema,
      producedOutputs: ["deliverabilityReview"],
      responseSchemaName: "deliverability_review",
      validateOutput: (output, invocation) => {
        const reviewed = deliverabilityReviewOutputSchema.parse(output);
        const deterministic = invocation.variables["deterministicReview"];
        const expected = analyzer.analyze(invocation.variables["emailBody"]);
        if (
          deterministic === undefined ||
          reviewed.linkCount !== expected.linkCount ||
          reviewed.excessiveCapitalization !== expected.excessiveCapitalization
        ) {
          throw new AiRuntimeError(
            "EMAIL_DELIVERABILITY_METRICS_INVALID",
            "Deliverability output conflicts with deterministic analysis.",
            "validation",
            true,
          );
        }
      },
    },
    context,
  );
};
