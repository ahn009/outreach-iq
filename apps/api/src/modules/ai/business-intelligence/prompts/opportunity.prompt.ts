import { opportunityOutputSchema } from "../analysis.schemas.js";
import { createIntelligencePrompt } from "./prompt-factory.js";

export const opportunityPrompt = createIntelligencePrompt({
  description: "Detects evidence-backed business improvement opportunities.",
  instructions:
    "Prioritize observable gaps and state their business impact without promising outcomes.",
  key: "opportunity-detection",
  name: "Opportunity Detection Agent",
  outputSchema: opportunityOutputSchema,
  variables: [
    { description: "Tenant-validated evidence.", name: "context" },
    {
      description: "Validated company-profile and pain-point outputs.",
      name: "upstream",
    },
  ],
});
