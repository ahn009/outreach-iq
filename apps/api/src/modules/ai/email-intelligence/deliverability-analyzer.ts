import { z } from "zod";

import {
  emailBodyOutputSchema,
  type EmailBodyOutput,
} from "./email-intelligence.schemas.js";

const spamTerms = [
  "act now",
  "buy now",
  "free money",
  "guaranteed",
  "limited time",
  "no obligation",
  "risk free",
  "urgent",
] as const;

const aggressiveCtaTerms = [
  "book now",
  "buy now",
  "call now",
  "must",
  "schedule immediately",
] as const;

export const deterministicDeliverabilitySchema = z
  .object({
    ctaAggressiveness: z.enum(["soft", "balanced", "aggressive"]),
    excessiveCapitalization: z.boolean(),
    linkCount: z.number().int().nonnegative(),
    readingDifficulty: z.enum(["easy", "moderate", "difficult"]),
    spamTriggerWords: z.array(z.string()),
  })
  .strict();

export type DeterministicDeliverability = z.output<
  typeof deterministicDeliverabilitySchema
>;

const bodyText = (body: EmailBodyOutput): string =>
  [
    body.opening.text,
    body.context.text,
    body.opportunity.text,
    body.value.text,
    body.cta.text,
    body.closing.text,
  ].join(" ");

export class DeliverabilityAnalyzer {
  public analyze(input: unknown): DeterministicDeliverability {
    const body = emailBodyOutputSchema.parse(input);
    const text = bodyText(body);
    const lower = text.toLowerCase();
    const links = text.match(/\bhttps?:\/\/[^\s]+/giu) ?? [];
    const capitalizedWords = text.match(/\b[A-Z]{4,}\b/gu) ?? [];
    const words = text.match(/\b[\p{L}\p{N}'-]+\b/gu) ?? [];
    const sentences = text
      .split(/[.!?]+/u)
      .map((sentence) => sentence.trim())
      .filter(Boolean);
    const wordsPerSentence = words.length / Math.max(sentences.length, 1);
    const aggressive = aggressiveCtaTerms.some((term) => lower.includes(term));
    const soft =
      /\b(open to|would it be useful|worth exploring|interested)\b/iu.test(
        body.cta.text,
      );
    return {
      ctaAggressiveness: aggressive ? "aggressive" : soft ? "soft" : "balanced",
      excessiveCapitalization:
        capitalizedWords.length > Math.max(1, Math.floor(words.length * 0.05)),
      linkCount: links.length,
      readingDifficulty:
        wordsPerSentence > 24
          ? "difficult"
          : wordsPerSentence > 16
            ? "moderate"
            : "easy",
      spamTriggerWords: spamTerms.filter((term) => lower.includes(term)),
    };
  }
}
