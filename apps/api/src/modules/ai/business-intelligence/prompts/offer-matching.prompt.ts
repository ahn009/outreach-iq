import { offerMatchingOutputSchema } from "../analysis.schemas.js";
import { createIntelligencePrompt } from "./prompt-factory.js";

export const offerMatchingPrompt = createIntelligencePrompt({
  description: "Matches explicit user services to supported opportunities.",
  instructions:
    "Recommend only supplied services, only when a specific evidence-supported opportunity creates a credible fit.",
  key: "offer-matching",
  name: "Offer Matching Agent",
  outputSchema: offerMatchingOutputSchema,
  variables: [
    { description: "Tenant-validated evidence.", name: "context" },
    { description: "Validated opportunity output.", name: "upstream" },
    {
      description: "Caller-supplied validated service catalog.",
      name: "serviceCatalog",
    },
  ],
});
