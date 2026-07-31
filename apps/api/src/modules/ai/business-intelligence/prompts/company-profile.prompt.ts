import { companyProfileOutputSchema } from "../company-profile.schemas.js";
import { createIntelligencePrompt } from "./prompt-factory.js";

export const companyProfilePrompt = createIntelligencePrompt({
  description: "Builds a comprehensive evidence-backed company profile.",
  instructions:
    "Describe the company, market, maturity, technology, marketing, and online presence. Scores and classifications must include evidence.",
  key: "company-profile",
  name: "Company Profile Agent",
  outputSchema: companyProfileOutputSchema,
  variables: [
    {
      description: "Tenant-validated company facts and evidence.",
      name: "context",
    },
  ],
});
