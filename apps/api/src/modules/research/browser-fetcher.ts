import { performance } from "node:perf_hooks";

import { chromium, type Route } from "playwright-core";

import { ResearchFetchError } from "./research.errors.js";
import type { FetchedDocument } from "./research.types.js";
import type { ResearchUrlPolicy } from "./url-policy.js";

export interface BrowserResearchFetcherOptions {
  readonly executablePath: string | undefined;
  readonly maxBytes: number;
  readonly timeoutMs: number;
  readonly userAgent: string;
}

export interface BrowserResearchFetcher {
  readonly available: boolean;
  fetch(url: string, rootUrl?: string): Promise<FetchedDocument>;
}

export class PlaywrightResearchFetcher implements BrowserResearchFetcher {
  public constructor(
    private readonly policy: ResearchUrlPolicy,
    private readonly options: BrowserResearchFetcherOptions,
  ) {}

  public get available(): boolean {
    return this.options.executablePath !== undefined;
  }

  public async fetch(
    url: string,
    rootUrl: string = url,
  ): Promise<FetchedDocument> {
    if (this.options.executablePath === undefined) {
      throw new ResearchFetchError(
        "BROWSER_UNAVAILABLE",
        "Browser fallback is not configured.",
        false,
      );
    }
    const target = await this.policy.validate(url, rootUrl);
    const pinnedAddress = target.addresses[0];
    if (pinnedAddress === undefined) {
      throw new ResearchFetchError(
        "BROWSER_TARGET_UNRESOLVED",
        "Browser fallback could not resolve a public target.",
        true,
      );
    }
    const startedAt = performance.now();
    const browser = await chromium.launch({
      args: [
        `--host-resolver-rules=MAP ${target.url.hostname} ${pinnedAddress.address}`,
      ],
      executablePath: this.options.executablePath,
      headless: true,
    });
    try {
      const context = await browser.newContext({
        acceptDownloads: false,
        bypassCSP: false,
        ignoreHTTPSErrors: false,
        javaScriptEnabled: true,
        serviceWorkers: "block",
        userAgent: this.options.userAgent,
      });
      const page = await context.newPage();
      const enforceRoutePolicy = async (route: Route): Promise<void> => {
        const resourceType = route.request().resourceType();
        if (["font", "image", "media"].includes(resourceType)) {
          await route.abort("blockedbyclient");
          return;
        }
        try {
          const routeUrl = new URL(route.request().url());
          if (routeUrl.hostname !== target.url.hostname) {
            await route.abort("blockedbyclient");
            return;
          }
          await this.policy.validate(routeUrl.toString(), rootUrl);
          await route.continue();
        } catch {
          await route.abort("blockedbyclient");
        }
      };
      await page.route("**/*", enforceRoutePolicy);
      const response = await page.goto(url, {
        timeout: this.options.timeoutMs,
        waitUntil: "domcontentloaded",
      });
      if (
        response === null ||
        response.status() < 200 ||
        response.status() >= 300
      ) {
        throw new ResearchFetchError(
          "BROWSER_HTTP_STATUS_REJECTED",
          "Browser fallback did not receive a successful document response.",
          response?.status() !== undefined && response.status() >= 500,
          response?.status() ?? null,
        );
      }
      const html = await page.content();
      const body = Buffer.from(html);
      if (body.byteLength === 0 || body.byteLength > this.options.maxBytes) {
        throw new ResearchFetchError(
          body.byteLength === 0 ? "EMPTY_PAGE" : "CONTENT_TOO_LARGE",
          "Browser output failed the configured content-size gate.",
          false,
        );
      }
      const headers = await response.allHeaders();
      return {
        body,
        canonicalUrl: this.policy.normalize(response.url()),
        characterEncoding: "utf-8",
        contentType: "text/html",
        durationMs: Math.round(performance.now() - startedAt),
        fetchedAt: new Date(),
        headers,
        originalUrl: this.policy.normalize(url),
        redirects: [],
        status: response.status(),
      };
    } catch (error: unknown) {
      if (error instanceof ResearchFetchError) throw error;
      throw new ResearchFetchError(
        "BROWSER_FETCH_FAILED",
        "Browser fallback could not render the research source.",
        true,
      );
    } finally {
      await browser.close();
    }
  }
}
