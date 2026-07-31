import { communicationStylePrompt } from "./communication-style.prompt.js";
import { companyProfilePrompt } from "./company-profile.prompt.js";
import { contactPersonaPrompt } from "./contact-persona.prompt.js";
import { offerMatchingPrompt } from "./offer-matching.prompt.js";
import { opportunityPrompt } from "./opportunity.prompt.js";
import { outreachStrategyPrompt } from "./outreach-strategy.prompt.js";
import { painPointPrompt } from "./pain-point.prompt.js";

export const businessIntelligencePrompts = [
  companyProfilePrompt,
  painPointPrompt,
  opportunityPrompt,
  offerMatchingPrompt,
  contactPersonaPrompt,
  communicationStylePrompt,
  outreachStrategyPrompt,
] as const;
