import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  createAiRepositories,
  createEmailDraftRepositories,
  PrismaEmailDraftUnitOfWork,
} from "../../src/index.js";
import {
  connectTestDatabase,
  databaseClient,
  disconnectTestDatabase,
  repositories,
  resetTestDatabase,
} from "./test-context.js";

const ai = createAiRepositories(databaseClient);
const emailDrafts = createEmailDraftRepositories(databaseClient);

const createTenant = async (slug: string) => {
  const organization = await repositories.organizations.create({
    name: slug,
    slug,
  });
  const workspace = await repositories.workspaces.create({
    isDefault: true,
    name: "Primary",
    organizationId: organization.id,
    slug: "primary",
  });
  return {
    organizationId: organization.id,
    workspaceId: workspace.id,
  };
};

describe("email draft repositories", () => {
  beforeAll(connectTestDatabase);
  beforeEach(resetTestDatabase);
  afterAll(disconnectTestDatabase);

  it("persists tenant-isolated append-only draft versions and lifecycle", async () => {
    const scope = await createTenant("email-drafts");
    const other = await createTenant("email-drafts-other");
    const company = await databaseClient.company.create({
      data: {
        ...scope,
        name: "Draft Company",
        normalizedName: "draft company",
      },
    });
    const contact = await databaseClient.contact.create({
      data: {
        ...scope,
        companyId: company.id,
        firstName: "Ava",
        fullName: "Ava Owner",
        lastName: "Owner",
        normalizedEmail: "ava@example.test",
      },
    });
    const prompt = await ai.prompts.create({
      ...scope,
      active: true,
      description: "Strategy prompt",
      key: "outreach-strategy",
      name: "Outreach strategy",
    });
    const promptVersion = await ai.prompts.createVersion({
      ...scope,
      content: "---SYSTEM---\nSafe\n---USER---\n{{input}}",
      contentHash: "a".repeat(64),
      createdByUserId: null,
      metadata: {},
      outputSchema: { type: "object" },
      promptId: prompt.id,
      variables: [{ description: "Input", name: "input", required: true }],
      versionTag: "1.0.0",
    });
    const execution = await ai.executions.create({
      ...scope,
      agentName: "outreach-strategy",
      agentVersion: "1.0.0",
      approvalStatus: "pending",
      correlationId: crypto.randomUUID(),
      inputHash: "b".repeat(64),
      parentExecutionId: null,
      promptVersionId: promptVersion.id,
      requestedByUserId: null,
      rootExecutionId: null,
      timeoutMs: 45_000,
    });
    const strategy = await ai.artifacts.create({
      ...scope,
      agentName: "outreach-strategy",
      agentVersion: "1.0.0",
      artifactType: "outreach_strategy",
      cachedInputTokens: 0,
      companyId: company.id,
      completionTokens: 10,
      contactId: contact.id,
      estimatedCost: 0.001,
      executionId: execution.id,
      fallback: false,
      input: { companyId: company.id, contactId: contact.id },
      latencyMs: 10,
      model: "gpt-5.6-terra",
      output: { primaryObjective: "Start a conversation." },
      promptTokens: 20,
      promptVersionId: promptVersion.id,
      provider: "openai",
      reasoningTokens: 0,
      totalTokens: 30,
    });
    const review = await ai.artifactReviews.append({
      ...scope,
      artifactId: strategy.id,
      decision: "approved",
      notes: "Approved for drafting.",
      reviewerUserId: null,
    });
    const draft = await emailDrafts.drafts.create({
      ...scope,
      companyId: company.id,
      contactId: contact.id,
      createdByUserId: null,
      strategyArtifactId: strategy.id,
    });
    const version = await emailDrafts.versions.create({
      ...scope,
      cachedInputTokens: 0,
      completionTokens: 10,
      draftId: draft.id,
      estimatedCost: 0.001,
      promptTokens: 20,
      reasoningTokens: 0,
      selectedCtaRank: 1,
      selectedOpeningRank: 1,
      selectedSubjectRank: 1,
      totalLatencyMs: 10,
      totalTokens: 30,
      versionNumber: 1,
    });
    await emailDrafts.versions.linkArtifacts(scope, version.id, [
      { artifactId: strategy.id, role: "plan" },
    ]);
    await emailDrafts.versions.linkPrompts(scope, version.id, [
      {
        agentName: strategy.agentName,
        promptVersionId: promptVersion.id,
      },
    ]);
    await emailDrafts.versions.linkEvidence(scope, version.id, []);
    await emailDrafts.lifecycle.append({
      ...scope,
      action: "generated",
      actorUserId: null,
      draftId: draft.id,
      draftVersionId: version.id,
      fromStatus: null,
      notes: null,
      toStatus: "draft",
    });

    await expect(
      ai.artifactReviews.findLatest(scope, strategy.id),
    ).resolves.toMatchObject({ id: review.id, decision: "approved" });
    await expect(
      ai.artifactReviews.list(scope, strategy.id),
    ).resolves.toHaveLength(1);
    await expect(
      ai.artifacts.findByIds(scope, [strategy.id]),
    ).resolves.toHaveLength(1);
    await expect(
      emailDrafts.drafts.findById(other, draft.id),
    ).resolves.toBeNull();
    await expect(
      emailDrafts.drafts.list(scope, {
        page: 1,
        pageSize: 25,
        status: "draft",
      }),
    ).resolves.toMatchObject({ total: 1 });
    await expect(emailDrafts.versions.list(scope, draft.id)).resolves.toEqual([
      expect.objectContaining({ id: version.id }),
    ]);
    await expect(
      emailDrafts.versions.findByNumber(scope, draft.id, 1),
    ).resolves.toMatchObject({ id: version.id });
    await expect(
      emailDrafts.versions.listArtifacts(scope, version.id),
    ).resolves.toHaveLength(1);
    await expect(
      emailDrafts.versions.listPrompts(scope, version.id),
    ).resolves.toHaveLength(1);
    await expect(
      emailDrafts.versions.listEvidence(scope, version.id),
    ).resolves.toEqual([]);
    await expect(emailDrafts.lifecycle.list(scope, draft.id)).resolves.toEqual([
      expect.objectContaining({ action: "generated" }),
    ]);

    const updated = await emailDrafts.drafts.updateState(
      scope,
      draft.id,
      draft.version,
      { status: "in_review" },
    );
    expect(updated).toMatchObject({ status: "in_review", version: 2 });
    await expect(
      emailDrafts.drafts.updateState(scope, draft.id, draft.version, {
        status: "approved",
      }),
    ).rejects.toThrow(/EmailDraft/);
    await expect(
      databaseClient.emailDraftVersion.update({
        data: { selectedSubjectRank: 2 },
        where: { id: version.id },
      }),
    ).rejects.toThrow(/immutable/i);
    await expect(
      databaseClient.aiArtifactReview.update({
        data: { notes: "mutated" },
        where: { id: review.id },
      }),
    ).rejects.toThrow(/immutable/i);
  });

  it("rolls back artifact review and draft creation in one unit of work", async () => {
    const scope = await createTenant("email-draft-rollback");
    const unitOfWork = new PrismaEmailDraftUnitOfWork(databaseClient);
    await expect(
      unitOfWork.execute(scope, async ({ emailDrafts: transactionDrafts }) => {
        await transactionDrafts.drafts.list(scope, { page: 1, pageSize: 10 });
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
  });
});
