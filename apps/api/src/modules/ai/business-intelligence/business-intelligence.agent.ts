import type { z } from "zod";

import type {
  AgentInvocation,
  AgentPreparationContext,
  AiAgent,
} from "../agent-contracts.js";
import { AiRuntimeError } from "../ai.errors.js";
import type { BusinessIntelligenceContextService } from "./intelligence-context.service.js";
import { assertApprovedEvidenceReferences } from "./common.schemas.js";

interface BusinessIntelligenceInput {
  readonly companyId: string;
  readonly contactId?: string | undefined;
  readonly evidenceIds: readonly string[];
}

export interface BusinessIntelligenceAgentDefinition {
  readonly dependencies: readonly string[];
  readonly description: string;
  readonly estimatedCostUsd: number;
  readonly inputSchema: z.ZodType<BusinessIntelligenceInput>;
  readonly name: string;
  readonly outputSchema: z.ZodType<unknown>;
  readonly producedOutputs: readonly string[];
  readonly promptKey: string;
  readonly promptVersionTag: string;
  readonly responseSchemaName: string;
  readonly routeKey: string;
  buildVariables(
    input: BusinessIntelligenceInput,
    context: Awaited<ReturnType<BusinessIntelligenceContextService["load"]>>,
    dependencyOutputs: Readonly<Record<string, unknown>>,
  ): Readonly<Record<string, unknown>>;
  fallback(): unknown;
  mapDependencyInput(
    dependencyName: string,
    input: BusinessIntelligenceInput,
  ): unknown;
}

export class BusinessIntelligenceAgent implements AiAgent {
  public readonly inputSchema: z.ZodType<unknown>;
  public readonly metadata;
  public readonly outputSchema: z.ZodType<unknown>;

  public constructor(
    private readonly definition: BusinessIntelligenceAgentDefinition,
    private readonly contextService: BusinessIntelligenceContextService,
  ) {
    this.inputSchema = definition.inputSchema;
    this.outputSchema = definition.outputSchema;
    this.metadata = {
      approvalStatus: "not_required" as const,
      dependencies: definition.dependencies,
      description: definition.description,
      estimatedCostUsd: definition.estimatedCostUsd,
      name: definition.name,
      producedOutputs: definition.producedOutputs,
      requiredInputs: ["companyId", "evidenceIds"],
      retryPolicy: {
        baseDelayMs: 500,
        maxAttempts: 3,
        maxDelayMs: 5_000,
        validationRetries: 1,
      },
      supportedModels: ["gpt-5.6-sol", "gpt-5.6-terra", "gpt-5.6-luna"],
      timeoutMs: 45_000,
      version: "1.0.0",
    };
  }

  public async prepare(
    input: unknown,
    context: AgentPreparationContext,
  ): Promise<AgentInvocation> {
    const parsed = this.definition.inputSchema.parse(input);
    const intelligenceContext = await this.contextService.load(
      {
        organizationId: context.organizationId,
        workspaceId: context.workspaceId,
      },
      parsed.companyId,
      parsed.evidenceIds,
      parsed.contactId ?? null,
    );
    return {
      evidenceIds: [...new Set(parsed.evidenceIds)],
      promptKey: this.definition.promptKey,
      promptVersionTag: this.definition.promptVersionTag,
      responseSchemaName: this.definition.responseSchemaName,
      routeKey: this.definition.routeKey,
      variables: this.definition.buildVariables(
        parsed,
        intelligenceContext,
        context.dependencyOutputs,
      ),
    };
  }

  public fallback(): unknown {
    return this.definition.fallback();
  }

  public mapDependencyInput(dependencyName: string, input: unknown): unknown {
    return this.definition.mapDependencyInput(
      dependencyName,
      this.definition.inputSchema.parse(input),
    );
  }

  public validateOutput(output: unknown, invocation: AgentInvocation): void {
    try {
      assertApprovedEvidenceReferences(output, invocation.evidenceIds);
    } catch {
      throw new AiRuntimeError(
        "AI_OUTPUT_EVIDENCE_INVALID",
        "The model referenced evidence outside the approved execution context.",
        "validation",
        true,
      );
    }
  }
}

export const companyEvidenceDependencyInput = (
  input: BusinessIntelligenceInput,
) => ({
  companyId: input.companyId,
  evidenceIds: input.evidenceIds,
});
