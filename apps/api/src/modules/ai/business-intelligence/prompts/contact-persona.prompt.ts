import { contactPersonaOutputSchema } from "../strategy.schemas.js";
import { createIntelligencePrompt } from "./prompt-factory.js";

export const contactPersonaPrompt = createIntelligencePrompt({
  description: "Builds a qualified contact decision persona.",
  instructions:
    "Use the contact job title and evidence-backed company context. Describe priorities as likely, not certain.",
  key: "contact-persona",
  name: "Contact Persona Agent",
  outputSchema: contactPersonaOutputSchema,
  variables: [
    {
      description: "Tenant-validated contact and company evidence.",
      name: "context",
    },
    { description: "Validated company profile.", name: "upstream" },
  ],
});
