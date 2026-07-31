import type {
  AiArtifact,
  EmailDraft,
  EmailDraftRepositories,
  EmailDraftUnitOfWork,
  EmailDraftVersion,
} from "@outreach-iq/database";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthenticatedRequestContext } from "../src/modules/authentication/authentication.types.js";
import type {
  AgentExecutionResult,
  AgentRuntime,
} from "../src/modules/ai/agent-runtime.js";
import type { ArtifactGraphPersistenceService } from "../src/modules/ai/artifact-graph-persistence.service.js";
import type { AiAuditService } from "../src/modules/ai/ai-audit.service.js";
import { EmailDraftGenerationService } from "../src/modules/ai/email-intelligence/email-draft-generation.service.js";
import type { EmailIntelligenceContextService } from "../src/modules/ai/email-intelligence/email-intelligence-context.service.js";
import type { ModelRouter } from "../src/modules/ai/model-router.js";
import type { PromptRegistry } from "../src/modules/ai/prompt-registry.js";

const organizationId = "70000000-0000-4000-8000-000000000001";
const workspaceId = "70000000-0000-4000-8000-000000000002";
const companyId = "70000000-0000-4000-8000-000000000003";
const contactId = "70000000-0000-4000-8000-000000000004";
const strategyId = "70000000-0000-4000-8000-000000000005";
const userId = "70000000-0000-4000-8000-000000000006";
const executionId = "70000000-0000-4000-8000-000000000007";
const artifactId = "70000000-0000-4000-8000-000000000008";
const draftId = "70000000-0000-4000-8000-000000000009";
const versionId = "70000000-0000-4000-8000-000000000010";
const evidenceId = "70000000-0000-4000-8000-000000000011";
const context = {
  organization: { id: organizationId },
  user: { id: userId },
  workspace: { id: workspaceId },
} as unknown as AuthenticatedRequestContext;
const metadata = {
  correlationId: "70000000-0000-4000-8000-000000000012",
  ipAddress: null,
  requestId: "70000000-0000-4000-8000-000000000013",
  userAgent: null,
};

const draft: EmailDraft = {
  companyId,
  contactId,
  createdAt: new Date(),
  createdByUserId: userId,
  currentVersionNumber: 1,
  id: draftId,
  organizationId,
  status: "draft",
  strategyArtifactId: strategyId,
  updatedAt: new Date(),
  version: 1,
  workspaceId,
};
const result = {
  dependencies: [],
  evidenceIds: [evidenceId],
  execution: {
    agentName: "quality-review",
    agentVersion: "1.0.0",
    cachedInputTokens: 2,
    completionTokens: 20,
    estimatedCost: 0.01,
    id: executionId,
    latencyMs: 100,
    promptTokens: 30,
    reasoningTokens: 3,
    totalTokens: 53,
  },
  fallback: false,
  output: { readyForReview: true },
  validatedInput: { companyId, contactId, strategyArtifactId: strategyId },
} as unknown as AgentExecutionResult;
const artifact = {
  agentName: "quality-review",
  id: artifactId,
  promptVersionId: "70000000-0000-4000-8000-000000000014",
} as unknown as AiArtifact;

describe("email draft generation service", () => {
  const createDraft = vi.fn();
  const findDraft = vi.fn();
  const updateDraft = vi.fn();
  const appendLifecycle = vi.fn();
  const createVersion = vi.fn();
  const linkArtifacts = vi.fn();
  const linkEvidence = vi.fn();
  const linkPrompts = vi.fn();
  const repositories = {
    drafts: {
      create: createDraft,
      findById: findDraft,
      updateState: updateDraft,
    },
    lifecycle: { append: appendLifecycle },
    versions: {
      create: createVersion,
      linkArtifacts,
      linkEvidence,
      linkPrompts,
    },
  } as unknown as EmailDraftRepositories;
  const unitOfWork = {
    execute: vi.fn(
      <Result>(
        _scope: unknown,
        work: (value: {
          ai: object;
          emailDrafts: EmailDraftRepositories;
        }) => Promise<Result>,
      ) => work({ ai: {}, emailDrafts: repositories }),
    ),
  } as unknown as EmailDraftUnitOfWork;
  const executeRuntime = vi.fn().mockResolvedValue(result);
  const runtime = {
    execute: executeRuntime,
  } as unknown as AgentRuntime;
  const prompts = {
    synchronize: vi.fn().mockResolvedValue(undefined),
  } as unknown as PromptRegistry;
  const models = {
    synchronize: vi.fn().mockResolvedValue(undefined),
  } as unknown as ModelRouter;
  const approvedContext = {
    load: vi.fn().mockResolvedValue({
      companyId,
      contactId,
      evidenceIds: [evidenceId],
      strategyArtifactId: strategyId,
      upstreamArtifacts: {},
    }),
  } as unknown as EmailIntelligenceContextService;
  const recordAudit = vi.fn().mockResolvedValue(undefined);
  const audit = {
    record: recordAudit,
  } as unknown as AiAuditService;
  const graph = {
    persist: vi.fn().mockResolvedValue({
      artifactsByExecution: new Map([[executionId, artifact]]),
      orderedResults: [result],
      root: artifact,
    }),
  } as unknown as ArtifactGraphPersistenceService;

  beforeEach(() => {
    vi.clearAllMocks();
    createDraft.mockResolvedValue(draft);
    findDraft.mockResolvedValue(draft);
    updateDraft.mockResolvedValue({
      ...draft,
      currentVersionNumber: 2,
      version: 2,
    });
    createVersion.mockImplementation((input) =>
      Promise.resolve({
        ...input,
        createdAt: new Date(),
        id: versionId,
      } as EmailDraftVersion),
    );
    appendLifecycle.mockImplementation((input) =>
      Promise.resolve({
        ...input,
        createdAt: new Date(),
        id: crypto.randomUUID(),
      }),
    );
  });

  it("derives the target from an approved artifact and persists one atomic version", async () => {
    const service = createService(true);
    const created = await service.generate(
      { strategyArtifactId: strategyId },
      context,
      metadata,
    );
    expect(created.id).toBe(draftId);
    expect(executeRuntime).toHaveBeenCalledWith(
      expect.objectContaining({
        agentName: "quality-review",
        input: { companyId, contactId, strategyArtifactId: strategyId },
      }),
    );
    expect(linkArtifacts).toHaveBeenCalledWith(
      { organizationId, workspaceId },
      versionId,
      [{ artifactId, role: "quality" }],
    );
    expect(linkEvidence).toHaveBeenCalledWith(
      { organizationId, workspaceId },
      versionId,
      [evidenceId],
    );
    expect(recordAudit).toHaveBeenCalledOnce();
  });

  it("appends a new immutable version during regeneration", async () => {
    const service = createService(true);
    const regenerated = await service.regenerate(
      draftId,
      1,
      undefined,
      context,
      metadata,
    );
    expect(regenerated.currentVersionNumber).toBe(2);
    expect(createVersion).toHaveBeenCalledWith(
      expect.objectContaining({ versionNumber: 2 }),
    );
    expect(updateDraft).toHaveBeenCalledWith(
      { organizationId, workspaceId },
      draftId,
      1,
      { currentVersionNumber: 2, status: "draft" },
    );
  });

  it("fails before provider execution when AI is disabled", async () => {
    const service = createService(false);
    await expect(
      service.generate({ strategyArtifactId: strategyId }, context, metadata),
    ).rejects.toMatchObject({ code: "AI_EXECUTION_DISABLED" });
    expect(executeRuntime).not.toHaveBeenCalled();
  });

  const createService = (executionEnabled: boolean) =>
    new EmailDraftGenerationService(
      runtime,
      prompts,
      models,
      approvedContext,
      repositories,
      unitOfWork,
      audit,
      { executionEnabled },
      graph,
    );
});
