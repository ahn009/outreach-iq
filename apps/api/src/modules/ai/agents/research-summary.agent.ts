import { z } from "zod";

import type {
  AgentInvocation,
  AgentPreparationContext,
  AiAgent,
} from "../agent-contracts.js";
import { AiRuntimeError } from "../ai.errors.js";
import type { EvidenceContextService } from "../evidence-context.service.js";

export const researchSummaryInputSchema = z
  .object({
    companyId: z.uuid(),
    evidenceIds: z.array(z.uuid()).min(1).max(100),
  })
  .strict();

const researchHighlightSchema = z
  .object({
    claim: z.string().trim().min(1).max(1_000),
    confidence: z.number().min(0).max(1),
    evidenceIds: z.array(z.uuid()).min(1).max(20),
  })
  .strict();

export const researchSummaryOutputSchema = z
  .object({
    gaps: z.array(z.string().trim().min(1).max(500)).max(20),
    highlights: z.array(researchHighlightSchema).max(30),
    summary: z.string().trim().min(1).max(4_000),
  })
  .strict();

export class ResearchSummaryAgent implements AiAgent {
  public readonly inputSchema: z.ZodType<unknown> = researchSummaryInputSchema;
  public readonly outputSchema: z.ZodType<unknown> =
    researchSummaryOutputSchema;
  public readonly metadata = {
    approvalStatus: "not_required" as const,
    dependencies: [],
    description:
      "Produces a concise company research summary using only selected evidence-backed facts.",
    estimatedCostUsd: 0.03,
    name: "research-summary",
    producedOutputs: ["summary", "highlights", "gaps"],
    requiredInputs: ["companyId", "evidenceIds"],
    retryPolicy: {
      baseDelayMs: 500,
      maxAttempts: 3,
      maxDelayMs: 5_000,
      validationRetries: 1,
    },
    supportedModels: ["gpt-5.6-sol", "gpt-5.6-terra", "gpt-5.6-luna"],
    timeoutMs: 30_000,
    version: "1.0.0",
  };

  public constructor(private readonly evidence: EvidenceContextService) {}

  public async prepare(
    input: unknown,
    context: AgentPreparationContext,
  ): Promise<AgentInvocation> {
    const parsed = researchSummaryInputSchema.parse(input);
    const evidenceContext = await this.evidence.load(
      {
        organizationId: context.organizationId,
        workspaceId: context.workspaceId,
      },
      parsed.companyId,
      parsed.evidenceIds,
    );
    return {
      evidenceIds: parsed.evidenceIds,
      promptKey: "research-summary",
      promptVersionTag: "1.0.0",
      responseSchemaName: "research_summary",
      variables: {
        company: evidenceContext.company,
        facts: evidenceContext.facts,
      },
    };
  }

  public validateOutput(output: unknown, invocation: AgentInvocation): void {
    const parsed = researchSummaryOutputSchema.parse(output);
    const allowedEvidence = new Set(invocation.evidenceIds);
    if (
      parsed.highlights.some(({ evidenceIds }) =>
        evidenceIds.some((id) => !allowedEvidence.has(id)),
      )
    ) {
      throw new AiRuntimeError(
        "AI_OUTPUT_EVIDENCE_INVALID",
        "The model referenced evidence outside the approved execution context.",
        "validation",
        true,
      );
    }
  }

  public fallback(): z.output<typeof researchSummaryOutputSchema> {
    return {
      gaps: [
        "The configured AI provider did not produce a validated response.",
      ],
      highlights: [],
      summary:
        "A verified research summary is unavailable. Review the linked evidence directly.",
    };
  }
}
