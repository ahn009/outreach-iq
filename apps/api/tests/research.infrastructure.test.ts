import { createServer, type Server } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { gunzip, gzipSync } from "node:zlib";

import { afterEach, describe, expect, it } from "vitest";

import { PlaywrightResearchFetcher } from "../src/modules/research/browser-fetcher.js";
import { HtmlContentExtractor } from "../src/modules/research/content-extractor.js";
import { HttpResearchFetcher } from "../src/modules/research/http-fetcher.js";
import { LocalGzipSnapshotStorage } from "../src/modules/research/raw-snapshot-storage.js";
import { ResearchFetchError } from "../src/modules/research/research.errors.js";
import {
  WebsiteResearchProvider,
  XmlResearchProvider,
} from "../src/modules/research/research-provider.js";
import { RobotsPolicyService } from "../src/modules/research/robots-policy.js";
import type {
  ExtractionResult,
  FetchedDocument,
} from "../src/modules/research/research.types.js";
import {
  ResearchUrlPolicy,
  type HostResolver,
} from "../src/modules/research/url-policy.js";

const uuid = "70000000-0000-4000-8000-000000000001";
const gunzipAsync = promisify(gunzip);
const cleanupDirectories: string[] = [];
const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(
    servers
      .splice(0)
      .map(
        (server) =>
          new Promise<void>((resolve) => server.close(() => resolve())),
      ),
  );
  await Promise.all(
    cleanupDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

const resolver = (address: string): HostResolver => ({
  resolve: () => Promise.resolve([{ address, family: 4 }]),
});

const document = (
  body: string,
  contentType = "text/html",
): FetchedDocument => ({
  body: Buffer.from(body),
  canonicalUrl: "https://example.com/",
  characterEncoding: "utf-8",
  contentType,
  durationMs: 5,
  fetchedAt: new Date("2026-07-29T00:00:00.000Z"),
  headers: {},
  originalUrl: "https://example.com/",
  redirects: [],
  status: 200,
});

describe("research URL and transport security", () => {
  it("normalizes safe public URLs and blocks unsafe networks and domains", async () => {
    const publicPolicy = new ResearchUrlPolicy(resolver("93.184.216.34"));
    expect(publicPolicy.normalize("HTTPS://EXAMPLE.COM:443/a#fragment")).toBe(
      "https://example.com/a",
    );
    await expect(
      publicPolicy.validate("https://example.com"),
    ).resolves.toMatchObject({
      addresses: [{ address: "93.184.216.34", family: 4 }],
    });
    await expect(
      publicPolicy.validate("https://other.test", "https://example.com"),
    ).rejects.toMatchObject({ code: "CROSS_DOMAIN_REDIRECT" });
    await expect(
      new ResearchUrlPolicy(resolver("127.0.0.1")).validate(
        "https://example.com",
      ),
    ).rejects.toMatchObject({ code: "UNSAFE_NETWORK_TARGET" });
    await expect(
      publicPolicy.validate("https://user:secret@example.com"),
    ).rejects.toMatchObject({ code: "UNSAFE_URL" });
    await expect(
      publicPolicy.validate("https://example.com:8443"),
    ).rejects.toMatchObject({ code: "UNSAFE_URL" });
  });

  it("fetches bounded textual responses with manual redirects", async () => {
    const server = createServer((request, response) => {
      if (request.url === "/redirect") {
        response.writeHead(302, { location: "/page" });
        response.end();
        return;
      }
      response.writeHead(200, {
        "content-encoding": "gzip",
        "content-type": "text/html; charset=utf-8",
      });
      response.end(
        gzipSync("<html><title>Acme</title><body>Public facts</body></html>"),
      );
    });
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", () => resolve()),
    );
    const address = server.address();
    if (address === null || typeof address === "string")
      throw new Error("No port");
    const fakePolicy = {
      normalize: (value: string) => new URL(value).toString(),
      validate: (value: string) =>
        Promise.resolve({
          addresses: [{ address: "127.0.0.1", family: 4 as const }],
          url: new URL(value),
        }),
    } as unknown as ResearchUrlPolicy;
    const fetcher = new HttpResearchFetcher(fakePolicy, {
      maxBytes: 10_000,
      maxRedirects: 2,
      timeoutMs: 2_000,
      userAgent: "OutreachIQResearch/Test",
    });
    const result = await fetcher.fetch(
      `http://research.test:${address.port}/redirect`,
    );
    expect(result.status).toBe(200);
    expect(result.redirects).toHaveLength(1);
    expect(result.body.toString()).toContain("Public facts");
  });

  it("rejects and drains unsupported content encodings", async () => {
    const server = createServer((_request, response) => {
      response.writeHead(200, {
        "content-encoding": "zstd",
        "content-type": "text/html",
      });
      response.end("<html><body>Unsupported encoding</body></html>");
    });
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", () => resolve()),
    );
    const address = server.address();
    if (address === null || typeof address === "string")
      throw new Error("No port");
    const fakePolicy = {
      normalize: (value: string) => new URL(value).toString(),
      validate: (value: string) =>
        Promise.resolve({
          addresses: [{ address: "127.0.0.1", family: 4 as const }],
          url: new URL(value),
        }),
    } as unknown as ResearchUrlPolicy;
    const fetcher = new HttpResearchFetcher(fakePolicy, {
      maxBytes: 10_000,
      maxRedirects: 0,
      timeoutMs: 2_000,
      userAgent: "OutreachIQResearch/Test",
    });

    await expect(
      fetcher.fetch(`http://research.test:${address.port}/`),
    ).rejects.toMatchObject({
      code: "UNSUPPORTED_CONTENT_ENCODING",
      retryable: false,
    });
  });
});

describe("research extraction and storage", () => {
  it("extracts attributable metadata, contacts, links, and structured data", async () => {
    const extractor = new HtmlContentExtractor();
    const result = extractor.extract(
      document(`
        <html lang="en"><head>
          <title>Acme Dental</title>
          <meta name="description" content="A dental clinic in Dubai.">
          <meta property="og:title" content="Acme Dental">
          <link rel="canonical" href="/home">
          <script type="application/ld+json">{
            "@type":"Dentist",
            "address":{"streetAddress":"1 Main Street","addressLocality":"Dubai"},
            "openingHours":"Mo-Fr 09:00-17:00",
            "priceRange":"$$",
            "serviceType":["Dental implants","Cleaning"]
          }</script>
        </head><body>
          <nav><a href="/services">Services</a></nav>
          <h1>Acme Dental</h1>
          <p>Contact hello@example.com or +971 50 123 4567.</p>
          <a href="https://linkedin.com/company/acme">LinkedIn</a>
        </body></html>
      `),
    );
    expect(result.metadata.title).toBe("Acme Dental");
    expect(result.metadata.jsonLd).toHaveLength(1);
    expect(result.facts.map(({ factType }) => factType)).toEqual(
      expect.arrayContaining([
        "website_title",
        "company_description",
        "email",
        "phone",
        "social_link",
        "address",
        "opening_hours",
        "pricing",
        "service",
      ]),
    );
    expect(result.discoveredSources).toContainEqual(
      expect.objectContaining({ sourceType: "services" }),
    );
    expect(result.quality.score).toBeGreaterThan(0);

    const provider = new WebsiteResearchProvider();
    await expect(
      provider.discover(document("<html />"), result),
    ).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sourceType: "sitemap" }),
        expect.objectContaining({ sourceType: "robots" }),
      ]),
    );
  });

  it("parses sitemap and feed discovery without entity processing", async () => {
    const extraction = { discoveredSources: [] } as unknown as ExtractionResult;
    const provider = new XmlResearchProvider();
    const discoveries = await provider.discover(
      document(
        "<urlset><url><loc>https://example.com/about</loc></url><url><loc>https://example.com/feed</loc></url></urlset>",
        "application/xml",
      ),
      extraction,
    );
    expect(discoveries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sourceType: "about" }),
        expect.objectContaining({ sourceType: "rss" }),
      ]),
    );
  });

  it("writes immutable gzip blobs using tenant-safe content paths", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "outreach-research-"));
    cleanupDirectories.push(directory);
    const storage = new LocalGzipSnapshotStorage(directory);
    const content = Buffer.from("<html>immutable</html>");
    const hash = "a".repeat(64);
    const first = await storage.store(uuid, uuid, hash, content);
    const second = await storage.store(uuid, uuid, hash, content);
    expect(second.key).toBe(first.key);
    expect(
      await gunzipAsync(await readFile(path.join(directory, first.key))),
    ).toEqual(content);
    await expect(
      storage.store("../unsafe", uuid, hash, content),
    ).rejects.toThrow("Unsafe snapshot");
  });
});

describe("research policy fallbacks", () => {
  it("honors robots decisions and denies unavailable policy conservatively", async () => {
    const allowing = new RobotsPolicyService(
      {
        fetch: () =>
          Promise.resolve(
            document("User-agent: *\nDisallow: /private", "text/plain"),
          ),
      },
      "OutreachIQResearch/Test",
    );
    await expect(
      allowing.assertAllowed("https://example.com/public"),
    ).resolves.toBeUndefined();
    await expect(
      allowing.assertAllowed("https://example.com/private"),
    ).rejects.toMatchObject({
      code: "ROBOTS_DISALLOWED",
    });
    const unavailable = new RobotsPolicyService(
      {
        fetch: () =>
          Promise.reject(
            new ResearchFetchError("FETCH_FAILED", "failed", true),
          ),
      },
      "OutreachIQResearch/Test",
    );
    await expect(
      unavailable.assertAllowed("https://example.com"),
    ).rejects.toMatchObject({
      code: "ROBOTS_UNAVAILABLE",
    });
  });

  it("does not launch Playwright when browser fallback is unconfigured", async () => {
    const browser = new PlaywrightResearchFetcher(
      new ResearchUrlPolicy(resolver("93.184.216.34")),
      {
        executablePath: undefined,
        maxBytes: 10_000,
        timeoutMs: 1_000,
        userAgent: "OutreachIQResearch/Test",
      },
    );
    expect(browser.available).toBe(false);
    await expect(browser.fetch("https://example.com")).rejects.toMatchObject({
      code: "BROWSER_UNAVAILABLE",
    });
  });
});
