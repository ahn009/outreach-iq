import type { AiAgent } from "../../agent-contracts.js";
import type { BusinessIntelligenceContextService } from "../intelligence-context.service.js";
import { createCommunicationStyleAgent } from "./communication-style.agent.js";
import { createCompanyProfileAgent } from "./company-profile.agent.js";
import { createContactPersonaAgent } from "./contact-persona.agent.js";
import { createOfferMatchingAgent } from "./offer-matching.agent.js";
import { createOpportunityAgent } from "./opportunity.agent.js";
import { createOutreachStrategyAgent } from "./outreach-strategy.agent.js";
import { createPainPointAgent } from "./pain-point.agent.js";

export const createBusinessIntelligenceAgents = (
  context: BusinessIntelligenceContextService,
): readonly AiAgent[] => [
  createCompanyProfileAgent(context),
  createPainPointAgent(context),
  createOpportunityAgent(context),
  createOfferMatchingAgent(context),
  createContactPersonaAgent(context),
  createCommunicationStyleAgent(context),
  createOutreachStrategyAgent(context),
];
