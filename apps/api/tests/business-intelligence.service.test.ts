import type {
  AiArtifact,
  AiExecution,
  AiRepositories,
  AiUnitOfWork,
  CreateAiArtifactInput,
} from "@outreach-iq/database";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type { AuthenticatedRequestContext } from "../src/modules/authentication/authentication.types.js";
import type { AgentExecutionResult } from "../src/modules/ai/agent-runtime.js";
import type { AgentRuntime } from "../src/modules/ai/agent-runtime.js";
import type { AiAuditService } from "../src/modules/ai/ai-audit.service.js";
import { BusinessIntelligenceService } from "../src/modules/ai/business-intelligence/business-intelligence.service.js";
import type { ModelRouter } from "../src/modules/ai/model-router.js";
import type { PromptRegistry } from "../src/modules/ai/prompt-registry.js";

const organizationId = "70000000-0000-4000-8000-000000000001";
const workspaceId = "70000000-0000-4000-8000-000000000002";
const companyId = "70000000-0000-4000-8000-000000000003";
const userId = "70000000-0000-4000-8000-000000000004";
const evidenceId = "70000000-0000-4000-8000-000000000005";
const promptVersionId = "70000000-0000-4000-8000-000000000006";

const execution = (
  id: string,
  agentName: string,
  parentExecutionId: string | null,
): AiExecution => ({
  agentName,
  agentVersion: "1.0.0",
  approvalStatus: "not_required",
  cachedInputTokens: 1,
  cancellationRequestedAt: null,
  completionTokens: 10,
  correlationId: "70000000-0000-4000-8000-000000000007",
  createdAt: new Date(),
  errorCode: null,
  errorMessage: null,
  estimatedCost: 0.001,
  finishedAt: new Date(),
  id,
  inputHash: "a".repeat(64),
  latencyMs: 25,
  model: "gpt-5.6-terra",
  modelRouteKey: `${agentName}.standard`,
  organizationId,
  output: {},
  parentExecutionId,
  pricingSnapshot: {},
  promptTokens: 20,
  promptVersionId,
  provider: "openai",
  reasoningTokens: 2,
  requestedByUserId: userId,
  retryCount: 0,
  rootExecutionId: null,
  startedAt: new Date(),
  status: "succeeded",
  timeoutMs: 45_000,
  totalTokens: 30,
  updatedAt: new Date(),
  version: 4,
  workspaceId,
});

const profileExecutionId = "70000000-0000-4000-8000-000000000008";
const painExecutionId = "70000000-0000-4000-8000-000000000009";
const profileResult: AgentExecutionResult = {
  dependencies: [],
  evidenceIds: [evidenceId],
  execution: execution(profileExecutionId, "company-profile", painExecutionId),
  fallback: false,
  output: { analysisStatus: "complete" },
  validatedInput: { companyId, evidenceIds: [evidenceId] },
};
const painResult: AgentExecutionResult = {
  dependencies: [profileResult],
  evidenceIds: [evidenceId],
  execution: execution(painExecutionId, "pain-point-analysis", null),
  fallback: false,
  output: { analysisStatus: "complete", painPoints: [] },
  validatedInput: { companyId, evidenceIds: [evidenceId] },
};

const context = {
  organization: { id: organizationId },
  role: { permissions: ["ai.execute", "ai.read"] },
  user: { id: userId },
  workspace: { id: workspaceId },
} as unknown as AuthenticatedRequestContext;

describe("business intelligence persistence service", () => {
  it("persists the dependency graph atomically and remains idempotent", async () => {
    const stored = new Map<string, AiArtifact>();
    const evidenceLinks: Array<readonly [string, readonly string[]]> = [];
    const dependencyLinks: Array<readonly [string, readonly string[]]> = [];
    let sequence = 10;
    const createArtifact = vi.fn((input: CreateAiArtifactInput) => {
      sequence += 1;
      const artifact = {
        ...input,
        createdAt: new Date(),
        id: `70000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
        input: z.json().parse(input.input),
        output: z.json().parse(input.output),
      } satisfies AiArtifact;
      stored.set(input.executionId, artifact);
      return Promise.resolve(artifact);
    });
    const artifacts = {
      create: createArtifact,
      findByExecutionId: vi.fn((_scope: unknown, id: string) =>
        Promise.resolve(stored.get(id) ?? null),
      ),
      linkDependencies: vi.fn(
        (_scope: unknown, artifactId: string, ids: readonly string[]) => {
          dependencyLinks.push([artifactId, ids]);
          return Promise.resolve();
        },
      ),
      linkEvidence: vi.fn(
        (_scope: unknown, artifactId: string, ids: readonly string[]) => {
          evidenceLinks.push([artifactId, ids]);
          return Promise.resolve();
        },
      ),
      listDependencyIds: vi.fn().mockResolvedValue([]),
      listEvidenceIds: vi.fn().mockResolvedValue([evidenceId]),
    } as unknown as AiRepositories["artifacts"];
    const repositories = {
      artifacts,
    } as unknown as AiRepositories;
    const executeTransaction = vi.fn(
      <Result>(
        _scope: unknown,
        work: (value: AiRepositories) => Promise<Result>,
      ) => work(repositories),
    );
    const unitOfWork = {
      execute: executeTransaction,
    } as unknown as AiUnitOfWork;
    const runtime = {
      execute: vi.fn().mockResolvedValue(painResult),
    } as unknown as AgentRuntime;
    const recordAudit = vi.fn().mockResolvedValue(undefined);
    const audit = {
      record: recordAudit,
    } as unknown as AiAuditService;
    const service = new BusinessIntelligenceService(
      runtime,
      {
        synchronize: vi.fn().mockResolvedValue(undefined),
      } as unknown as PromptRegistry,
      {
        synchronize: vi.fn().mockResolvedValue(undefined),
      } as unknown as ModelRouter,
      repositories,
      unitOfWork,
      audit,
      { executionEnabled: true },
    );
    const metadata = {
      correlationId: "70000000-0000-4000-8000-000000000007",
      ipAddress: null,
      requestId: "70000000-0000-4000-8000-000000000010",
      userAgent: null,
    };

    const first = await service.run(
      "pain-point-analysis",
      { companyId, evidenceIds: [evidenceId] },
      context,
      metadata,
    );
    const second = await service.run(
      "pain-point-analysis",
      { companyId, evidenceIds: [evidenceId] },
      context,
      metadata,
    );

    expect(first.artifactType).toBe("pain_point_analysis");
    expect(second.id).toBe(first.id);
    expect(createArtifact).toHaveBeenCalledTimes(2);
    expect(evidenceLinks).toHaveLength(2);
    expect(dependencyLinks[1]?.[1]).toEqual([
      stored.get(profileExecutionId)?.id,
    ]);
    expect(executeTransaction).toHaveBeenCalledTimes(2);
    expect(recordAudit).toHaveBeenCalledTimes(2);
  });
});
