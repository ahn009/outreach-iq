import { communicationStyleOutputSchema } from "../strategy.schemas.js";
import { createIntelligencePrompt } from "./prompt-factory.js";

export const communicationStylePrompt = createIntelligencePrompt({
  description: "Recommends an evidence-qualified communication style.",
  instructions:
    "Base formality, length, depth, reading level, CTA strength, and tone on the supplied persona and company evidence.",
  key: "communication-style",
  name: "Communication Style Agent",
  outputSchema: communicationStyleOutputSchema,
  variables: [
    {
      description: "Tenant-validated contact and company evidence.",
      name: "context",
    },
    {
      description: "Validated company-profile and persona outputs.",
      name: "upstream",
    },
  ],
});
