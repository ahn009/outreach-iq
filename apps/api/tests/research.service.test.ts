import type {
  CompanyRepository,
  ResearchRepositories,
  ResearchUnitOfWork,
} from "@outreach-iq/database";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthenticatedRequestContext } from "../src/modules/authentication/authentication.types.js";
import { HtmlContentExtractor } from "../src/modules/research/content-extractor.js";
import { ResearchFetchError } from "../src/modules/research/research.errors.js";
import type { ResearchAuditService } from "../src/modules/research/research-audit.service.js";
import type { BrowserResearchFetcher } from "../src/modules/research/browser-fetcher.js";
import type { ResearchFetcher } from "../src/modules/research/http-fetcher.js";
import type { RobotsPolicyService } from "../src/modules/research/robots-policy.js";
import { ResearchService } from "../src/modules/research/research.service.js";
import type { ResearchUrlPolicy } from "../src/modules/research/url-policy.js";

const id = "70000000-0000-4000-8000-000000000001";
const id2 = "70000000-0000-4000-8000-000000000002";
const now = new Date("2026-07-29T00:00:00.000Z");
const context = {
  correlationId: id,
  membership: { id },
  organization: { id },
  requestId: id,
  role: { permissions: ["research.read", "research.manage"] },
  session: { expiresAt: now.toISOString(), id },
  user: { id },
  workspace: { id },
} as unknown as AuthenticatedRequestContext;
const requestMetadata = {
  correlationId: id,
  ipAddress: "203.0.113.2",
  requestId: id,
  userAgent: "test",
};
const baseJob = {
  companyId: id,
  correlationId: id,
  createdAt: now,
  deletedAt: null,
  errorsCount: 0,
  factsCreated: 0,
  finishedAt: null,
  id,
  maxSources: 1,
  organizationId: id,
  requestedByUserId: id,
  rootUrl: "https://example.com/",
  snapshotsCreated: 0,
  sourcesDiscovered: 0,
  sourcesProcessed: 0,
  startedAt: null,
  status: "pending" as const,
  updatedAt: now,
  version: 1,
  workspaceId: id,
};

const createHarness = (robotsFailure = false, browserAvailable = false) => {
  let updateCount = 0;
  const records = {
    createAttempt: vi.fn().mockResolvedValue({
      attemptNumber: 1,
      createdAt: now,
      durationMs: null,
      fetchMethod: "http",
      finishedAt: null,
      httpStatus: null,
      id: id2,
      organizationId: id,
      requestedUrl: "https://example.com/",
      researchJobId: id,
      retryable: false,
      sourceId: id2,
      startedAt: now,
      status: "running",
      updatedAt: now,
      version: 1,
      workspaceId: id,
    }),
    createError: vi.fn().mockResolvedValue({ id: id2 }),
    createEvidence: vi.fn().mockResolvedValue({ id: id2 }),
    createFact: vi.fn().mockResolvedValue({ id: id2 }),
    createMetadata: vi.fn().mockResolvedValue({ id: id2 }),
    createSnapshot: vi.fn().mockResolvedValue({ id: id2 }),
    findEvidenceById: vi.fn().mockResolvedValue({ id: id2 }),
    findLatestSnapshotByHash: vi.fn().mockResolvedValue(null),
    findSnapshotById: vi.fn().mockResolvedValue({
      attemptId: id2,
      canonicalUrl: "https://example.com/",
      characterEncoding: "utf-8",
      contentHash: "a".repeat(64),
      contentType: "text/html",
      createdAt: now,
      duplicateOfSnapshotId: null,
      extractedMarkdown: "# Acme",
      extractionVersion: "html-v1",
      fetchDurationMs: 5,
      fetchedAt: now,
      fetchMethod: "http",
      httpStatus: 200,
      id: id2,
      language: "en",
      organizationId: id,
      originalUrl: "https://example.com/",
      qualityScore: 0.9,
      rawByteLength: 100,
      rawContentEncoding: "gzip",
      rawStorageKey: "private/key",
      redirectChain: [],
      researchJobId: id,
      responseHeaders: {},
      sourceId: id2,
      storedByteLength: 50,
      version: 1,
      workspaceId: id,
    }),
    finishAttempt: vi.fn().mockResolvedValue({ id: id2 }),
    listAttemptsByJob: vi.fn().mockResolvedValue([]),
    listErrorsByJob: vi.fn().mockResolvedValue([]),
    listEvidenceByJob: vi.fn().mockResolvedValue([]),
    listSnapshotsByJob: vi.fn().mockResolvedValue([]),
  };
  const repositories = {
    jobs: {
      create: vi.fn().mockResolvedValue(baseJob),
      findById: vi.fn().mockResolvedValue(baseJob),
      list: vi.fn().mockResolvedValue({
        items: [baseJob],
        page: 1,
        pageSize: 25,
        total: 1,
        totalPages: 1,
      }),
      update: vi
        .fn()
        .mockImplementation(
          (
            _scope: unknown,
            _jobId: string,
            _version: number,
            update: Readonly<Record<string, unknown>>,
          ) => {
            updateCount += 1;
            return Promise.resolve({
              ...baseJob,
              ...update,
              status:
                updateCount === 1
                  ? "running"
                  : robotsFailure
                    ? "failed"
                    : "completed",
              version: updateCount + 1,
            });
          },
        ),
    },
    profiles: {
      findByCompany: vi.fn().mockResolvedValue({
        companyId: id,
        factCount: 0,
        id: id2,
      }),
      getOrCreate: vi.fn().mockResolvedValue({
        companyId: id,
        factCount: 0,
        id: id2,
        sourceCount: 0,
      }),
      listFacts: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({ id: id2 }),
    },
    records,
    sources: {
      createOrGet: vi.fn().mockResolvedValue({
        id: id2,
        sourceType: "website",
      }),
      findById: vi.fn().mockResolvedValue({ id: id2 }),
      listByCompany: vi.fn().mockResolvedValue([]),
      markFetched: vi.fn().mockResolvedValue(undefined),
    },
  } as unknown as ResearchRepositories;
  const companies = {
    findById: vi.fn().mockResolvedValue({
      domain: "example.com",
      id,
      website: "https://example.com",
    }),
  } as unknown as CompanyRepository;
  const richHtml = `<html lang="en"><head><title>Acme</title><meta name="description" content="A public company description"></head><body><h1>Acme</h1><p>${"public business information ".repeat(40)}</p><a href="/about">About</a><p>hello@example.com</p></body></html>`;
  const html = browserAvailable
    ? '<html><body><div id="root"></div></body></html>'
    : richHtml;
  const httpFetch = vi.fn().mockResolvedValue({
    body: Buffer.from(html),
    canonicalUrl: "https://example.com/",
    characterEncoding: "utf-8",
    contentType: "text/html",
    durationMs: 5,
    fetchedAt: now,
    headers: { "content-type": "text/html" },
    originalUrl: "https://example.com/",
    redirects: [],
    status: 200,
  });
  const httpFetcher = {
    fetch: httpFetch,
  } as unknown as ResearchFetcher;
  const browserFetch = vi.fn().mockResolvedValue({
    body: Buffer.from(richHtml),
    canonicalUrl: "https://example.com/",
    characterEncoding: "utf-8",
    contentType: "text/html",
    durationMs: 15,
    fetchedAt: now,
    headers: { "content-type": "text/html" },
    originalUrl: "https://example.com/",
    redirects: [],
    status: 200,
  });
  const browserFetcher = {
    available: browserAvailable,
    fetch: browserFetch,
  } as unknown as BrowserResearchFetcher;
  const unitOfWork = {
    execute: vi
      .fn()
      .mockImplementation(
        (_scope: unknown, work: (value: ResearchRepositories) => unknown) =>
          Promise.resolve(work(repositories)),
      ),
  } as unknown as ResearchUnitOfWork;
  const robots = {
    assertAllowed: robotsFailure
      ? vi
          .fn()
          .mockRejectedValue(
            new ResearchFetchError(
              "ROBOTS_DISALLOWED",
              "Research denied.",
              false,
            ),
          )
      : vi.fn().mockResolvedValue(undefined),
  } as unknown as RobotsPolicyService;
  const audit = {
    record: vi.fn().mockResolvedValue(undefined),
  } as unknown as ResearchAuditService;
  const service = new ResearchService(
    repositories,
    companies,
    unitOfWork,
    httpFetcher,
    browserFetcher,
    robots,
    new HtmlContentExtractor(),
    [],
    {
      store: vi.fn().mockResolvedValue({
        key: `${id}/${"a".repeat(64)}.gz`,
        storedByteLength: 50,
      }),
    },
    {
      normalize: (value: string) => new URL(value).toString(),
      validate: vi.fn().mockResolvedValue({
        addresses: [{ address: "93.184.216.34", family: 4 }],
        url: new URL("https://example.com"),
      }),
    } as unknown as ResearchUrlPolicy,
    audit,
  );
  return {
    audit,
    browserFetch,
    companies,
    httpFetch,
    records,
    repositories,
    service,
  };
};

describe("research service", () => {
  beforeEach(() => vi.clearAllMocks());

  it("orchestrates factual extraction, immutable lineage, and tenant-scoped reads", async () => {
    const { records, service } = createHarness();
    await expect(
      service.createJob(
        { companyId: id, maxSources: 1 },
        context,
        requestMetadata,
      ),
    ).resolves.toMatchObject({ status: "completed" });
    expect(records.createSnapshot).toHaveBeenCalledTimes(1);
    expect(records.createMetadata).toHaveBeenCalledTimes(1);
    expect(records.createFact).toHaveBeenCalled();
    expect(records.createEvidence).toHaveBeenCalled();
    await expect(
      service.listJobs({ page: 1, pageSize: 25 }, context),
    ).resolves.toMatchObject({
      total: 1,
    });
    await expect(service.getJob(id, context)).resolves.toMatchObject({
      job: { id },
    });
    await expect(service.getProfile(id, context)).resolves.toMatchObject({
      profile: { id: id2 },
    });
    await expect(service.getSource(id2, context)).resolves.toMatchObject({
      id: id2,
    });
    const snapshot = await service.getSnapshot(id2, context);
    expect(snapshot).not.toHaveProperty("rawStorageKey");
    await expect(service.getEvidence(id2, context)).resolves.toMatchObject({
      id: id2,
    });
  });

  it("records robots failures without persisting a snapshot", async () => {
    const { records, service } = createHarness(true);
    await expect(
      service.createJob(
        { companyId: id, maxSources: 1 },
        context,
        requestMetadata,
      ),
    ).resolves.toMatchObject({ errorsCount: 1, status: "failed" });
    expect(records.createError).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "ROBOTS_DISALLOWED",
        stage: "robots",
      }),
    );
    expect(records.createSnapshot).not.toHaveBeenCalled();
  });

  it("uses a browser only when the static quality gate requires fallback", async () => {
    const { browserFetch, records, service } = createHarness(false, true);
    await expect(
      service.createJob(
        { companyId: id, maxSources: 1 },
        context,
        requestMetadata,
      ),
    ).resolves.toMatchObject({ status: "completed" });
    expect(browserFetch).toHaveBeenCalledTimes(1);
    expect(records.createSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ fetchMethod: "playwright" }),
    );
  });

  it("retries only retryable HTTP failures within the attempt cap", async () => {
    const { httpFetch, records, service } = createHarness();
    httpFetch.mockRejectedValueOnce(
      new ResearchFetchError("FETCH_FAILED", "Temporary failure.", true),
    );
    await expect(
      service.createJob(
        { companyId: id, maxSources: 1 },
        context,
        requestMetadata,
      ),
    ).resolves.toMatchObject({ status: "completed" });
    expect(httpFetch).toHaveBeenCalledTimes(2);
    expect(records.createAttempt).toHaveBeenCalledTimes(2);
  });
});
