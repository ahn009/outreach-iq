import { afterEach, describe, expect, it, vi } from "vitest";

import { researchApi } from "./research-api.js";

const id = "80000000-0000-4000-8000-000000000001";
const timestamp = "2026-07-29T00:00:00.000Z";
const job = {
  companyId: id,
  createdAt: timestamp,
  errorsCount: 0,
  factsCreated: 1,
  finishedAt: timestamp,
  id,
  maxSources: 8,
  rootUrl: "https://example.com/",
  snapshotsCreated: 1,
  sourcesDiscovered: 1,
  sourcesProcessed: 1,
  startedAt: timestamp,
  status: "completed",
  updatedAt: timestamp,
  version: 3,
};
const snapshot = {
  canonicalUrl: "https://example.com/",
  characterEncoding: "utf-8",
  contentHash: "a".repeat(64),
  contentType: "text/html",
  createdAt: timestamp,
  duplicateOfSnapshotId: null,
  extractedMarkdown: "# Example",
  extractionVersion: "html-v1",
  fetchDurationMs: 10,
  fetchedAt: timestamp,
  fetchMethod: "http",
  httpStatus: 200,
  id,
  language: "en",
  originalUrl: "https://example.com/",
  qualityScore: 0.9,
  rawByteLength: 100,
  redirectChain: [],
  researchJobId: id,
  sourceId: id,
};
const evidence = {
  confidence: 0.9,
  createdAt: timestamp,
  evidenceType: "metadata",
  excerpt: "Example",
  extractionMethod: "html_metadata",
  factId: id,
  fingerprint: "b".repeat(64),
  id,
  locator: { selector: "title" },
  observedAt: timestamp,
  snapshotId: id,
  sourceId: id,
  sourceUrl: "https://example.com/",
};
const source = {
  canonicalUrl: "https://example.com/",
  companyId: id,
  createdAt: timestamp,
  discoveryMethod: "seed",
  firstDiscoveredAt: timestamp,
  id,
  lastFetchedAt: timestamp,
  normalizedHost: "example.com",
  originalUrl: "https://example.com/",
  sourceType: "website",
  updatedAt: timestamp,
};
const detail = {
  attempts: [
    {
      createdAt: timestamp,
      durationMs: 10,
      fetchMethod: "http",
      finishedAt: timestamp,
      httpStatus: 200,
      id,
      requestedUrl: "https://example.com/",
      retryable: false,
      sourceId: id,
      startedAt: timestamp,
      status: "succeeded",
    },
  ],
  errors: [],
  evidence: [evidence],
  job,
  snapshots: [snapshot],
};

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    headers: { "content-type": "application/json" },
    status,
  });

afterEach(() => vi.unstubAllGlobals());

describe("research API client", () => {
  it("validates jobs, profiles, sources, snapshots, and evidence", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string | URL | Request) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        if (url.includes("/jobs?")) {
          return Promise.resolve(
            json({
              data: [job],
              meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
            }),
          );
        }
        if (url.match(/\/jobs\/[^/?]+$/))
          return Promise.resolve(json({ data: detail }));
        if (url.includes("/profiles/")) {
          return Promise.resolve(
            json({
              data: {
                facts: [
                  {
                    confidence: 0.9,
                    createdAt: timestamp,
                    displayValue: "Example",
                    extractionMethod: "html_metadata",
                    factType: "website_title",
                    fingerprint: "c".repeat(64),
                    id,
                    observedAt: timestamp,
                    snapshotId: id,
                    sourceId: id,
                    value: "Example",
                  },
                ],
                profile: {
                  companyId: id,
                  factCount: 1,
                  id,
                  lastResearchedAt: timestamp,
                  lastResearchJobId: id,
                  sourceCount: 1,
                  status: "complete",
                  updatedAt: timestamp,
                },
              },
            }),
          );
        }
        if (url.includes("/snapshots/"))
          return Promise.resolve(json({ data: snapshot }));
        if (url.includes("/evidence/"))
          return Promise.resolve(json({ data: evidence }));
        if (url.includes("/sources/"))
          return Promise.resolve(json({ data: source }));
        return Promise.resolve(json({ data: job }, 201));
      }),
    );
    await expect(researchApi.createJob(id, 8)).resolves.toMatchObject({ id });
    await expect(researchApi.listJobs()).resolves.toMatchObject({
      items: [expect.objectContaining({ id })],
    });
    await expect(researchApi.getJob(id)).resolves.toMatchObject({
      job: { id },
    });
    await expect(researchApi.getProfile(id)).resolves.toMatchObject({
      profile: { id },
    });
    await expect(researchApi.getSnapshot(id)).resolves.toMatchObject({ id });
    await expect(researchApi.getEvidence(id)).resolves.toMatchObject({ id });
    await expect(researchApi.getSource(id)).resolves.toMatchObject({ id });
  });

  it("returns a safe client error for invalid API failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(json({ broken: true }, 500)),
    );
    await expect(researchApi.getJob(id)).rejects.toThrow(
      "The research request failed.",
    );
  });
});
