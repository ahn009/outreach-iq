import {
  aiJsonValueSchema,
  type AiExecution,
  type AiExecutionMemory,
  type AiMemoryRepository,
  type AiRepositories,
  type AiUnitOfWork,
  type CreateAiExecutionInput,
  type UpsertAiExecutionMemoryInput,
} from "@outreach-iq/database";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type { AiAgent } from "../src/modules/ai/agent-contracts.js";
import { AgentRegistry } from "../src/modules/ai/agent-registry.js";
import { AgentRuntime } from "../src/modules/ai/agent-runtime.js";
import { CancellationRegistry } from "../src/modules/ai/cancellation-registry.js";
import { ExecutionMemory } from "../src/modules/ai/execution-memory.js";
import type { ModelRouter } from "../src/modules/ai/model-router.js";
import type { PromptRegistry } from "../src/modules/ai/prompt-registry.js";
import { ProviderRegistry } from "../src/modules/ai/providers/provider-registry.js";

const organizationId = "70000000-0000-4000-8000-000000000001";
const workspaceId = "70000000-0000-4000-8000-000000000002";
const userId = "70000000-0000-4000-8000-000000000003";
const correlationId = "70000000-0000-4000-8000-000000000004";
const promptVersionId = "70000000-0000-4000-8000-000000000005";

const agent = (name: string, dependencies: readonly string[]): AiAgent => ({
  inputSchema: z.object({ companyId: z.uuid() }).strict(),
  metadata: {
    approvalStatus: "not_required",
    dependencies,
    description: `${name} test agent`,
    estimatedCostUsd: 0,
    name,
    producedOutputs: ["name"],
    requiredInputs: ["companyId"],
    retryPolicy: {
      baseDelayMs: 1,
      maxAttempts: 1,
      maxDelayMs: 1,
      validationRetries: 0,
    },
    supportedModels: ["test-model"],
    timeoutMs: 5_000,
    version: "1.0.0",
  },
  outputSchema: z.object({ name: z.string() }).strict(),
  prepare: (_input, context) =>
    Promise.resolve({
      evidenceIds: [],
      promptKey: "chain-prompt",
      promptVersionTag: "1.0.0",
      responseSchemaName: "chain_output",
      variables: {
        agent: name,
        dependencies: context.dependencyOutputs,
      },
    }),
});

describe("agent runtime chaining", () => {
  it("memoizes a shared dependency within one root execution", async () => {
    const executions = new Map<string, AiExecution>();
    const memories: AiExecutionMemory[] = [];
    const executionRepository = {
      appendEvent: vi.fn((input) =>
        Promise.resolve({
          ...input,
          id: crypto.randomUUID(),
          sequence: 1,
        }),
      ),
      create: vi.fn((input: CreateAiExecutionInput) => {
        const id = crypto.randomUUID();
        const value: AiExecution = {
          ...input,
          cachedInputTokens: 0,
          cancellationRequestedAt: null,
          completionTokens: 0,
          createdAt: new Date(),
          errorCode: null,
          errorMessage: null,
          estimatedCost: 0,
          finishedAt: null,
          id,
          latencyMs: null,
          model: null,
          modelRouteKey: null,
          output: null,
          pricingSnapshot: {},
          promptTokens: 0,
          provider: null,
          reasoningTokens: 0,
          retryCount: 0,
          startedAt: null,
          status: "pending",
          totalTokens: 0,
          updatedAt: new Date(),
          version: 1,
        };
        executions.set(id, value);
        return Promise.resolve(value);
      }),
      findById: vi.fn((_scope, id: string) =>
        Promise.resolve(executions.get(id) ?? null),
      ),
      linkEvidence: vi.fn().mockResolvedValue(undefined),
      update: vi.fn(
        (
          _scope,
          id: string,
          expectedVersion: number,
          update: Partial<AiExecution>,
        ) => {
          const current = executions.get(id);
          if (current === undefined || current.version !== expectedVersion) {
            return Promise.reject(new Error("stale execution"));
          }
          const value: AiExecution = {
            ...current,
            ...update,
            updatedAt: new Date(),
            version: current.version + 1,
          };
          executions.set(id, value);
          return Promise.resolve(value);
        },
      ),
    };
    const memoryRepository: AiMemoryRepository = {
      deleteExpired: vi.fn().mockResolvedValue(0),
      list: vi.fn().mockResolvedValue(memories),
      upsert: vi.fn((input: UpsertAiExecutionMemoryInput) => {
        const value: AiExecutionMemory = {
          ...input,
          createdAt: new Date(),
          id: crypto.randomUUID(),
          updatedAt: new Date(),
          value: aiJsonValueSchema.parse(input.value),
        };
        memories.push(value);
        return Promise.resolve(value);
      }),
    };
    const repositories = {
      executions: executionRepository,
      memory: memoryRepository,
    } as unknown as AiRepositories;
    const registry = new AgentRegistry();
    [
      agent("shared", []),
      agent("left", ["shared"]),
      agent("right", ["shared"]),
      agent("root", ["left", "right"]),
    ].forEach((value) => registry.register(value));
    registry.validate();
    const providers = new ProviderRegistry();
    const generatedNames = ["shared", "left", "right", "root"] as const;
    let providerCall = 0;
    const generate = vi.fn(() => {
      const name = generatedNames[providerCall] ?? "unexpected";
      providerCall += 1;
      return Promise.resolve({
        latencyMs: 1,
        model: "test-model",
        output: { name },
        provider: "openai" as const,
        providerResponseId: crypto.randomUUID(),
        usage: {
          cachedInputTokens: 0,
          completionTokens: 1,
          promptTokens: 1,
          reasoningTokens: 0,
          totalTokens: 2,
        },
      });
    });
    providers.register({
      generateStructured: generate,
      provider: "openai",
      ready: true,
    });
    const unitOfWork = {
      execute: <Result>(
        _scope: unknown,
        work: (transaction: AiRepositories) => Promise<Result>,
      ) => work(repositories),
    } as unknown as AiUnitOfWork;
    const runtime = new AgentRuntime(
      registry,
      {
        getVersion: vi.fn().mockResolvedValue({
          content:
            "---SYSTEM---\nChain agent.\n---USER---\n{{agent}}\n{{dependencies}}",
          id: promptVersionId,
          variables: [
            { description: "Agent", name: "agent", required: true },
            {
              description: "Dependencies",
              name: "dependencies",
              required: true,
            },
          ],
          versionTag: "1.0.0",
        }),
        synchronize: vi.fn().mockResolvedValue(undefined),
      } as unknown as PromptRegistry,
      {
        select: vi.fn((_scope, name: string) =>
          Promise.resolve({
            agentName: name,
            cachedInputCostPerMillion: 0,
            inputCostPerMillion: 0,
            maxOutputTokens: 100,
            model: "test-model",
            outputCostPerMillion: 0,
            provider: "openai",
            reasoningEffort: "low",
            routeKey: `${name}.standard`,
          }),
        ),
        synchronize: vi.fn().mockResolvedValue(undefined),
      } as unknown as ModelRouter,
      providers,
      repositories,
      unitOfWork,
      new CancellationRegistry(),
      new ExecutionMemory(memoryRepository, 60_000),
      "runtime-chain-safety-secret-32-characters",
    );

    const result = await runtime.execute({
      agentName: "root",
      correlationId,
      input: { companyId: organizationId },
      organizationId,
      requestedByUserId: userId,
      workspaceId,
    });

    expect(result.output).toEqual({ name: "root" });
    expect(executionRepository.create).toHaveBeenCalledTimes(4);
    expect(generate).toHaveBeenCalledTimes(4);
    expect(result.dependencies[0]?.dependencies[0]?.execution.id).toBe(
      result.dependencies[1]?.dependencies[0]?.execution.id,
    );
  });
});
