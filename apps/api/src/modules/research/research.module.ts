import {
  createFoundationRepositories,
  createLeadRepositories,
  createResearchRepositories,
  PrismaResearchUnitOfWork,
  type PrismaClient,
} from "@outreach-iq/database";
import type { RequestHandler, Router } from "express";

import {
  environment as defaultEnvironment,
  type ServerEnvironment,
} from "../../config/environment.js";
import { PlaywrightResearchFetcher } from "./browser-fetcher.js";
import { HtmlContentExtractor } from "./content-extractor.js";
import { HttpResearchFetcher } from "./http-fetcher.js";
import { LocalGzipSnapshotStorage } from "./raw-snapshot-storage.js";
import { ResearchAuditService } from "./research-audit.service.js";
import { ResearchController } from "./research.controller.js";
import {
  WebsiteResearchProvider,
  XmlResearchProvider,
} from "./research-provider.js";
import { createResearchRateLimit } from "./research-rate-limit.middleware.js";
import { createResearchRouter } from "./research.routes.js";
import { ResearchService } from "./research.service.js";
import { RobotsPolicyService } from "./robots-policy.js";
import { NodeHostResolver, ResearchUrlPolicy } from "./url-policy.js";

export interface ResearchModuleAuthentication {
  readonly authenticate: RequestHandler;
  readonly trustedRequest: RequestHandler;
}

export const createResearchModule = (
  client: PrismaClient,
  authentication: ResearchModuleAuthentication,
  environment: ServerEnvironment = defaultEnvironment,
): Router => {
  const repositories = createResearchRepositories(client);
  const policy = new ResearchUrlPolicy(new NodeHostResolver());
  const httpFetcher = new HttpResearchFetcher(policy, {
    maxBytes: environment.RESEARCH_MAX_RESPONSE_BYTES,
    maxRedirects: environment.RESEARCH_MAX_REDIRECTS,
    timeoutMs: environment.RESEARCH_HTTP_TIMEOUT_MS,
    userAgent: environment.RESEARCH_USER_AGENT,
  });
  const browserFetcher = new PlaywrightResearchFetcher(policy, {
    executablePath: environment.PLAYWRIGHT_EXECUTABLE_PATH,
    maxBytes: environment.RESEARCH_MAX_RESPONSE_BYTES,
    timeoutMs: environment.RESEARCH_BROWSER_TIMEOUT_MS,
    userAgent: environment.RESEARCH_USER_AGENT,
  });
  const foundation = createFoundationRepositories(client);
  const leads = createLeadRepositories(client);
  const controller = new ResearchController(
    new ResearchService(
      repositories,
      leads.companies,
      new PrismaResearchUnitOfWork(client),
      httpFetcher,
      browserFetcher,
      new RobotsPolicyService(httpFetcher, environment.RESEARCH_USER_AGENT),
      new HtmlContentExtractor(),
      [new WebsiteResearchProvider(), new XmlResearchProvider()],
      new LocalGzipSnapshotStorage(environment.RESEARCH_STORAGE_DIRECTORY),
      policy,
      new ResearchAuditService(foundation.auditLogs),
    ),
  );
  return createResearchRouter({
    ...authentication,
    controller,
    createJobRateLimit: createResearchRateLimit(
      environment.RESEARCH_RATE_LIMIT_MAX,
      environment.RESEARCH_RATE_LIMIT_WINDOW_SECONDS * 1_000,
    ),
  });
};
