import type { AiAgent } from "../../agent-contracts.js";
import type { EmailIntelligenceContextService } from "../email-intelligence-context.service.js";
import { createCtaGeneratorAgent } from "./cta-generator.agent.js";
import { createDeliverabilityReviewAgent } from "./deliverability-review.agent.js";
import { createEmailPlanningAgent } from "./email-planning.agent.js";
import { createEmailWriterAgent } from "./email-writer.agent.js";
import { createFactVerificationAgent } from "./fact-verification.agent.js";
import { createOpeningLineAgent } from "./opening-line.agent.js";
import { createQualityReviewAgent } from "./quality-review.agent.js";
import { createSubjectLineAgent } from "./subject-line.agent.js";

export const createEmailIntelligenceAgents = (
  context: EmailIntelligenceContextService,
): readonly AiAgent[] => [
  createEmailPlanningAgent(context),
  createSubjectLineAgent(context),
  createOpeningLineAgent(context),
  createCtaGeneratorAgent(context),
  createEmailWriterAgent(context),
  createFactVerificationAgent(context),
  createDeliverabilityReviewAgent(context),
  createQualityReviewAgent(context),
];
