import type { PromptDefinition } from "../../prompt-registry.js";
import {
  ctaOutputSchema,
  deliverabilityReviewOutputSchema,
  emailBodyOutputSchema,
  emailPlanOutputSchema,
  factVerificationOutputSchema,
  openingLineOutputSchema,
  qualityReviewOutputSchema,
  subjectLineOutputSchema,
} from "../email-intelligence.schemas.js";
import { createEmailPrompt } from "./prompt-factory.js";

export const emailIntelligencePrompts: readonly PromptDefinition[] = [
  createEmailPrompt({
    description: "Creates the canonical evidence-backed email plan.",
    instructions:
      "Plan the draft but do not write subject lines, openings, body copy, or signatures. Explicitly separate usable facts from prohibited claims.",
    key: "email-planning",
    name: "Email Planning Agent",
    outputSchema: emailPlanOutputSchema,
    variables: ["approvedIntelligence"],
  }),
  createEmailPrompt({
    description: "Generates ranked subject line candidates.",
    instructions:
      "Return concise subjects ranked best-first. Avoid clickbait, unsupported personalization, deceptive reply prefixes, and promotional spam language.",
    key: "subject-line",
    name: "Subject Line Agent",
    outputSchema: subjectLineOutputSchema,
    variables: ["approvedIntelligence", "emailPlan"],
  }),
  createEmailPrompt({
    description: "Generates evidence-backed opening candidates.",
    instructions:
      "Every opening requires supporting evidence. Never fabricate praise, events, recent activity, or mutual context.",
    key: "opening-line",
    name: "Opening Line Agent",
    outputSchema: openingLineOutputSchema,
    variables: ["approvedIntelligence", "emailPlan"],
  }),
  createEmailPrompt({
    description: "Generates ranked, low-friction CTA candidates.",
    instructions:
      "Create specific CTAs aligned with the plan. Do not claim availability, urgency, scarcity, or outcomes not present in evidence.",
    key: "cta-generator",
    name: "CTA Generator Agent",
    outputSchema: ctaOutputSchema,
    variables: ["approvedIntelligence", "emailPlan"],
  }),
  createEmailPrompt({
    description: "Writes the structured outreach body.",
    instructions:
      "Use the rank-1 subject, opening, and CTA as canonical selections. Keep sections concise, omit signatures, and attach evidence only to factual sections.",
    key: "email-writer",
    name: "Email Writer Agent",
    outputSchema: emailBodyOutputSchema,
    variables: [
      "approvedIntelligence",
      "emailPlan",
      "selectedSubject",
      "selectedOpening",
      "selectedCta",
    ],
  }),
  createEmailPrompt({
    description: "Verifies every factual sentence in the draft.",
    instructions:
      "Inspect every sentence. Mark factual sentences supported only when the supplied evidence directly supports them. Verification must fail if any factual sentence is unsupported.",
    key: "fact-verification",
    name: "Fact Verification Agent",
    outputSchema: factVerificationOutputSchema,
    variables: ["approvedIntelligence", "emailBody"],
  }),
  createEmailPrompt({
    description: "Reviews spam and deliverability characteristics.",
    instructions:
      "Assess capitalization, links, reading difficulty, promotional language, trigger terms, and CTA aggressiveness. Do not provide sending advice or modify the draft.",
    key: "deliverability-review",
    name: "Spam and Deliverability Review Agent",
    outputSchema: deliverabilityReviewOutputSchema,
    variables: ["emailBody", "ctaCandidates", "deterministicReview"],
  }),
  createEmailPrompt({
    description: "Produces the final quality and readiness assessment.",
    instructions:
      "Set readyForReview false when fact verification fails, hallucination risk is high, or deliverability risk is high. Do not rewrite the draft.",
    key: "quality-review",
    name: "Quality Review Agent",
    outputSchema: qualityReviewOutputSchema,
    variables: [
      "approvedIntelligence",
      "emailBody",
      "factVerification",
      "deliverabilityReview",
    ],
  }),
];
