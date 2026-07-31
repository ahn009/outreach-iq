import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createAiRepositories, PrismaAiUnitOfWork } from "../../src/index.js";
import {
  connectTestDatabase,
  databaseClient,
  disconnectTestDatabase,
  repositories,
  resetTestDatabase,
} from "./test-context.js";

const ai = createAiRepositories(databaseClient);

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

describe("AI repositories", () => {
  beforeAll(connectTestDatabase);
  beforeEach(resetTestDatabase);
  afterAll(disconnectTestDatabase);

  it("persists versioned configuration and execution telemetry with tenant isolation", async () => {
    const scope = await createTenant("ai-one");
    const other = await createTenant("ai-two");
    const company = await databaseClient.company.create({
      data: {
        ...scope,
        name: "AI Company",
        normalizedName: "ai company",
      },
    });
    const prompt = await ai.prompts.create({
      ...scope,
      active: true,
      description: "Summarize validated research.",
      key: "research-summary",
      name: "Research summary",
    });
    const version = await ai.prompts.createVersion({
      ...scope,
      content: "---SYSTEM---\nSafe.\n---USER---\n{{evidence}}",
      contentHash: "a".repeat(64),
      createdByUserId: null,
      metadata: { lifecycle: "phase-7" },
      outputSchema: { type: "object" },
      promptId: prompt.id,
      variables: [
        {
          description: "Evidence context",
          name: "evidence",
          required: true,
        },
      ],
      versionTag: "1.0.0",
    });
    const route = await ai.modelRoutes.create({
      ...scope,
      agentName: "research-summary",
      cachedInputCostPerMillion: 0.25,
      enabled: true,
      inputCostPerMillion: 2.5,
      isDefault: true,
      maxOutputTokens: 2_048,
      model: "gpt-5.6-terra",
      outputCostPerMillion: 15,
      provider: "openai",
      reasoningEffort: "low",
      routeKey: "research-summary.standard",
    });
    const execution = await ai.executions.create({
      ...scope,
      agentName: "research-summary",
      agentVersion: "1.0.0",
      approvalStatus: "not_required",
      correlationId: crypto.randomUUID(),
      inputHash: "b".repeat(64),
      parentExecutionId: null,
      promptVersionId: version.id,
      requestedByUserId: null,
      rootExecutionId: null,
      timeoutMs: 30_000,
    });
    const running = await ai.executions.update(
      scope,
      execution.id,
      execution.version,
      {
        model: route.model,
        modelRouteKey: route.routeKey,
        promptVersionId: version.id,
        provider: route.provider,
        startedAt: new Date(),
        status: "running",
      },
    );
    await ai.executions.appendEvent({
      ...scope,
      attempt: 0,
      executionId: execution.id,
      metadata: { agentVersion: "1.0.0" },
      occurredAt: new Date(),
      type: "started",
    });
    await ai.executions.update(scope, execution.id, running.version, {
      completionTokens: 10,
      estimatedCost: 0.0002,
      finishedAt: new Date(),
      output: { gaps: [], highlights: [], summary: "Validated." },
      promptTokens: 20,
      status: "succeeded",
      totalTokens: 30,
    });
    await ai.memory.upsert({
      ...scope,
      executionId: execution.id,
      expiresAt: new Date(Date.now() + 60_000),
      key: "final-output",
      value: { summary: "Validated." },
    });
    await ai.memory.upsert({
      ...scope,
      executionId: execution.id,
      expiresAt: new Date(Date.now() + 120_000),
      key: "final-output",
      value: { summary: "Updated." },
    });
    await ai.memory.upsert({
      ...scope,
      executionId: execution.id,
      expiresAt: new Date(Date.now() - 1_000),
      key: "expired-output",
      value: { summary: "Expired." },
    });
    const child = await ai.executions.create({
      ...scope,
      agentName: "fact-verification",
      agentVersion: "1.0.0",
      approvalStatus: "pending",
      correlationId: crypto.randomUUID(),
      inputHash: "d".repeat(64),
      parentExecutionId: execution.id,
      promptVersionId: null,
      requestedByUserId: null,
      rootExecutionId: execution.id,
      timeoutMs: 10_000,
    });
    await ai.executions.linkEvidence(scope, execution.id, []);
    const profileArtifact = await ai.artifacts.create({
      ...scope,
      agentName: "company-profile",
      agentVersion: "1.0.0",
      artifactType: "company_profile",
      cachedInputTokens: 0,
      companyId: company.id,
      completionTokens: 10,
      contactId: null,
      estimatedCost: 0.0002,
      executionId: execution.id,
      fallback: false,
      input: { companyId: company.id, evidenceIds: [] },
      latencyMs: 15,
      model: route.model,
      output: { analysisStatus: "complete" },
      promptTokens: 20,
      promptVersionId: version.id,
      provider: route.provider,
      reasoningTokens: 0,
      totalTokens: 30,
    });
    const painArtifact = await ai.artifacts.create({
      ...scope,
      agentName: "pain-point-analysis",
      agentVersion: "1.0.0",
      artifactType: "pain_point_analysis",
      cachedInputTokens: 0,
      companyId: company.id,
      completionTokens: 0,
      contactId: null,
      estimatedCost: 0,
      executionId: child.id,
      fallback: true,
      input: { companyId: company.id, evidenceIds: [] },
      latencyMs: 0,
      model: route.model,
      output: { analysisStatus: "insufficient_evidence", painPoints: [] },
      promptTokens: 0,
      promptVersionId: version.id,
      provider: route.provider,
      reasoningTokens: 0,
      totalTokens: 0,
    });
    await ai.artifacts.linkDependencies(scope, painArtifact.id, [
      profileArtifact.id,
    ]);
    await ai.artifacts.linkEvidence(scope, profileArtifact.id, []);

    await expect(ai.prompts.findByKey(other, prompt.key)).resolves.toBeNull();
    await expect(ai.prompts.list(scope)).resolves.toEqual([
      expect.objectContaining({ id: prompt.id }),
    ]);
    await expect(
      ai.prompts.findVersionById(scope, version.id),
    ).resolves.toMatchObject({ contentHash: "a".repeat(64) });
    await expect(
      ai.prompts.findVersionByTag(scope, prompt.id, "1.0.0"),
    ).resolves.toMatchObject({ id: version.id });
    await expect(
      ai.prompts.listVersions(scope, prompt.id),
    ).resolves.toHaveLength(1);
    await expect(
      ai.modelRoutes.findByKey(scope, route.routeKey),
    ).resolves.toMatchObject({ id: route.id });
    await expect(ai.modelRoutes.list(scope)).resolves.toHaveLength(1);
    await expect(
      ai.modelRoutes.listForAgent(scope, route.agentName),
    ).resolves.toEqual([expect.objectContaining({ id: route.id })]);
    const updatedRoute = await ai.modelRoutes.update(
      scope,
      route.id,
      route.version,
      { maxOutputTokens: 4_096, reasoningEffort: "medium" },
    );
    expect(updatedRoute).toMatchObject({
      maxOutputTokens: 4_096,
      reasoningEffort: "medium",
      version: 2,
    });
    await expect(
      ai.modelRoutes.update(scope, route.id, route.version, { enabled: false }),
    ).rejects.toThrow(/AI model route/);
    await expect(
      ai.executions.findById(other, execution.id),
    ).resolves.toBeNull();
    await expect(
      ai.artifacts.findById(other, profileArtifact.id),
    ).resolves.toBeNull();
    await expect(
      ai.artifacts.findLatest(scope, company.id, "company_profile"),
    ).resolves.toMatchObject({ id: profileArtifact.id });
    await expect(
      ai.artifacts.list(scope, {
        companyId: company.id,
        page: 1,
        pageSize: 25,
      }),
    ).resolves.toMatchObject({ total: 2 });
    await expect(
      ai.artifacts.listDependencyIds(scope, painArtifact.id),
    ).resolves.toEqual([profileArtifact.id]);
    await expect(
      ai.artifacts.listEvidenceIds(scope, profileArtifact.id),
    ).resolves.toEqual([]);
    await expect(
      ai.executions.list(scope, { page: 1, pageSize: 25 }),
    ).resolves.toMatchObject({ total: 2 });
    await expect(
      ai.executions.listEvents(scope, execution.id),
    ).resolves.toEqual([expect.objectContaining({ type: "started" })]);
    await expect(
      ai.executions.listChildren(scope, execution.id),
    ).resolves.toEqual([expect.objectContaining({ id: child.id })]);
    await expect(
      ai.executions.listEvidenceIds(scope, execution.id),
    ).resolves.toEqual([]);
    await expect(
      ai.executions.list(scope, {
        agentName: "research-summary",
        page: 1,
        pageSize: 25,
        status: "succeeded",
      }),
    ).resolves.toMatchObject({ total: 1 });
    await expect(
      ai.memory.list(scope, execution.id, new Date()),
    ).resolves.toEqual([
      expect.objectContaining({
        key: "final-output",
        value: { summary: "Updated." },
      }),
    ]);
    await expect(ai.memory.deleteExpired(scope, new Date())).resolves.toBe(1);
    await expect(ai.executions.summarizeCost(scope)).resolves.toMatchObject({
      estimatedCost: 0.0002,
      executionCount: 1,
      totalTokens: 30,
    });
    await expect(
      databaseClient.aiPromptVersion.update({
        data: { content: "mutated" },
        where: { id: version.id },
      }),
    ).rejects.toThrow(/immutable/i);
    await expect(
      databaseClient.aiArtifact.update({
        data: { output: { mutated: true } },
        where: { id: profileArtifact.id },
      }),
    ).rejects.toThrow(/immutable/i);
    await expect(
      ai.executions.update(scope, execution.id, 1, { status: "failed" }),
    ).rejects.toThrow(/AI execution/);
  });

  it("rolls back execution state and events atomically", async () => {
    const scope = await createTenant("ai-rollback");
    const unitOfWork = new PrismaAiUnitOfWork(databaseClient);
    await expect(
      unitOfWork.execute(scope, async (transaction) => {
        await transaction.executions.create({
          ...scope,
          agentName: "research-summary",
          agentVersion: "1.0.0",
          approvalStatus: "not_required",
          correlationId: crypto.randomUUID(),
          inputHash: "c".repeat(64),
          parentExecutionId: null,
          promptVersionId: null,
          requestedByUserId: null,
          rootExecutionId: null,
          timeoutMs: 30_000,
        });
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    await expect(
      ai.executions.list(scope, { page: 1, pageSize: 25 }),
    ).resolves.toMatchObject({ total: 0 });
  });
});
