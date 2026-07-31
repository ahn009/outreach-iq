import { outreachStrategyOutputSchema } from "../strategy.schemas.js";
import { createIntelligencePrompt } from "./prompt-factory.js";

export const outreachStrategyPrompt = createIntelligencePrompt({
  description: "Produces a structured, evidence-backed outreach strategy.",
  instructions:
    "Create strategy only; do not write an email, subject line, follow-up, or campaign content.",
  key: "outreach-strategy",
  name: "Outreach Strategy Agent",
  outputSchema: outreachStrategyOutputSchema,
  variables: [
    {
      description: "Tenant-validated contact and company evidence.",
      name: "context",
    },
    {
      description: "All validated upstream intelligence outputs.",
      name: "upstream",
    },
    {
      description: "Caller-supplied validated service catalog.",
      name: "serviceCatalog",
    },
  ],
});
