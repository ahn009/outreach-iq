import type {
  AiArtifact,
  AiArtifactRepository,
  AiArtifactReviewRepository,
  EmailDraft,
  EmailDraftRepositories,
  EmailDraftUnitOfWork,
  EmailDraftVersion,
  EmailDraftVersionArtifact,
} from "@outreach-iq/database";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthenticatedRequestContext } from "../src/modules/authentication/authentication.types.js";
import type { AiAuditService } from "../src/modules/ai/ai-audit.service.js";
import { EmailDraftService } from "../src/modules/ai/email-intelligence/email-draft.service.js";

const organizationId = "70000000-0000-4000-8000-000000000001";
const workspaceId = "70000000-0000-4000-8000-000000000002";
const userId = "70000000-0000-4000-8000-000000000003";
const draftId = "70000000-0000-4000-8000-000000000004";
const versionId = "70000000-0000-4000-8000-000000000005";
const strategyId = "70000000-0000-4000-8000-000000000006";
const context = {
  organization: { id: organizationId },
  user: { id: userId },
  workspace: { id: workspaceId },
} as unknown as AuthenticatedRequestContext;
const requestMetadata = {
  correlationId: "70000000-0000-4000-8000-000000000007",
  ipAddress: null,
  requestId: "70000000-0000-4000-8000-000000000008",
  userAgent: null,
};

const draft = (status: EmailDraft["status"]): EmailDraft => ({
  companyId: "70000000-0000-4000-8000-000000000009",
  contactId: "70000000-0000-4000-8000-000000000010",
  createdAt: new Date(),
  createdByUserId: userId,
  currentVersionNumber: 1,
  id: draftId,
  organizationId,
  status,
  strategyArtifactId: strategyId,
  updatedAt: new Date(),
  version: 1,
  workspaceId,
});

const version: EmailDraftVersion = {
  cachedInputTokens: 0,
  completionTokens: 20,
  createdAt: new Date(),
  draftId,
  estimatedCost: 0.01,
  id: versionId,
  organizationId,
  promptTokens: 20,
  reasoningTokens: 0,
  selectedCtaRank: 1,
  selectedOpeningRank: 1,
  selectedSubjectRank: 1,
  totalLatencyMs: 100,
  totalTokens: 40,
  versionNumber: 1,
  workspaceId,
};

const outputByRole = {
  deliverability: {
    ctaAggressiveness: "balanced",
    deliverabilityScore: 92,
    excessiveCapitalization: false,
    improvements: [],
    linkCount: 0,
    promotionalLanguage: [],
    readingDifficulty: "easy",
    spamRisk: "low",
    spamTriggerWords: [],
  },
  quality: {
    evidenceCoverage: 95,
    finalQualityScore: 90,
    grammar: 95,
    hallucinationRisk: "low",
    improvementRecommendations: [],
    personalizationQuality: 90,
    persuasiveness: 85,
    professionalism: 95,
    readability: 95,
    readyForReview: true,
    toneConsistency: 90,
  },
  verification: {
    results: [
      {
        evidenceIds: [],
        factual: false,
        reason: "Non-factual CTA.",
        sentence: "Would a brief call be useful?",
        supported: false,
      },
    ],
    unsupportedStatements: [],
    verified: true,
  },
} as const;

describe("email draft lifecycle service", () => {
  const findArtifactById = vi.fn();
  const findArtifactsByIds = vi.fn();
  const artifacts = {
    findById: findArtifactById,
    findByIds: findArtifactsByIds,
  } as unknown as AiArtifactRepository;
  const appendReview = vi.fn();
  const reviews = {
    append: appendReview,
  } as unknown as AiArtifactReviewRepository;
  const findDraft = vi.fn();
  const listDrafts = vi.fn();
  const updateDraft = vi.fn();
  const appendLifecycle = vi.fn();
  const listLifecycle = vi.fn();
  const findVersion = vi.fn();
  const listVersions = vi.fn();
  const listArtifacts = vi.fn();
  const listEvidence = vi.fn();
  const listPrompts = vi.fn();
  const repositories = {
    drafts: {
      findById: findDraft,
      list: listDrafts,
      updateState: updateDraft,
    },
    lifecycle: {
      append: appendLifecycle,
      list: listLifecycle,
    },
    versions: {
      findByNumber: findVersion,
      list: listVersions,
      listArtifacts,
      listEvidence,
      listPrompts,
    },
  } as unknown as EmailDraftRepositories;
  const unitOfWork = {
    execute: vi.fn(
      <Result>(
        _scope: unknown,
        work: (value: {
          ai: { artifacts: AiArtifactRepository };
          emailDrafts: EmailDraftRepositories;
        }) => Promise<Result>,
      ) => work({ ai: { artifacts }, emailDrafts: repositories }),
    ),
  } as unknown as EmailDraftUnitOfWork;
  const recordAudit = vi.fn().mockResolvedValue(undefined);
  const audit = {
    record: recordAudit,
  } as unknown as AiAuditService;
  const service = new EmailDraftService(
    repositories,
    artifacts,
    reviews,
    unitOfWork,
    audit,
  );
  const artifactLinks: readonly EmailDraftVersionArtifact[] = Object.keys(
    outputByRole,
  ).map((role, index) => ({
    artifactId: `70000000-0000-4000-8000-${String(index + 20).padStart(12, "0")}`,
    createdAt: new Date(),
    draftVersionId: versionId,
    id: `70000000-0000-4000-8000-${String(index + 30).padStart(12, "0")}`,
    organizationId,
    role: role as "deliverability" | "quality" | "verification",
    workspaceId,
  }));

  beforeEach(() => {
    vi.clearAllMocks();
    findVersion.mockResolvedValue(version);
    appendLifecycle.mockImplementation((input) =>
      Promise.resolve({
        ...input,
        createdAt: new Date(),
        id: crypto.randomUUID(),
      }),
    );
    listArtifacts.mockResolvedValue(artifactLinks);
    findArtifactsByIds.mockImplementation(
      (_scope: unknown, ids: readonly string[]) =>
        Promise.resolve(
          ids.map((id: string, index: number) => {
            const role = Object.keys(outputByRole)[
              index
            ] as keyof typeof outputByRole;
            return {
              id,
              output: outputByRole[role],
            } as unknown as AiArtifact;
          }),
        ),
    );
  });

  it("approves only an in-review version that passes every quality gate", async () => {
    findDraft.mockResolvedValue(draft("in_review"));
    updateDraft.mockResolvedValue({
      ...draft("approved"),
      version: 2,
    });
    const result = await service.transition(
      draftId,
      "approve",
      1,
      "Reviewed.",
      context,
      requestMetadata,
    );
    expect(result.status).toBe("approved");
    expect(appendLifecycle).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "approved",
        fromStatus: "in_review",
        toStatus: "approved",
      }),
    );
    expect(recordAudit).toHaveBeenCalledOnce();
  });

  it("blocks approval when model verification or quality gates fail", async () => {
    findDraft.mockResolvedValue(draft("in_review"));
    findArtifactsByIds.mockResolvedValue(
      artifactLinks.map(
        (link: EmailDraftVersionArtifact) =>
          ({
            id: link.artifactId,
            output:
              link.role === "quality"
                ? { ...outputByRole.quality, finalQualityScore: 20 }
                : outputByRole[link.role as keyof typeof outputByRole],
          }) as unknown as AiArtifact,
      ),
    );
    await expect(
      service.transition(draftId, "approve", 1, null, context, requestMetadata),
    ).rejects.toMatchObject({
      code: "EMAIL_DRAFT_QUALITY_GATE_FAILED",
      statusCode: 422,
    });
    expect(updateDraft).not.toHaveBeenCalled();
  });

  it("enforces state transitions and optimistic versions", async () => {
    findDraft.mockResolvedValue(draft("approved"));
    await expect(
      service.transition(draftId, "review", 1, null, context, requestMetadata),
    ).rejects.toMatchObject({ code: "EMAIL_DRAFT_TRANSITION_INVALID" });

    findDraft.mockResolvedValue({
      ...draft("draft"),
      version: 2,
    });
    await expect(
      service.transition(draftId, "review", 1, null, context, requestMetadata),
    ).rejects.toMatchObject({ code: "EMAIL_DRAFT_CONFLICT" });
  });

  it("appends strategy approvals and audits the decision", async () => {
    findArtifactById.mockResolvedValue({
      artifactType: "outreach_strategy",
      id: strategyId,
    });
    appendReview.mockResolvedValue({
      artifactId: strategyId,
      createdAt: new Date(),
      decision: "approved",
      id: "70000000-0000-4000-8000-000000000099",
      notes: "Approved",
      organizationId,
      reviewerUserId: userId,
      workspaceId,
    });
    const review = await service.reviewArtifact(
      strategyId,
      "approved",
      "Approved",
      context,
      requestMetadata,
    );
    expect(review.decision).toBe("approved");
    expect(appendReview).toHaveBeenCalledWith(
      expect.objectContaining({
        artifactId: strategyId,
        reviewerUserId: userId,
      }),
    );
  });
});
