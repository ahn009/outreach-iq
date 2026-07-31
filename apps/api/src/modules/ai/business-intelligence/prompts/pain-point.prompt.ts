import { painPointOutputSchema } from "../analysis.schemas.js";
import { createIntelligencePrompt } from "./prompt-factory.js";

export const painPointPrompt = createIntelligencePrompt({
  description:
    "Identifies carefully qualified, evidence-supported pain points.",
  instructions:
    "Do not present a possible issue as fact. Mark uncertain items requires_confirmation and exclude unsupported speculation.",
  key: "pain-point-analysis",
  name: "Pain Point Analysis Agent",
  outputSchema: painPointOutputSchema,
  variables: [
    { description: "Tenant-validated evidence.", name: "context" },
    { description: "Validated upstream company profile.", name: "upstream" },
  ],
});
