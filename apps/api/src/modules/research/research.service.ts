import { createHash } from "node:crypto";

import type {
  CompanyRepository,
  Prisma,
  ResearchEvidence,
  ResearchJob,
  ResearchRepositories,
  ResearchSnapshot,
  ResearchTenantScope,
  ResearchUnitOfWork,
} from "@outreach-iq/database";

import { ApplicationError } from "../../shared/errors/application-error.js";
import type { AuthenticatedRequestContext } from "../authentication/authentication.types.js";
import type { RequestMetadata } from "../authentication/authentication.types.js";
import type { BrowserResearchFetcher } from "./browser-fetcher.js";
import { fingerprint } from "./content-extractor.js";
import type { HtmlContentExtractor } from "./content-extractor.js";
import { ResearchFetchError } from "./research.errors.js";
import type { ResearchAuditService } from "./research-audit.service.js";
import type { ResearchFetcher } from "./http-fetcher.js";
import type { RawSnapshotStorage } from "./raw-snapshot-storage.js";
import type { RobotsPolicyService } from "./robots-policy.js";
import type {
  DiscoveredSource,
  ExtractionResult,
  FetchedDocument,
  ResearchProvider,
} from "./research.types.js";
import type { ResearchUrlPolicy } from "./url-policy.js";

export interface CreateResearchJobCommand {
  readonly companyId: string;
  readonly maxSources: number;
}

export interface ResearchJobQuery {
  readonly companyId?: string | undefined;
  readonly page: number;
  readonly pageSize: number;
  readonly status?:
    | "pending"
    | "running"
    | "completed"
    | "completed_with_errors"
    | "failed"
    | undefined;
}

export interface PublicResearchSnapshot {
  readonly canonicalUrl: string;
  readonly characterEncoding: string | null;
  readonly contentHash: string;
  readonly contentType: string;
  readonly createdAt: Date;
  readonly duplicateOfSnapshotId: string | null;
  readonly extractedMarkdown: string;
  readonly extractionVersion: string;
  readonly fetchDurationMs: number;
  readonly fetchedAt: Date;
  readonly fetchMethod: "http" | "playwright";
  readonly httpStatus: number;
  readonly id: string;
  readonly language: string | null;
  readonly originalUrl: string;
  readonly qualityScore: number;
  readonly rawByteLength: number;
  readonly redirectChain: readonly unknown[];
  readonly researchJobId: string;
  readonly sourceId: string;
}

const toScope = (
  context: AuthenticatedRequestContext,
): ResearchTenantScope => ({
  organizationId: context.organization.id,
  workspaceId: context.workspace.id,
});

const toRootUrl = (website: string | null, domain: string | null): string => {
  if (website !== null) return website;
  if (domain !== null) return `https://${domain}`;
  throw new ApplicationError(
    "COMPANY_WEBSITE_REQUIRED",
    "The company needs a website or domain before research can start.",
    422,
  );
};

const toJsonArray = (value: readonly unknown[]): Prisma.JsonArray =>
  JSON.parse(JSON.stringify(value)) as Prisma.JsonArray;
const toJsonObject = (
  value: Readonly<Record<string, unknown>>,
): Prisma.JsonObject => JSON.parse(JSON.stringify(value)) as Prisma.JsonObject;

export class ResearchService {
  public constructor(
    private readonly repositories: ResearchRepositories,
    private readonly companies: CompanyRepository,
    private readonly unitOfWork: ResearchUnitOfWork,
    private readonly httpFetcher: ResearchFetcher,
    private readonly browserFetcher: BrowserResearchFetcher,
    private readonly robots: RobotsPolicyService,
    private readonly extractor: HtmlContentExtractor,
    private readonly providers: readonly ResearchProvider[],
    private readonly storage: RawSnapshotStorage,
    private readonly urlPolicy: ResearchUrlPolicy,
    private readonly audit: ResearchAuditService,
  ) {}

  public async createJob(
    command: CreateResearchJobCommand,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ) {
    const scope = toScope(context);
    const company = await this.companies.findById(scope, command.companyId);
    if (company === null) {
      throw new ApplicationError(
        "COMPANY_NOT_FOUND",
        "Company not found.",
        404,
      );
    }
    const rootUrl = this.urlPolicy.normalize(
      toRootUrl(company.website, company.domain),
    );
    await this.urlPolicy.validate(rootUrl);
    const created = await this.repositories.jobs.create({
      ...scope,
      companyId: company.id,
      correlationId: request.correlationId,
      maxSources: command.maxSources,
      requestedByUserId: context.user.id,
      rootUrl,
    });
    try {
      await this.audit.record(
        {
          action: "research.job.created",
          entityId: created.id,
          entityType: "research_job",
          metadata: { companyId: company.id, maxSources: command.maxSources },
        },
        context,
        request,
      );
      return this.toPublicJob(await this.run(created, context, request));
    } catch {
      await this.failUnexpectedJob(created.id, scope);
      throw new ApplicationError(
        "RESEARCH_JOB_FAILED",
        "The research job could not be completed.",
        500,
      );
    }
  }

  public async listJobs(
    query: ResearchJobQuery,
    context: AuthenticatedRequestContext,
  ) {
    const page = await this.repositories.jobs.list(toScope(context), query);
    return {
      ...page,
      items: page.items.map((job) => this.toPublicJob(job)),
    };
  }

  public async getJob(id: string, context: AuthenticatedRequestContext) {
    const scope = toScope(context);
    const job = await this.repositories.jobs.findById(scope, id);
    if (job === null) return null;
    const [attempts, errors, evidence, snapshots] = await Promise.all([
      this.repositories.records.listAttemptsByJob(scope, id),
      this.repositories.records.listErrorsByJob(scope, id),
      this.repositories.records.listEvidenceByJob(scope, id),
      this.repositories.records.listSnapshotsByJob(scope, id),
    ]);
    return {
      attempts: attempts.map((attempt) => ({
        createdAt: attempt.createdAt,
        durationMs: attempt.durationMs,
        fetchMethod: attempt.fetchMethod,
        finishedAt: attempt.finishedAt,
        httpStatus: attempt.httpStatus,
        id: attempt.id,
        requestedUrl: attempt.requestedUrl,
        retryable: attempt.retryable,
        sourceId: attempt.sourceId,
        startedAt: attempt.startedAt,
        status: attempt.status,
      })),
      errors: errors.map((error) => ({
        code: error.code,
        createdAt: error.createdAt,
        id: error.id,
        message: error.message,
        occurredAt: error.occurredAt,
        requestedUrl: error.requestedUrl,
        retryable: error.retryable,
        sourceId: error.sourceId,
        stage: error.stage,
      })),
      evidence: evidence.map((item) => this.toPublicEvidence(item)),
      job: this.toPublicJob(job),
      snapshots: snapshots.map((snapshot) => this.toPublicSnapshot(snapshot)),
    };
  }

  public async getSource(id: string, context: AuthenticatedRequestContext) {
    const source = await this.repositories.sources.findById(
      toScope(context),
      id,
    );
    return source === null
      ? null
      : {
          canonicalUrl: source.canonicalUrl,
          companyId: source.companyId,
          createdAt: source.createdAt,
          discoveryMethod: source.discoveryMethod,
          firstDiscoveredAt: source.firstDiscoveredAt,
          id: source.id,
          lastFetchedAt: source.lastFetchedAt,
          normalizedHost: source.normalizedHost,
          originalUrl: source.originalUrl,
          sourceType: source.sourceType,
          updatedAt: source.updatedAt,
        };
  }

  public async getProfile(
    companyId: string,
    context: AuthenticatedRequestContext,
  ) {
    const scope = toScope(context);
    const company = await this.companies.findById(scope, companyId);
    if (company === null) return null;
    const profile = await this.repositories.profiles.findByCompany(
      scope,
      companyId,
    );
    if (profile === null) return null;
    const facts = await this.repositories.profiles.listFacts(scope, profile.id);
    return {
      facts: facts.map((fact) => ({
        confidence: fact.confidence,
        createdAt: fact.createdAt,
        displayValue: fact.displayValue,
        extractionMethod: fact.extractionMethod,
        factType: fact.factType,
        fingerprint: fact.fingerprint,
        id: fact.id,
        observedAt: fact.observedAt,
        snapshotId: fact.snapshotId,
        sourceId: fact.sourceId,
        value: fact.value,
      })),
      profile: {
        companyId: profile.companyId,
        factCount: profile.factCount,
        id: profile.id,
        lastResearchedAt: profile.lastResearchedAt,
        lastResearchJobId: profile.lastResearchJobId,
        sourceCount: profile.sourceCount,
        status: profile.status,
        updatedAt: profile.updatedAt,
      },
    };
  }

  public async getSnapshot(
    id: string,
    context: AuthenticatedRequestContext,
  ): Promise<PublicResearchSnapshot | null> {
    const snapshot = await this.repositories.records.findSnapshotById(
      toScope(context),
      id,
    );
    return snapshot === null ? null : this.toPublicSnapshot(snapshot);
  }

  public async getEvidence(id: string, context: AuthenticatedRequestContext) {
    const evidence = await this.repositories.records.findEvidenceById(
      toScope(context),
      id,
    );
    return evidence === null ? null : this.toPublicEvidence(evidence);
  }

  private async run(
    created: ResearchJob,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<ResearchJob> {
    const scope = toScope(context);
    let running = await this.repositories.jobs.update(
      scope,
      created.id,
      created.version,
      { startedAt: new Date(), status: "running" },
    );
    const pending: DiscoveredSource[] = [
      {
        discoveryMethod: "html_link",
        sourceType: "website",
        url: running.rootUrl,
      },
    ];
    const seen = new Set<string>();
    let sourcesProcessed = 0;
    let snapshotsCreated = 0;
    let factsCreated = 0;
    let errorsCount = 0;

    while (pending.length > 0 && sourcesProcessed < running.maxSources) {
      const candidate = pending.shift();
      if (candidate === undefined) break;
      let normalizedUrl: string;
      try {
        normalizedUrl = this.urlPolicy.normalize(candidate.url);
        if (seen.has(normalizedUrl)) continue;
        await this.urlPolicy.validate(normalizedUrl, running.rootUrl);
        seen.add(normalizedUrl);
      } catch {
        continue;
      }
      const source = await this.repositories.sources.createOrGet({
        ...scope,
        canonicalUrl: normalizedUrl,
        companyId: running.companyId,
        discoveryMethod: candidate.discoveryMethod,
        normalizedCanonicalUrl: normalizedUrl,
        normalizedHost: new URL(normalizedUrl).hostname,
        originalUrl: candidate.url,
        sourceType: candidate.sourceType,
      });
      sourcesProcessed += 1;
      try {
        if (source.sourceType !== "robots") {
          await this.robots.assertAllowed(normalizedUrl);
        }
        const processed = await this.processSource(
          running,
          source.id,
          normalizedUrl,
          scope,
        );
        snapshotsCreated += 1;
        factsCreated += processed.factsCreated;
        for (const discovered of processed.discovered) {
          if (seen.size + pending.length >= running.maxSources * 4) break;
          pending.push(discovered);
        }
        await this.repositories.sources.markFetched(
          scope,
          source.id,
          processed.document.fetchedAt,
        );
        await this.audit.record(
          {
            action: "research.snapshot.created",
            entityId: processed.snapshotId,
            entityType: "research_snapshot",
            metadata: {
              factsCreated: processed.factsCreated,
              sourceId: source.id,
            },
          },
          context,
          request,
        );
      } catch (error: unknown) {
        errorsCount += 1;
        await this.recordFailure(
          running,
          source.id,
          normalizedUrl,
          error,
          scope,
        );
        await this.audit.record(
          {
            action: "research.source.failed",
            entityId: source.id,
            entityType: "research_source",
            metadata: {
              code:
                error instanceof ResearchFetchError
                  ? error.code
                  : "RESEARCH_SOURCE_FAILED",
            },
            outcome: "failure",
          },
          context,
          request,
        );
      }
    }
    const finishedAt = new Date();
    const status =
      snapshotsCreated === 0
        ? "failed"
        : errorsCount > 0
          ? "completed_with_errors"
          : "completed";
    running = await this.repositories.jobs.update(
      scope,
      running.id,
      running.version,
      {
        errorsCount,
        factsCreated,
        finishedAt,
        snapshotsCreated,
        sourcesDiscovered: seen.size + pending.length,
        sourcesProcessed,
        status,
      },
    );
    await this.audit.record(
      {
        action: "research.job.finished",
        entityId: running.id,
        entityType: "research_job",
        metadata: { errorsCount, factsCreated, snapshotsCreated, status },
        outcome: status === "failed" ? "failure" : "success",
      },
      context,
      request,
    );
    return running;
  }

  private async processSource(
    job: ResearchJob,
    sourceId: string,
    url: string,
    scope: ResearchTenantScope,
  ): Promise<{
    readonly discovered: readonly DiscoveredSource[];
    readonly document: FetchedDocument;
    readonly factsCreated: number;
    readonly snapshotId: string;
  }> {
    let fetched = await this.fetchWithRetries(
      job.id,
      sourceId,
      url,
      scope,
      "http",
      2,
    );
    let document = fetched.document;
    let extraction = this.extractor.extract(document);
    if (
      document.contentType.includes("html") &&
      extraction.quality.requiresBrowser &&
      this.browserFetcher.available
    ) {
      const browserFetched = await this.fetchWithAttempt(
        job.id,
        sourceId,
        url,
        scope,
        "playwright",
        1,
      );
      const browserDocument = browserFetched.document;
      const browserExtraction = this.extractor.extract(browserDocument);
      if (browserExtraction.quality.score > extraction.quality.score) {
        fetched = browserFetched;
        document = browserDocument;
        extraction = browserExtraction;
      }
    }
    const discovered = await this.discover(document, extraction);
    const persisted = await this.persist(
      job,
      sourceId,
      fetched.attemptId,
      fetched.fetchMethod,
      document,
      extraction,
      scope,
    );
    return {
      discovered,
      document,
      factsCreated: persisted.factsCreated,
      snapshotId: persisted.snapshotId,
    };
  }

  private async fetchWithAttempt(
    researchJobId: string,
    sourceId: string,
    url: string,
    scope: ResearchTenantScope,
    method: "http" | "playwright",
    attemptNumber: number,
  ): Promise<{
    readonly attemptId: string;
    readonly document: FetchedDocument;
    readonly fetchMethod: "http" | "playwright";
  }> {
    const attempt = await this.repositories.records.createAttempt({
      ...scope,
      attemptNumber,
      fetchMethod: method,
      requestedUrl: url,
      researchJobId,
      sourceId,
    });
    const startedAt = Date.now();
    try {
      const document =
        method === "http"
          ? await this.httpFetcher.fetch(url, url)
          : await this.browserFetcher.fetch(url, url);
      await this.repositories.records.finishAttempt(scope, attempt.id, {
        durationMs: Date.now() - startedAt,
        finishedAt: new Date(),
        httpStatus: document.status,
        retryable: false,
        status: "succeeded",
      });
      return { attemptId: attempt.id, document, fetchMethod: method };
    } catch (error: unknown) {
      await this.repositories.records.finishAttempt(scope, attempt.id, {
        durationMs: Date.now() - startedAt,
        finishedAt: new Date(),
        httpStatus: error instanceof ResearchFetchError ? error.status : null,
        retryable:
          error instanceof ResearchFetchError ? error.retryable : false,
        status: "failed",
      });
      throw error;
    }
  }

  private async fetchWithRetries(
    researchJobId: string,
    sourceId: string,
    url: string,
    scope: ResearchTenantScope,
    method: "http" | "playwright",
    maximumAttempts: number,
  ): Promise<{
    readonly attemptId: string;
    readonly document: FetchedDocument;
    readonly fetchMethod: "http" | "playwright";
  }> {
    let lastError: unknown;
    for (
      let attemptNumber = 1;
      attemptNumber <= maximumAttempts;
      attemptNumber += 1
    ) {
      try {
        return await this.fetchWithAttempt(
          researchJobId,
          sourceId,
          url,
          scope,
          method,
          attemptNumber,
        );
      } catch (error: unknown) {
        lastError = error;
        if (
          !(error instanceof ResearchFetchError) ||
          !error.retryable ||
          attemptNumber === maximumAttempts
        ) {
          throw error;
        }
      }
    }
    throw lastError;
  }

  private async discover(
    document: FetchedDocument,
    extraction: ExtractionResult,
  ): Promise<readonly DiscoveredSource[]> {
    const discovered = await Promise.all(
      this.providers.map((provider) => provider.discover(document, extraction)),
    );
    return discovered.flat();
  }

  private async persist(
    job: ResearchJob,
    sourceId: string,
    attemptId: string,
    fetchMethod: "http" | "playwright",
    document: FetchedDocument,
    extraction: ExtractionResult,
    scope: ResearchTenantScope,
  ): Promise<{ readonly factsCreated: number; readonly snapshotId: string }> {
    const contentHash = createHash("sha256")
      .update(document.body)
      .digest("hex");
    const duplicate = await this.repositories.records.findLatestSnapshotByHash(
      scope,
      contentHash,
    );
    const stored = await this.storage.store(
      scope.organizationId,
      scope.workspaceId,
      contentHash,
      document.body,
    );
    return this.unitOfWork.execute(scope, async (repositories) => {
      const snapshot = await repositories.records.createSnapshot({
        ...scope,
        attemptId,
        canonicalUrl: document.canonicalUrl,
        characterEncoding: document.characterEncoding,
        contentHash,
        contentType: document.contentType,
        duplicateOfSnapshotId: duplicate?.id ?? null,
        extractedMarkdown: extraction.markdown,
        extractionVersion: this.extractor.extractionVersion(),
        fetchDurationMs: document.durationMs,
        fetchedAt: document.fetchedAt,
        fetchMethod,
        httpStatus: document.status,
        language: extraction.language,
        originalUrl: document.originalUrl,
        qualityScore: extraction.quality.score,
        rawByteLength: document.body.byteLength,
        rawStorageKey: stored.key,
        redirectChain: toJsonArray(document.redirects),
        researchJobId: job.id,
        responseHeaders: toJsonObject(document.headers),
        sourceId,
        storedByteLength: stored.storedByteLength,
      });
      await repositories.records.createMetadata({
        ...scope,
        author: extraction.metadata.author,
        canonicalUrl: extraction.metadata.canonicalUrl,
        description: extraction.metadata.description,
        headings: toJsonArray(extraction.metadata.headings),
        images: toJsonArray(extraction.metadata.images),
        internalLinks: toJsonArray(extraction.metadata.internalLinks),
        jsonLd: toJsonArray(extraction.metadata.jsonLd),
        microdata: toJsonArray(extraction.metadata.microdata),
        modifiedAt: extraction.metadata.modifiedAt,
        navigation: toJsonArray(extraction.metadata.navigation),
        openGraph: toJsonObject(extraction.metadata.openGraph),
        publishedAt: extraction.metadata.publishedAt,
        robots: extraction.metadata.robots,
        snapshotId: snapshot.id,
        socialLinks: toJsonArray(extraction.metadata.socialLinks),
        title: extraction.metadata.title,
      });
      const profile = await repositories.profiles.getOrCreate(
        scope,
        job.companyId,
      );
      const activeSources = await repositories.sources.listByCompany(
        scope,
        job.companyId,
      );
      let factsCreated = 0;
      for (const fact of extraction.facts) {
        const factFingerprint = fingerprint(
          fact.factType,
          fact.displayValue.toLowerCase(),
          snapshot.id,
        );
        const createdFact = await repositories.records.createFact({
          ...scope,
          companyId: job.companyId,
          confidence: fact.confidence,
          displayValue: fact.displayValue,
          extractionMethod: fact.extractionMethod,
          factType: fact.factType,
          fingerprint: factFingerprint,
          observedAt: document.fetchedAt,
          profileId: profile.id,
          researchJobId: job.id,
          snapshotId: snapshot.id,
          sourceId,
          value: fact.value as Prisma.JsonValue,
        });
        await repositories.records.createEvidence({
          ...scope,
          confidence: fact.confidence,
          evidenceType: fact.evidenceType,
          excerpt: fact.excerpt,
          extractionMethod: fact.extractionMethod,
          factId: createdFact.id,
          fingerprint: fingerprint(factFingerprint, fact.excerpt),
          locator: toJsonObject(fact.locator),
          observedAt: document.fetchedAt,
          snapshotId: snapshot.id,
          sourceId,
          sourceUrl: document.canonicalUrl,
        });
        factsCreated += 1;
      }
      await repositories.profiles.update(scope, profile.id, {
        factCount: profile.factCount + factsCreated,
        lastResearchedAt: document.fetchedAt,
        lastResearchJobId: job.id,
        sourceCount: activeSources.length,
        status: factsCreated > 0 ? "complete" : "partial",
      });
      return { factsCreated, snapshotId: snapshot.id };
    });
  }

  private async recordFailure(
    job: ResearchJob,
    sourceId: string,
    requestedUrl: string,
    error: unknown,
    scope: ResearchTenantScope,
  ): Promise<void> {
    const fetchError =
      error instanceof ResearchFetchError
        ? error
        : new ResearchFetchError(
            "RESEARCH_SOURCE_FAILED",
            "The research source failed unexpectedly.",
            false,
          );
    await this.repositories.records.createError({
      ...scope,
      attemptId: null,
      code: fetchError.code,
      details: {},
      message: fetchError.message,
      occurredAt: new Date(),
      requestedUrl,
      researchJobId: job.id,
      retryable: fetchError.retryable,
      sourceId,
      stage: fetchError.code.startsWith("ROBOTS_") ? "robots" : "fetch",
    });
  }

  private async failUnexpectedJob(
    researchJobId: string,
    scope: ResearchTenantScope,
  ): Promise<void> {
    const current = await this.repositories.jobs.findById(scope, researchJobId);
    if (current === null || !["pending", "running"].includes(current.status)) {
      return;
    }
    const occurredAt = new Date();
    await this.repositories.records.createError({
      ...scope,
      attemptId: null,
      code: "RESEARCH_JOB_FAILED",
      details: {},
      message: "The research job failed unexpectedly.",
      occurredAt,
      requestedUrl: current.rootUrl,
      researchJobId,
      retryable: false,
      sourceId: null,
      stage: "persistence",
    });
    await this.repositories.jobs.update(scope, researchJobId, current.version, {
      errorsCount: current.errorsCount + 1,
      finishedAt: occurredAt,
      startedAt: current.startedAt ?? occurredAt,
      status: "failed",
    });
  }

  private toPublicEvidence(evidence: ResearchEvidence) {
    return {
      confidence: evidence.confidence,
      createdAt: evidence.createdAt,
      evidenceType: evidence.evidenceType,
      excerpt: evidence.excerpt,
      extractionMethod: evidence.extractionMethod,
      factId: evidence.factId,
      fingerprint: evidence.fingerprint,
      id: evidence.id,
      locator: evidence.locator,
      observedAt: evidence.observedAt,
      snapshotId: evidence.snapshotId,
      sourceId: evidence.sourceId,
      sourceUrl: evidence.sourceUrl,
    };
  }

  private toPublicJob(job: ResearchJob) {
    return {
      companyId: job.companyId,
      createdAt: job.createdAt,
      errorsCount: job.errorsCount,
      factsCreated: job.factsCreated,
      finishedAt: job.finishedAt,
      id: job.id,
      maxSources: job.maxSources,
      rootUrl: job.rootUrl,
      snapshotsCreated: job.snapshotsCreated,
      sourcesDiscovered: job.sourcesDiscovered,
      sourcesProcessed: job.sourcesProcessed,
      startedAt: job.startedAt,
      status: job.status,
      updatedAt: job.updatedAt,
      version: job.version,
    };
  }

  private toPublicSnapshot(snapshot: ResearchSnapshot): PublicResearchSnapshot {
    return {
      canonicalUrl: snapshot.canonicalUrl,
      characterEncoding: snapshot.characterEncoding,
      contentHash: snapshot.contentHash,
      contentType: snapshot.contentType,
      createdAt: snapshot.createdAt,
      duplicateOfSnapshotId: snapshot.duplicateOfSnapshotId,
      extractedMarkdown: snapshot.extractedMarkdown,
      extractionVersion: snapshot.extractionVersion,
      fetchDurationMs: snapshot.fetchDurationMs,
      fetchedAt: snapshot.fetchedAt,
      fetchMethod: snapshot.fetchMethod,
      httpStatus: snapshot.httpStatus,
      id: snapshot.id,
      language: snapshot.language,
      originalUrl: snapshot.originalUrl,
      qualityScore: snapshot.qualityScore,
      rawByteLength: snapshot.rawByteLength,
      redirectChain: snapshot.redirectChain,
      researchJobId: snapshot.researchJobId,
      sourceId: snapshot.sourceId,
    };
  }
}
