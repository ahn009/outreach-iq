import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  createLeadRepositories,
  createResearchRepositories,
  PrismaResearchUnitOfWork,
} from "../../src/index.js";
import {
  connectTestDatabase,
  databaseClient,
  disconnectTestDatabase,
  repositories,
  resetTestDatabase,
} from "./test-context.js";

const research = createResearchRepositories(databaseClient);
const leads = createLeadRepositories(databaseClient);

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
  const company = await leads.companies.create({
    name: `${slug} Company`,
    organizationId: organization.id,
    website: `https://${slug}.example.com`,
    workspaceId: workspace.id,
  });
  return {
    company,
    scope: {
      organizationId: organization.id,
      workspaceId: workspace.id,
    },
  };
};

describe("research repositories", () => {
  beforeAll(connectTestDatabase);
  beforeEach(resetTestDatabase);
  afterAll(disconnectTestDatabase);

  it("persists immutable evidence lineage with strict tenant isolation", async () => {
    const { company, scope } = await createTenant("research-one");
    const other = await createTenant("research-two");
    const job = await research.jobs.create({
      ...scope,
      companyId: company.id,
      correlationId: crypto.randomUUID(),
      maxSources: 8,
      requestedByUserId: null,
      rootUrl: company.website ?? "https://research-one.example.com",
    });
    const running = await research.jobs.update(scope, job.id, job.version, {
      startedAt: new Date(),
      status: "running",
    });
    const source = await research.sources.createOrGet({
      ...scope,
      canonicalUrl: company.website ?? "https://research-one.example.com",
      companyId: company.id,
      discoveryMethod: "seed",
      normalizedCanonicalUrl:
        company.website ?? "https://research-one.example.com",
      normalizedHost: "research-one.example.com",
      originalUrl: company.website ?? "https://research-one.example.com",
      sourceType: "website",
    });
    const sameSource = await research.sources.createOrGet({
      ...scope,
      canonicalUrl: source.canonicalUrl,
      companyId: company.id,
      discoveryMethod: "html_link",
      normalizedCanonicalUrl: source.normalizedCanonicalUrl,
      normalizedHost: source.normalizedHost,
      originalUrl: source.originalUrl,
      sourceType: "website",
    });
    expect(sameSource.id).toBe(source.id);
    const attempt = await research.records.createAttempt({
      ...scope,
      attemptNumber: 1,
      fetchMethod: "http",
      requestedUrl: source.canonicalUrl,
      researchJobId: job.id,
      sourceId: source.id,
    });
    await research.records.finishAttempt(scope, attempt.id, {
      durationMs: 20,
      finishedAt: new Date(),
      httpStatus: 200,
      retryable: false,
      status: "succeeded",
    });
    const snapshot = await research.records.createSnapshot({
      ...scope,
      attemptId: attempt.id,
      canonicalUrl: source.canonicalUrl,
      characterEncoding: "utf-8",
      contentHash: "a".repeat(64),
      contentType: "text/html",
      duplicateOfSnapshotId: null,
      extractedMarkdown: "# Research One",
      extractionVersion: "html-v1",
      fetchDurationMs: 20,
      fetchedAt: new Date(),
      fetchMethod: "http",
      httpStatus: 200,
      language: "en",
      originalUrl: source.originalUrl,
      qualityScore: 0.9,
      rawByteLength: 100,
      rawStorageKey: `${scope.organizationId}/snapshot.gz`,
      redirectChain: [],
      researchJobId: job.id,
      responseHeaders: { "content-type": "text/html" },
      sourceId: source.id,
      storedByteLength: 80,
    });
    await research.records.createMetadata({
      ...scope,
      author: null,
      canonicalUrl: source.canonicalUrl,
      description: "A public company",
      headings: [{ level: 1, text: "Research One" }],
      images: [],
      internalLinks: [],
      jsonLd: [],
      microdata: [],
      modifiedAt: null,
      navigation: [],
      openGraph: {},
      publishedAt: null,
      robots: ["index"],
      snapshotId: snapshot.id,
      socialLinks: [],
      title: "Research One",
    });
    const profile = await research.profiles.getOrCreate(scope, company.id);
    const fact = await research.records.createFact({
      ...scope,
      companyId: company.id,
      confidence: 0.98,
      displayValue: "Research One",
      extractionMethod: "html_metadata",
      factType: "website_title",
      fingerprint: "b".repeat(64),
      observedAt: snapshot.fetchedAt,
      profileId: profile.id,
      researchJobId: job.id,
      snapshotId: snapshot.id,
      sourceId: source.id,
      value: "Research One",
    });
    const evidence = await research.records.createEvidence({
      ...scope,
      confidence: 0.98,
      evidenceType: "metadata",
      excerpt: "Research One",
      extractionMethod: "html_metadata",
      factId: fact.id,
      fingerprint: "c".repeat(64),
      locator: { selector: "title" },
      observedAt: snapshot.fetchedAt,
      snapshotId: snapshot.id,
      sourceId: source.id,
      sourceUrl: source.canonicalUrl,
    });
    const recordedError = await research.records.createError({
      ...scope,
      attemptId: attempt.id,
      code: "EXTRACTION_WARNING",
      details: { selector: "title" },
      message: "A recoverable extraction warning.",
      occurredAt: new Date(),
      requestedUrl: source.canonicalUrl,
      researchJobId: job.id,
      retryable: false,
      sourceId: source.id,
      stage: "extraction",
    });
    await research.profiles.update(scope, profile.id, {
      factCount: 1,
      lastResearchedAt: snapshot.fetchedAt,
      lastResearchJobId: job.id,
      sourceCount: 1,
      status: "complete",
    });
    await research.jobs.update(scope, job.id, running.version, {
      factsCreated: 1,
      finishedAt: new Date(),
      snapshotsCreated: 1,
      sourcesDiscovered: 1,
      sourcesProcessed: 1,
      status: "completed",
    });

    await expect(
      research.jobs.findById(other.scope, job.id),
    ).resolves.toBeNull();
    await expect(research.jobs.findById(scope, job.id)).resolves.toMatchObject({
      status: "completed",
    });
    await expect(
      research.jobs.list(scope, {
        companyId: company.id,
        page: 1,
        pageSize: 10,
        status: "completed",
      }),
    ).resolves.toMatchObject({ total: 1 });
    await expect(
      research.jobs.update(scope, job.id, 1, { status: "failed" }),
    ).rejects.toThrow(/ResearchJob/);
    await research.sources.markFetched(scope, source.id, new Date());
    await expect(
      research.sources.findById(scope, source.id),
    ).resolves.toMatchObject({ id: source.id });
    await expect(
      research.sources.listByCompany(scope, company.id),
    ).resolves.toHaveLength(1);
    await expect(
      research.records.findSnapshotById(scope, snapshot.id),
    ).resolves.toMatchObject({ id: snapshot.id });
    await expect(
      research.records.findLatestSnapshotByHash(scope, snapshot.contentHash),
    ).resolves.toMatchObject({ id: snapshot.id });
    await expect(
      research.records.listAttemptsByJob(scope, job.id),
    ).resolves.toHaveLength(1);
    await expect(
      research.records.listErrorsByJob(scope, job.id),
    ).resolves.toEqual([expect.objectContaining({ id: recordedError.id })]);
    await expect(
      research.records.listEvidenceByJob(scope, job.id),
    ).resolves.toEqual([expect.objectContaining({ id: evidence.id })]);
    await expect(
      research.records.listSnapshotsByJob(scope, job.id),
    ).resolves.toEqual([expect.objectContaining({ id: snapshot.id })]);
    await expect(
      research.records.findEvidenceById(scope, evidence.id),
    ).resolves.toMatchObject({ snapshotId: snapshot.id });
    await expect(
      research.profiles.findByCompany(scope, company.id),
    ).resolves.toMatchObject({ id: profile.id });
    await expect(
      research.profiles.getOrCreate(scope, company.id),
    ).resolves.toMatchObject({ id: profile.id });
    await expect(
      research.profiles.listFacts(scope, profile.id),
    ).resolves.toEqual([expect.objectContaining({ id: fact.id })]);
    await expect(
      databaseClient.researchSnapshot.update({
        data: { extractedMarkdown: "mutated" },
        where: { id: snapshot.id },
      }),
    ).rejects.toThrow(/immutable/i);
  });

  it("rolls back research transactions atomically", async () => {
    const { company, scope } = await createTenant("research-rollback");
    const unitOfWork = new PrismaResearchUnitOfWork(databaseClient);
    await expect(
      unitOfWork.execute(scope, async (transaction) => {
        await transaction.jobs.create({
          ...scope,
          companyId: company.id,
          correlationId: crypto.randomUUID(),
          maxSources: 4,
          requestedByUserId: null,
          rootUrl: company.website ?? "https://research-rollback.example.com",
        });
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    await expect(
      research.jobs.list(scope, { page: 1, pageSize: 25 }),
    ).resolves.toMatchObject({ total: 0 });
  });
});
