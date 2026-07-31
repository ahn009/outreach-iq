import { describe, expect, it } from "vitest";

import {
  createAuditLogSchema,
  createOrganizationSchema,
  createSessionSchema,
  createSettingSchema,
  createUserSchema,
  aiArtifactReviewSchema,
  emailDraftSchema,
  emailDraftVersionSchema,
  researchEvidenceSchema,
  researchJobSchema,
  researchSnapshotSchema,
  researchSourceSchema,
  sourceMetadataSchema,
} from "../../src/domain/index.js";

describe("database domain schemas", () => {
  it("normalizes user email and applies safe defaults", () => {
    expect(
      createUserSchema.parse({
        email: "  OWNER@EXAMPLE.COM ",
        name: "Owner",
      }),
    ).toEqual({
      email: "owner@example.com",
      emailVerified: false,
      image: null,
      name: "Owner",
    });
  });

  it("applies organization plan and metadata defaults", () => {
    expect(
      createOrganizationSchema.parse({
        name: "Outreach IQ",
        slug: "outreach-iq",
      }),
    ).toMatchObject({
      logo: null,
      metadata: {},
      plan: "starter",
    });
  });

  it("rejects invalid setting keys", () => {
    expect(() =>
      createSettingSchema.parse({
        key: "Invalid Setting",
        organizationId: "d5b235dc-baf9-4c7f-917d-ebca20fb5776",
        value: true,
      }),
    ).toThrow();
  });

  it("requires audit metadata to be an object", () => {
    expect(() =>
      createAuditLogSchema.parse({
        action: "organization.created",
        entityType: "organization",
        metadata: ["not", "an", "object"],
        organizationId: "d5b235dc-baf9-4c7f-917d-ebca20fb5776",
      }),
    ).toThrow();
  });

  it("rejects short session tokens", () => {
    expect(() =>
      createSessionSchema.parse({
        expiresAt: new Date(Date.now() + 60_000),
        token: "too-short",
        userId: "d5b235dc-baf9-4c7f-917d-ebca20fb5776",
      }),
    ).toThrow();
  });

  it("rejects a workspace session without organization context", () => {
    expect(() =>
      createSessionSchema.parse({
        activeWorkspaceId: "d5b235dc-baf9-4c7f-917d-ebca20fb5776",
        expiresAt: new Date(Date.now() + 60_000),
        token: "a".repeat(64),
        userId: "f419dd79-156a-4b9d-b230-ef86e012db85",
      }),
    ).toThrow();
  });

  it("validates immutable, tenant-owned research lineage", () => {
    const id = "d5b235dc-baf9-4c7f-917d-ebca20fb5776";
    const otherId = "f419dd79-156a-4b9d-b230-ef86e012db85";
    const now = new Date();
    expect(
      researchJobSchema.parse({
        companyId: id,
        correlationId: id,
        createdAt: now,
        deletedAt: null,
        errorsCount: 0,
        factsCreated: 0,
        finishedAt: null,
        id,
        maxSources: 8,
        organizationId: id,
        requestedByUserId: null,
        rootUrl: "https://example.com",
        snapshotsCreated: 0,
        sourcesDiscovered: 0,
        sourcesProcessed: 0,
        startedAt: null,
        status: "pending",
        updatedAt: now,
        version: 1,
        workspaceId: id,
      }),
    ).toMatchObject({ status: "pending" });
    expect(
      researchSourceSchema.parse({
        canonicalUrl: "https://example.com/",
        companyId: id,
        createdAt: now,
        deletedAt: null,
        discoveryMethod: "seed",
        firstDiscoveredAt: now,
        id,
        lastFetchedAt: null,
        normalizedCanonicalUrl: "https://example.com/",
        normalizedHost: "example.com",
        organizationId: id,
        originalUrl: "https://example.com/",
        sourceType: "website",
        updatedAt: now,
        version: 1,
        workspaceId: id,
      }),
    ).toMatchObject({ sourceType: "website" });
    expect(
      researchSnapshotSchema.parse({
        attemptId: otherId,
        canonicalUrl: "https://example.com/",
        characterEncoding: "utf-8",
        contentHash: "a".repeat(64),
        contentType: "text/html",
        createdAt: now,
        duplicateOfSnapshotId: null,
        extractedMarkdown: "# Example",
        extractionVersion: "html-v1",
        fetchDurationMs: 10,
        fetchedAt: now,
        fetchMethod: "http",
        httpStatus: 200,
        id,
        language: "en",
        organizationId: id,
        originalUrl: "https://example.com/",
        qualityScore: 0.9,
        rawByteLength: 10,
        rawContentEncoding: "gzip",
        rawStorageKey: "safe-key",
        redirectChain: [],
        researchJobId: otherId,
        responseHeaders: {},
        sourceId: otherId,
        storedByteLength: 8,
        version: 1,
        workspaceId: id,
      }),
    ).toMatchObject({ version: 1 });
    expect(
      sourceMetadataSchema.parse({
        author: null,
        canonicalUrl: null,
        createdAt: now,
        description: null,
        headings: [],
        id,
        images: [],
        internalLinks: [],
        jsonLd: [],
        microdata: [],
        modifiedAt: null,
        navigation: [],
        openGraph: {},
        organizationId: id,
        publishedAt: null,
        robots: [],
        snapshotId: otherId,
        socialLinks: [],
        title: "Example",
        version: 1,
        workspaceId: id,
      }),
    ).toMatchObject({ title: "Example" });
    expect(
      researchEvidenceSchema.parse({
        confidence: 0.9,
        createdAt: now,
        evidenceType: "metadata",
        excerpt: "Example",
        extractionMethod: "html_metadata",
        factId: otherId,
        fingerprint: "b".repeat(64),
        id,
        locator: { selector: "title" },
        observedAt: now,
        organizationId: id,
        snapshotId: otherId,
        sourceId: otherId,
        sourceUrl: "https://example.com/",
        version: 1,
        workspaceId: id,
      }),
    ).toMatchObject({ confidence: 0.9 });
  });

  it("validates draft lifecycle projections and immutable accounting", () => {
    const id = "d5b235dc-baf9-4c7f-917d-ebca20fb5776";
    const otherId = "f419dd79-156a-4b9d-b230-ef86e012db85";
    const now = new Date();
    expect(
      emailDraftSchema.parse({
        companyId: otherId,
        contactId: otherId,
        createdAt: now,
        createdByUserId: null,
        currentVersionNumber: 1,
        id,
        organizationId: id,
        status: "in_review",
        strategyArtifactId: otherId,
        updatedAt: now,
        version: 2,
        workspaceId: id,
      }),
    ).toMatchObject({ currentVersionNumber: 1, status: "in_review" });
    expect(() =>
      emailDraftVersionSchema.parse({
        cachedInputTokens: 0,
        completionTokens: 10,
        createdAt: now,
        draftId: otherId,
        estimatedCost: -1,
        id,
        organizationId: id,
        promptTokens: 10,
        reasoningTokens: 0,
        selectedCtaRank: 1,
        selectedOpeningRank: 1,
        selectedSubjectRank: 1,
        totalLatencyMs: 10,
        totalTokens: 20,
        versionNumber: 1,
        workspaceId: id,
      }),
    ).toThrow();
    expect(
      aiArtifactReviewSchema.parse({
        artifactId: otherId,
        createdAt: now,
        decision: "approved",
        id,
        notes: null,
        organizationId: id,
        reviewerUserId: null,
        workspaceId: id,
      }),
    ).toMatchObject({ decision: "approved" });
  });
});
