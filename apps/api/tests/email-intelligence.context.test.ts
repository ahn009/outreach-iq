import type {
  AiArtifact,
  AiArtifactRepository,
  AiArtifactReviewRepository,
} from "@outreach-iq/database";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { EmailIntelligenceContextService } from "../src/modules/ai/email-intelligence/email-intelligence-context.service.js";

const organizationId = "70000000-0000-4000-8000-000000000001";
const workspaceId = "70000000-0000-4000-8000-000000000002";
const companyId = "70000000-0000-4000-8000-000000000003";
const contactId = "70000000-0000-4000-8000-000000000004";
const strategyId = "70000000-0000-4000-8000-000000000005";
const profileId = "70000000-0000-4000-8000-000000000006";
const evidenceId = "70000000-0000-4000-8000-000000000007";
const scope = { organizationId, workspaceId };

const artifact = (
  id: string,
  agentName: string,
  artifactType: AiArtifact["artifactType"],
): AiArtifact =>
  ({
    agentName,
    artifactType,
    companyId,
    contactId,
    id,
    organizationId,
    output: { summary: "Approved structured output" },
    workspaceId,
  }) as unknown as AiArtifact;

const strategy = artifact(strategyId, "outreach-strategy", "outreach_strategy");
const profile = artifact(profileId, "company-profile", "company_profile");

describe("email intelligence approved context", () => {
  const findArtifactById = vi.fn();
  const findArtifactsByIds = vi.fn();
  const listDependencyIds = vi.fn();
  const listEvidenceIds = vi.fn();
  const artifacts = {
    findById: findArtifactById,
    findByIds: findArtifactsByIds,
    listDependencyIds,
    listEvidenceIds,
  } as unknown as AiArtifactRepository;
  const findLatestReview = vi.fn();
  const reviews = {
    findLatest: findLatestReview,
  } as unknown as AiArtifactReviewRepository;
  const service = new EmailIntelligenceContextService(artifacts, reviews);

  beforeEach(() => {
    vi.clearAllMocks();
    findArtifactById.mockResolvedValue(strategy);
    findLatestReview.mockResolvedValue({
      artifactId: strategyId,
      createdAt: new Date(),
      decision: "approved",
      id: "70000000-0000-4000-8000-000000000008",
      notes: null,
      organizationId,
      reviewerUserId: "70000000-0000-4000-8000-000000000009",
      workspaceId,
    });
    listDependencyIds.mockImplementation((_scope, id) =>
      Promise.resolve(id === strategyId ? [profileId] : []),
    );
    findArtifactsByIds.mockResolvedValue([profile]);
    listEvidenceIds.mockResolvedValue([evidenceId]);
  });

  it("loads the immutable approved graph and evidence within tenant scope", async () => {
    const result = await service.load(scope, strategyId);
    expect(result).toMatchObject({
      companyId,
      contactId,
      evidenceIds: [evidenceId],
      strategyArtifactId: strategyId,
    });
    expect(Object.keys(result.upstreamArtifacts)).toEqual([
      "outreach-strategy",
      "company-profile",
    ]);
    expect(findArtifactById).toHaveBeenCalledWith(scope, strategyId);
    expect(findLatestReview).toHaveBeenCalledWith(scope, strategyId);
  });

  it("fails closed when the latest strategy review is not approved", async () => {
    findLatestReview.mockResolvedValue({
      artifactId: strategyId,
      createdAt: new Date(),
      decision: "rejected",
      id: "70000000-0000-4000-8000-000000000010",
      notes: "Not suitable",
      organizationId,
      reviewerUserId: null,
      workspaceId,
    });
    await expect(service.load(scope, strategyId)).rejects.toMatchObject({
      code: "EMAIL_STRATEGY_NOT_APPROVED",
    });
  });

  it("rejects missing dependencies and empty evidence graphs", async () => {
    findArtifactsByIds.mockResolvedValueOnce([]);
    await expect(service.load(scope, strategyId)).rejects.toMatchObject({
      code: "EMAIL_STRATEGY_GRAPH_INCOMPLETE",
    });

    findArtifactsByIds.mockResolvedValue([profile]);
    listEvidenceIds.mockResolvedValue([]);
    await expect(service.load(scope, strategyId)).rejects.toMatchObject({
      code: "EMAIL_STRATEGY_EVIDENCE_MISSING",
    });
  });
});
