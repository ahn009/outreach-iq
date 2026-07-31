import type { z } from "zod";

import type {
  AgentInvocation,
  AgentPreparationContext,
  AiAgent,
} from "../agent-contracts.js";
import { AiRuntimeError } from "../ai.errors.js";
import { assertApprovedEvidenceReferences } from "../business-intelligence/common.schemas.js";
import type { EmailIntelligenceContextService } from "./email-intelligence-context.service.js";
import {
  emailAgentInputSchema,
  type EmailAgentInput,
} from "./email-intelligence.schemas.js";

export interface EmailIntelligenceAgentDefinition {
  readonly dependencies: readonly string[];
  readonly description: string;
  readonly estimatedCostUsd: number;
  readonly name: string;
  readonly outputSchema: z.ZodType<unknown>;
  readonly producedOutputs: readonly string[];
  readonly responseSchemaName: string;
  buildVariables(
    input: EmailAgentInput,
    approvedContext: Awaited<
      ReturnType<EmailIntelligenceContextService["load"]>
    >,
    dependencyOutputs: Readonly<Record<string, unknown>>,
  ): Readonly<Record<string, unknown>>;
  validateOutput?(
    output: unknown,
    invocation: AgentInvocation,
  ): Promise<void> | void;
}

export class EmailIntelligenceAgent implements AiAgent {
  public readonly inputSchema = emailAgentInputSchema;
  public readonly metadata;
  public readonly outputSchema: z.ZodType<unknown>;

  public constructor(
    private readonly definition: EmailIntelligenceAgentDefinition,
    private readonly contextService: EmailIntelligenceContextService,
  ) {
    this.outputSchema = definition.outputSchema;
    this.metadata = {
      approvalStatus: "pending" as const,
      dependencies: definition.dependencies,
      description: definition.description,
      estimatedCostUsd: definition.estimatedCostUsd,
      name: definition.name,
      producedOutputs: definition.producedOutputs,
      requiredInputs: ["strategyArtifactId"],
      retryPolicy: {
        baseDelayMs: 500,
        maxAttempts: 3,
        maxDelayMs: 5_000,
        validationRetries: 1,
      },
      supportedModels: ["gpt-5.6-sol", "gpt-5.6-terra"],
      timeoutMs: 45_000,
      version: "1.0.0",
    };
  }

  public async prepare(
    input: unknown,
    context: AgentPreparationContext,
  ): Promise<AgentInvocation> {
    const parsed = this.inputSchema.parse(input);
    const approvedContext = await this.contextService.load(
      {
        organizationId: context.organizationId,
        workspaceId: context.workspaceId,
      },
      parsed.strategyArtifactId,
    );
    if (
      approvedContext.companyId !== parsed.companyId ||
      approvedContext.contactId !== parsed.contactId
    ) {
      throw new AiRuntimeError(
        "EMAIL_STRATEGY_TARGET_MISMATCH",
        "The strategy target does not match the server-resolved draft target.",
        "validation",
        false,
      );
    }
    return {
      evidenceIds: approvedContext.evidenceIds,
      promptKey: this.definition.name,
      promptVersionTag: "1.0.0",
      responseSchemaName: this.definition.responseSchemaName,
      routeKey: `${this.definition.name}.standard`,
      variables: this.definition.buildVariables(
        parsed,
        approvedContext,
        context.dependencyOutputs,
      ),
    };
  }

  public mapDependencyInput(_dependencyName: string, input: unknown): unknown {
    return this.inputSchema.parse(input);
  }

  public async validateOutput(
    output: unknown,
    invocation: AgentInvocation,
  ): Promise<void> {
    try {
      assertApprovedEvidenceReferences(output, invocation.evidenceIds);
    } catch {
      throw new AiRuntimeError(
        "EMAIL_OUTPUT_EVIDENCE_INVALID",
        "Email intelligence referenced evidence outside the approved strategy.",
        "validation",
        true,
      );
    }
    await this.definition.validateOutput?.(output, invocation);
  }
}
