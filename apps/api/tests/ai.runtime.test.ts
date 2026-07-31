import type {
  AiExecution,
  AiExecutionEvent,
  AiExecutionMemory,
  AiMemoryRepository,
  AiModelRoute,
  AiPromptVersion,
  AiRepositories,
  AiUnitOfWork,
} from "@outreach-iq/database";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type {
  AiAgent,
  ProviderStructuredResponse,
} from "../src/modules/ai/agent-contracts.js";
import { AgentRegistry } from "../src/modules/ai/agent-registry.js";
import { AgentRuntime } from "../src/modules/ai/agent-runtime.js";
import { AiRuntimeError } from "../src/modules/ai/ai.errors.js";
import { CancellationRegistry } from "../src/modules/ai/cancellation-registry.js";
import { ExecutionMemory } from "../src/modules/ai/execution-memory.js";
import type { ModelRouter } from "../src/modules/ai/model-router.js";
import type { PromptRegistry } from "../src/modules/ai/prompt-registry.js";
import type { AiProviderAdapter } from "../src/modules/ai/providers/provider-contracts.js";
import { ProviderRegistry } from "../src/modules/ai/providers/provider-registry.js";

const organizationId = "70000000-0000-4000-8000-000000000001";
const workspaceId = "70000000-0000-4000-8000-000000000002";
const userId = "70000000-0000-4000-8000-000000000003";
const executionId = "70000000-0000-4000-8000-000000000004";
const promptVersionId = "70000000-0000-4000-8000-000000000005";
const correlationId = "70000000-0000-4000-8000-000000000006";

const outputSchema = z
  .object({
    evidenceIds: z.array(z.uuid()),
    summary: z.string(),
  })
  .strict();

const baseExecution = (): AiExecution => ({
  agentName: "test-agent",
  agentVersion: "1.0.0",
  approvalStatus: "not_required",
  cachedInputTokens: 0,
  cancellationRequestedAt: null,
  completionTokens: 0,
  correlationId,
  createdAt: new Date(),
  errorCode: null,
  errorMessage: null,
  estimatedCost: 0,
  finishedAt: null,
  id: executionId,
  inputHash: "a".repeat(64),
  latencyMs: null,
  model: null,
  modelRouteKey: null,
  organizationId,
  output: null,
  parentExecutionId: null,
  pricingSnapshot: {},
  promptTokens: 0,
  promptVersionId: null,
  provider: null,
  reasoningTokens: 0,
  requestedByUserId: userId,
  retryCount: 0,
  rootExecutionId: null,
  startedAt: null,
  status: "pending",
  timeoutMs: 10_000,
  totalTokens: 0,
  updatedAt: new Date(),
  version: 1,
  workspaceId,
});

const route = {
  agentName: "test-agent",
  cachedInputCostPerMillion: 0.5,
  createdAt: new Date(),
  deletedAt: null,
  enabled: true,
  id: "70000000-0000-4000-8000-000000000007",
  inputCostPerMillion: 2,
  isDefault: true,
  maxOutputTokens: 1_000,
  model: "test-model",
  organizationId,
  outputCostPerMillion: 10,
  provider: "openai",
  reasoningEffort: "low",
  routeKey: "test-agent.standard",
  updatedAt: new Date(),
  version: 1,
  workspaceId,
} satisfies AiModelRoute;

const promptVersion = {
  content: "---SYSTEM---\nUse only structured evidence.\n---USER---\n{{facts}}",
  contentHash: "b".repeat(64),
  createdAt: new Date(),
  createdByUserId: null,
  id: promptVersionId,
  metadata: {},
  organizationId,
  outputSchema: { type: "object" },
  promptId: "70000000-0000-4000-8000-000000000008",
  variables: [{ description: "Evidence facts", name: "facts", required: true }],
  versionTag: "1.0.0",
  workspaceId,
} satisfies AiPromptVersion;

const createAgent = (fallback = true, maxAttempts = 2): AiAgent => ({
  ...(fallback
    ? {
        fallback: () => ({
          evidenceIds: [],
          summary: "Safe fallback.",
        }),
      }
    : {}),
  inputSchema: z.object({ value: z.string() }).strict(),
  metadata: {
    approvalStatus: "not_required",
    dependencies: [],
    description: "Runtime test agent.",
    estimatedCostUsd: 0.01,
    name: "test-agent",
    producedOutputs: ["summary"],
    requiredInputs: ["value"],
    retryPolicy: {
      baseDelayMs: 1,
      maxAttempts,
      maxDelayMs: 2,
      validationRetries: 1,
    },
    supportedModels: ["test-model"],
    timeoutMs: 10_000,
    version: "1.0.0",
  },
  outputSchema,
  prepare: () =>
    Promise.resolve({
      evidenceIds: [],
      promptKey: "test-prompt",
      promptVersionTag: "1.0.0",
      responseSchemaName: "test_output",
      variables: { facts: [{ confidence: 1, value: "fact" }] },
    }),
});

interface Harness {
  readonly events: AiExecutionEvent[];
  readonly execution: () => AiExecution;
  readonly provider: AiProviderAdapter;
  readonly runtime: AgentRuntime;
}

const createHarness = (
  providerGenerate: AiProviderAdapter["generateStructured"],
  agent: AiAgent = createAgent(),
): Harness => {
  let execution = baseExecution();
  const events: AiExecutionEvent[] = [];
  const memories: AiExecutionMemory[] = [];
  const executions = {
    appendEvent: vi.fn((input) => {
      const event = {
        ...input,
        id: crypto.randomUUID(),
        sequence: events.length + 1,
      } as AiExecutionEvent;
      events.push(event);
      return Promise.resolve(event);
    }),
    create: vi.fn(() => Promise.resolve(execution)),
    findById: vi.fn(() => Promise.resolve(execution)),
    linkEvidence: vi.fn(() => Promise.resolve()),
    list: vi.fn(),
    listChildren: vi.fn(),
    listEvents: vi.fn(),
    listEvidenceIds: vi.fn(),
    summarizeCost: vi.fn(),
    update: vi.fn(
      (
        _scope: unknown,
        _id: string,
        expectedVersion: number,
        update: Readonly<Record<string, unknown>>,
      ) => {
        if (execution.version !== expectedVersion) {
          return Promise.reject(new Error("stale"));
        }
        execution = {
          ...execution,
          ...update,
          updatedAt: new Date(),
          version: execution.version + 1,
        };
        return Promise.resolve(execution);
      },
    ),
  } as unknown as AiRepositories["executions"];
  const memoryRepository = {
    deleteExpired: vi.fn().mockResolvedValue(0),
    list: vi.fn(() => Promise.resolve(memories)),
    upsert: vi.fn((input) => {
      const value = {
        ...input,
        createdAt: new Date(),
        id: crypto.randomUUID(),
        updatedAt: new Date(),
      } as AiExecutionMemory;
      memories.push(value);
      return Promise.resolve(value);
    }),
  } satisfies AiMemoryRepository;
  const repositories = {
    executions,
    memory: memoryRepository,
    modelRoutes: {},
    prompts: {},
  } as unknown as AiRepositories;
  const unitOfWork = {
    execute: <Result>(
      _scope: unknown,
      work: (transaction: AiRepositories) => Promise<Result>,
    ) => work(repositories),
  } as unknown as AiUnitOfWork;
  const agents = new AgentRegistry();
  agents.register(agent);
  agents.validate();
  const prompts = {
    getVersion: vi.fn().mockResolvedValue(promptVersion),
    synchronize: vi.fn().mockResolvedValue(undefined),
  } as unknown as PromptRegistry;
  const models = {
    select: vi.fn().mockResolvedValue(route),
    synchronize: vi.fn().mockResolvedValue(undefined),
  } as unknown as ModelRouter;
  const provider = {
    generateStructured: providerGenerate,
    provider: "openai",
    ready: true,
  } satisfies AiProviderAdapter;
  const providers = new ProviderRegistry();
  providers.register(provider);
  const runtime = new AgentRuntime(
    agents,
    prompts,
    models,
    providers,
    repositories,
    unitOfWork,
    new CancellationRegistry(),
    new ExecutionMemory(memoryRepository, 60_000),
    "runtime-test-safety-secret-32-characters",
  );
  return { events, execution: () => execution, provider, runtime };
};

const response = (output: unknown): ProviderStructuredResponse => ({
  latencyMs: 12,
  model: "test-model",
  output,
  provider: "openai",
  providerResponseId: "response-1",
  usage: {
    cachedInputTokens: 2,
    completionTokens: 10,
    promptTokens: 20,
    reasoningTokens: 1,
    totalTokens: 30,
  },
});

const request = {
  agentName: "test-agent",
  correlationId,
  input: { value: "input" },
  organizationId,
  requestedByUserId: userId,
  workspaceId,
};

describe("agent runtime", () => {
  it("executes validated structured output with events, memory, and cost", async () => {
    const progress = vi.fn();
    const generate = vi.fn().mockResolvedValue(
      response({
        evidenceIds: [],
        summary: "Validated summary.",
      }),
    );
    const harness = createHarness(generate);
    const result = await harness.runtime.execute({
      ...request,
      onProgress: progress,
    });
    expect(result).toMatchObject({
      fallback: false,
      output: { summary: "Validated summary." },
    });
    expect(result.execution).toMatchObject({
      completionTokens: 10,
      estimatedCost: 0.000137,
      promptTokens: 20,
      status: "succeeded",
      totalTokens: 30,
    });
    expect(harness.events.map(({ type }) => type)).toEqual([
      "started",
      "model_selected",
      "provider_requested",
      "provider_completed",
      "completed",
    ]);
    expect(progress).toHaveBeenCalledWith(
      expect.objectContaining({ stage: "completed" }),
    );
  });

  it("repairs an invalid response and accounts for all attempts", async () => {
    const generate = vi
      .fn()
      .mockResolvedValueOnce(response({ summary: 42 }))
      .mockResolvedValueOnce(
        response({ evidenceIds: [], summary: "Repaired." }),
      );
    const harness = createHarness(generate);
    const result = await harness.runtime.execute(request);
    expect(result.execution).toMatchObject({
      completionTokens: 20,
      retryCount: 1,
      status: "succeeded",
      totalTokens: 60,
    });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(harness.events.map(({ type }) => type)).toContain(
      "validation_failed",
    );
  });

  it("returns a schema-validated fallback after a non-retryable provider failure", async () => {
    const harness = createHarness(() =>
      Promise.reject(
        new AiRuntimeError(
          "PROVIDER_REFUSED",
          "Provider refused.",
          "refusal",
          false,
        ),
      ),
    );
    const result = await harness.runtime.execute(request);
    expect(result).toMatchObject({
      fallback: true,
      output: { summary: "Safe fallback." },
    });
    expect(result.execution).toMatchObject({
      errorCode: "PROVIDER_REFUSED",
      status: "succeeded_with_fallback",
    });
  });

  it("aborts an active provider request and records cancellation", async () => {
    let started: (() => void) | undefined;
    const providerStarted = new Promise<void>((resolve) => {
      started = resolve;
    });
    const harness = createHarness(
      (providerRequest) =>
        new Promise((_resolve, reject) => {
          started?.();
          providerRequest.signal.addEventListener(
            "abort",
            () =>
              reject(
                new AiRuntimeError(
                  "AI_EXECUTION_CANCELLED",
                  "Cancelled.",
                  "cancelled",
                  false,
                ),
              ),
            { once: true },
          );
        }),
      createAgent(false, 1),
    );
    const running = harness.runtime.execute(request);
    await providerStarted;
    await expect(
      harness.runtime.cancel({ organizationId, workspaceId }, executionId),
    ).resolves.toMatchObject({ status: "cancelling" });
    await expect(running).rejects.toMatchObject({
      code: "AI_EXECUTION_CANCELLED",
    });
    expect(harness.execution().status).toBe("cancelled");
    expect(harness.events.map(({ type }) => type)).toContain("cancelled");
  });
});
