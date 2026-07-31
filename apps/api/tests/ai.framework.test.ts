import {
  aiPromptVersionSchema,
  type AiModelRoute,
  type AiModelRouteRepository,
  type AiPrompt,
  type AiPromptRepository,
  type AiPromptVersion,
  type AiTenantScope,
  type CreateAiPromptInput,
  type CreateAiPromptVersionInput,
} from "@outreach-iq/database";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type { AiAgent } from "../src/modules/ai/agent-contracts.js";
import { AgentRegistry } from "../src/modules/ai/agent-registry.js";
import { ResearchSummaryAgent } from "../src/modules/ai/agents/research-summary.agent.js";
import { AiRuntimeError } from "../src/modules/ai/ai.errors.js";
import { CancellationRegistry } from "../src/modules/ai/cancellation-registry.js";
import { calculateExecutionCost } from "../src/modules/ai/cost-calculator.js";
import { EvidenceContextService } from "../src/modules/ai/evidence-context.service.js";
import { ModelRouter } from "../src/modules/ai/model-router.js";
import { PromptRegistry } from "../src/modules/ai/prompt-registry.js";
import { renderPrompt } from "../src/modules/ai/prompt-renderer.js";
import { ProviderRegistry } from "../src/modules/ai/providers/provider-registry.js";
import type { AiProviderAdapter } from "../src/modules/ai/providers/provider-contracts.js";
import {
  calculateRetryDelay,
  shouldRetry,
  waitForRetry,
} from "../src/modules/ai/retry-policy.js";

const scope = {
  organizationId: "70000000-0000-4000-8000-000000000001",
  workspaceId: "70000000-0000-4000-8000-000000000002",
} satisfies AiTenantScope;

class InMemoryPromptRepository implements AiPromptRepository {
  public prompts: AiPrompt[] = [];
  public versions: AiPromptVersion[] = [];

  public create(input: CreateAiPromptInput): Promise<AiPrompt> {
    const prompt = {
      ...input,
      createdAt: new Date(),
      deletedAt: null,
      id: "70000000-0000-4000-8000-000000000003",
      updatedAt: new Date(),
      version: 1,
    };
    this.prompts.push(prompt);
    return Promise.resolve(prompt);
  }

  public createVersion(
    input: CreateAiPromptVersionInput,
  ): Promise<AiPromptVersion> {
    const version = aiPromptVersionSchema.parse({
      ...input,
      createdAt: new Date(),
      id: "70000000-0000-4000-8000-000000000004",
      variables: [...input.variables],
    });
    this.versions.push(version);
    return Promise.resolve(version);
  }

  public findByKey(
    tenant: AiTenantScope,
    key: string,
  ): Promise<AiPrompt | null> {
    return Promise.resolve(
      this.prompts.find(
        (item) =>
          item.key === key &&
          item.organizationId === tenant.organizationId &&
          item.workspaceId === tenant.workspaceId,
      ) ?? null,
    );
  }

  public findVersionById(
    _tenant: AiTenantScope,
    id: string,
  ): Promise<AiPromptVersion | null> {
    return Promise.resolve(
      this.versions.find((item) => item.id === id) ?? null,
    );
  }

  public findVersionByTag(
    _tenant: AiTenantScope,
    promptId: string,
    versionTag: string,
  ): Promise<AiPromptVersion | null> {
    return Promise.resolve(
      this.versions.find(
        (item) => item.promptId === promptId && item.versionTag === versionTag,
      ) ?? null,
    );
  }

  public list(tenant: AiTenantScope): Promise<readonly AiPrompt[]> {
    return Promise.resolve(
      this.prompts.filter(
        (item) =>
          item.organizationId === tenant.organizationId &&
          item.workspaceId === tenant.workspaceId,
      ),
    );
  }

  public listVersions(
    _tenant: AiTenantScope,
    promptId: string,
  ): Promise<readonly AiPromptVersion[]> {
    return Promise.resolve(
      this.versions.filter((item) => item.promptId === promptId),
    );
  }
}

const agent = (
  name: string,
  dependencies: readonly string[] = [],
): AiAgent => ({
  inputSchema: z.object({ value: z.string() }),
  metadata: {
    approvalStatus: "not_required",
    dependencies,
    description: `${name} agent`,
    estimatedCostUsd: 0.01,
    name,
    producedOutputs: ["value"],
    requiredInputs: ["value"],
    retryPolicy: {
      baseDelayMs: 100,
      maxAttempts: 3,
      maxDelayMs: 1_000,
      validationRetries: 1,
    },
    supportedModels: ["test-model"],
    timeoutMs: 1_000,
    version: "1.0.0",
  },
  outputSchema: z.object({ value: z.string() }),
  prepare: () =>
    Promise.resolve({
      evidenceIds: [],
      promptKey: "test-prompt",
      promptVersionTag: "1.0.0",
      responseSchemaName: "test_output",
      variables: { value: "safe" },
    }),
});

describe("AI framework registries", () => {
  it("discovers agents, supports forward dependencies, and rejects cycles", () => {
    const registry = new AgentRegistry();
    registry.register(agent("parent", ["child"]));
    registry.register(agent("child"));
    expect(registry.list().map(({ name }) => name)).toEqual([
      "child",
      "parent",
    ]);
    expect(() => registry.validate()).not.toThrow();
    expect(() => registry.register(agent("child"))).toThrowError(
      expect.objectContaining({ code: "AI_AGENT_DUPLICATE" }),
    );

    const cyclic = new AgentRegistry();
    cyclic.register(agent("left", ["right"]));
    expect(() => cyclic.register(agent("right", ["left"]))).toThrowError(
      expect.objectContaining({ code: "AI_AGENT_DEPENDENCY_CYCLE" }),
    );
  });

  it("synchronizes immutable prompt versions and detects unversioned edits", async () => {
    const repository = new InMemoryPromptRepository();
    const registry = new PromptRegistry(repository);
    registry.register({
      content: "---SYSTEM---\nBe factual.\n---USER---\n{{company}}",
      description: "Test prompt",
      key: "test-prompt",
      metadata: {},
      name: "Test",
      outputSchema: { type: "object" },
      variables: [
        {
          description: "Company evidence",
          name: "company",
          required: true,
        },
      ],
      versionTag: "1.0.0",
    });
    await registry.synchronize(scope, null);
    await registry.synchronize(scope, null);
    expect(repository.prompts).toHaveLength(1);
    expect(repository.versions).toHaveLength(1);
    expect(
      renderPrompt(repository.versions[0] as AiPromptVersion, {
        company: { name: "Acme" },
      }),
    ).toEqual({
      system: "Be factual.",
      user: '{"name":"Acme"}',
    });

    const conflicting = new PromptRegistry(repository);
    conflicting.register({
      content: "---SYSTEM---\nChanged.\n---USER---\n{{company}}",
      description: "Test prompt",
      key: "test-prompt",
      metadata: {},
      name: "Test",
      outputSchema: {},
      variables: [{ description: "Company", name: "company", required: true }],
      versionTag: "1.0.0",
    });
    await expect(conflicting.synchronize(scope, null)).rejects.toMatchObject({
      code: "AI_PROMPT_VERSION_CONFLICT",
    });
  });

  it("rejects unknown prompt variables and unresolved placeholders", () => {
    const version = {
      content: "---SYSTEM---\nSafe.\n---USER---\n{{company}}",
      variables: [{ description: "Company", name: "company", required: true }],
    } as unknown as AiPromptVersion;
    expect(() =>
      renderPrompt(version, { company: "Acme", secret: "not allowed" }),
    ).toThrowError(
      expect.objectContaining({ code: "AI_PROMPT_VARIABLE_UNKNOWN" }),
    );
    expect(() => renderPrompt(version, {})).toThrowError(
      expect.objectContaining({ code: "AI_PROMPT_VARIABLE_MISSING" }),
    );
  });

  it("rejects model claims that cite evidence outside the approved context", () => {
    const evidenceId = "70000000-0000-4000-8000-000000000005";
    const unapprovedId = "70000000-0000-4000-8000-000000000006";
    const summary = new ResearchSummaryAgent(
      {} as unknown as EvidenceContextService,
    );
    expect(() =>
      summary.validateOutput(
        {
          gaps: [],
          highlights: [
            {
              claim: "Unsupported claim",
              confidence: 0.9,
              evidenceIds: [unapprovedId],
            },
          ],
          summary: "Summary",
        },
        {
          evidenceIds: [evidenceId],
          promptKey: "research-summary",
          promptVersionTag: "1.0.0",
          responseSchemaName: "research_summary",
          variables: {},
        },
      ),
    ).toThrowError(
      expect.objectContaining({ code: "AI_OUTPUT_EVIDENCE_INVALID" }),
    );
  });
});

describe("AI provider, retry, accounting, and cancellation boundaries", () => {
  it("synchronizes and selects explicit or default model routes", async () => {
    const routes: AiModelRoute[] = [];
    const repository = {
      create: vi.fn((input) => {
        const created = {
          ...input,
          createdAt: new Date(),
          deletedAt: null,
          id: crypto.randomUUID(),
          updatedAt: new Date(),
          version: 1,
        } as AiModelRoute;
        routes.push(created);
        return Promise.resolve(created);
      }),
      findByKey: vi.fn((_tenant, routeKey: string) =>
        Promise.resolve(
          routes.find((candidate) => candidate.routeKey === routeKey) ?? null,
        ),
      ),
      list: vi.fn(() => Promise.resolve(routes)),
      listForAgent: vi.fn((_tenant, agentName: string) =>
        Promise.resolve(
          routes.filter(
            (candidate) =>
              candidate.agentName === agentName && candidate.enabled,
          ),
        ),
      ),
      update: vi.fn(),
    } satisfies AiModelRouteRepository;
    const router = new ModelRouter(repository, [
      {
        agentName: "research-summary",
        cachedInputCostPerMillion: 0.25,
        enabled: true,
        inputCostPerMillion: 2.5,
        isDefault: true,
        maxOutputTokens: 2_048,
        model: "test-model",
        outputCostPerMillion: 15,
        provider: "openai",
        reasoningEffort: "low",
        routeKey: "research-summary.standard",
      },
    ]);
    await router.synchronize(scope);
    await router.synchronize(scope);
    await expect(
      router.select(scope, "research-summary"),
    ).resolves.toMatchObject({ routeKey: "research-summary.standard" });
    await expect(
      router.select(scope, "research-summary", "research-summary.standard"),
    ).resolves.toMatchObject({ model: "test-model" });
    await expect(router.list(scope)).resolves.toHaveLength(1);
    await expect(
      router.select(scope, "other-agent", "research-summary.standard"),
    ).rejects.toMatchObject({ code: "AI_MODEL_ROUTE_UNAVAILABLE" });
  });

  it("loads only tenant-owned evidence and bounds untrusted excerpts", async () => {
    const companyId = "70000000-0000-4000-8000-000000000010";
    const evidenceId = "70000000-0000-4000-8000-000000000011";
    const factId = "70000000-0000-4000-8000-000000000012";
    const service = new EvidenceContextService(
      {
        findEvidenceById: vi.fn().mockResolvedValue({
          confidence: 0.9,
          evidenceType: "metadata",
          excerpt: "x".repeat(3_000),
          factId,
          id: evidenceId,
          observedAt: new Date("2026-07-29T00:00:00.000Z"),
        }),
        findFactById: vi.fn().mockResolvedValue({
          companyId,
          confidence: 0.8,
          displayValue: "Acme",
          factType: "website_title",
          id: factId,
          value: "Acme",
        }),
      } as unknown as ConstructorParameters<typeof EvidenceContextService>[0],
      {
        findById: vi.fn().mockResolvedValue({
          domain: "acme.example",
          id: companyId,
          name: "Acme",
        }),
      } as unknown as ConstructorParameters<typeof EvidenceContextService>[1],
    );
    const loaded = await service.load(scope, companyId, [
      evidenceId,
      evidenceId,
    ]);
    expect(loaded.facts).toHaveLength(1);
    expect(loaded.facts[0]).toMatchObject({
      confidence: 0.8,
      evidenceId,
    });
    expect(loaded.facts[0]?.excerpt).toHaveLength(2_000);
  });

  it("registers provider adapters and denies unavailable providers", () => {
    const providers = new ProviderRegistry();
    const adapter = {
      generateStructured: vi.fn(),
      provider: "openai",
      ready: false,
    } satisfies AiProviderAdapter;
    providers.register(adapter);
    expect(providers.status()).toEqual([{ provider: "openai", ready: false }]);
    expect(() => providers.get("openai")).toThrowError(
      expect.objectContaining({ code: "AI_PROVIDER_NOT_READY" }),
    );
    expect(() => providers.register(adapter)).toThrowError(
      expect.objectContaining({ code: "AI_PROVIDER_DUPLICATE" }),
    );
  });

  it("calculates pricing from uncached and cached tokens", () => {
    const route = {
      cachedInputCostPerMillion: 1,
      inputCostPerMillion: 2,
      model: "test-model",
      outputCostPerMillion: 8,
      provider: "openai",
      routeKey: "test.default",
    } as unknown as AiModelRoute;
    const result = calculateExecutionCost(route, {
      cachedInputTokens: 100,
      completionTokens: 200,
      promptTokens: 1_000,
      reasoningTokens: 50,
      totalTokens: 1_200,
    });
    expect(result.estimatedCost).toBe(0.0035);
    expect(result.pricingSnapshot.model).toBe("test-model");
  });

  it("uses bounded exponential backoff and validation retry budgets", () => {
    const policy = {
      baseDelayMs: 100,
      maxAttempts: 3,
      maxDelayMs: 250,
      validationRetries: 1,
    };
    expect(calculateRetryDelay(policy, 1, () => 0.5)).toBe(100);
    expect(calculateRetryDelay(policy, 3, () => 0.5)).toBe(250);
    expect(
      shouldRetry(
        new AiRuntimeError("RATE_LIMIT", "Retry later.", "rate_limit", true),
        1,
        policy,
        0,
      ),
    ).toBe(true);
    expect(
      shouldRetry(
        new AiRuntimeError("INVALID", "Invalid.", "validation", true),
        1,
        policy,
        2,
      ),
    ).toBe(false);
  });

  it("propagates active execution cancellation to retry waits", async () => {
    const registry = new CancellationRegistry();
    const signal = registry.register("execution");
    const waiting = waitForRetry(5_000, signal);
    expect(registry.cancel("execution")).toBe(true);
    await expect(waiting).rejects.toMatchObject({
      code: "AI_EXECUTION_CANCELLED",
      kind: "cancelled",
    });
    registry.release("execution");
    expect(registry.cancel("execution")).toBe(false);
  });
});
