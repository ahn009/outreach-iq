import { performance } from "node:perf_hooks";
import { type Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

import { Agent, interceptors, request, type Dispatcher } from "undici";

import { ResearchFetchError } from "./research.errors.js";
import type { FetchedDocument, RedirectHop } from "./research.types.js";
import type { ResearchUrlPolicy } from "./url-policy.js";

export interface ResearchFetcher {
  fetch(url: string, rootUrl?: string): Promise<FetchedDocument>;
}

export interface HttpResearchFetcherOptions {
  readonly maxBytes: number;
  readonly maxRedirects: number;
  readonly timeoutMs: number;
  readonly userAgent: string;
}

const allowedContentTypes = [
  "text/html",
  "application/xhtml+xml",
  "application/xml",
  "text/xml",
  "application/rss+xml",
  "application/atom+xml",
  "text/plain",
];

const flattenHeaders = (
  headers: Readonly<Record<string, string | readonly string[] | undefined>>,
): Readonly<Record<string, string>> =>
  Object.fromEntries(
    Object.entries(headers).flatMap(([name, value]) =>
      value === undefined
        ? []
        : [
            [
              name.toLowerCase(),
              typeof value === "string" ? value : value.join(", "),
            ],
          ],
    ),
  );

const readBoundedBody = async (
  body: Readable,
  maxBytes: number,
  source: Dispatcher.ResponseData["body"],
): Promise<Buffer> => {
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for await (const chunk of body as AsyncIterable<unknown>) {
    if (!(chunk instanceof Uint8Array)) {
      throw new ResearchFetchError(
        "INVALID_RESPONSE_CHUNK",
        "The response stream returned an unsupported chunk.",
        false,
      );
    }
    const buffer = Uint8Array.from(chunk);
    size += buffer.byteLength;
    if (size > maxBytes) {
      body.once("error", () => undefined);
      body.destroy();
      if (source !== body) {
        source.once("error", () => undefined);
        source.destroy();
      }
      throw new ResearchFetchError(
        "CONTENT_TOO_LARGE",
        "The response exceeded the configured research size limit.",
        false,
      );
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
};

const decodeBody = (
  body: Dispatcher.ResponseData["body"],
  contentEncoding: string | undefined,
): Readable => {
  const encoding = contentEncoding?.trim().toLowerCase() ?? "identity";
  if (encoding === "identity" || encoding.length === 0) return body;
  if (encoding === "gzip") return body.pipe(createGunzip());
  if (encoding === "deflate") return body.pipe(createInflate());
  if (encoding === "br") return body.pipe(createBrotliDecompress());
  throw new ResearchFetchError(
    "UNSUPPORTED_CONTENT_ENCODING",
    "The response uses an unsupported content encoding.",
    false,
  );
};

const discardBody = async (
  body: Dispatcher.ResponseData["body"],
): Promise<void> => {
  try {
    await body.dump({ limit: 64 * 1_024 });
  } catch {
    // The body is intentionally abandoned after a terminal protocol decision.
  }
};

export class HttpResearchFetcher implements ResearchFetcher {
  public constructor(
    private readonly policy: ResearchUrlPolicy,
    private readonly options: HttpResearchFetcherOptions,
  ) {}

  public async fetch(
    url: string,
    rootUrl: string = url,
  ): Promise<FetchedDocument> {
    const startedAt = performance.now();
    const originalUrl = this.policy.normalize(url);
    const redirects: RedirectHop[] = [];
    let currentUrl = originalUrl;

    for (let hop = 0; hop <= this.options.maxRedirects; hop += 1) {
      const target = await this.policy.validate(currentUrl, rootUrl);
      const dispatcher = new Agent().compose(
        interceptors.dns({
          lookup: (_origin, _options, callback) => {
            callback(
              null,
              target.addresses.map(({ address, family }) => ({
                address,
                family,
                ttl: 60,
              })),
            );
          },
        }),
      );
      try {
        const response = await request(target.url, {
          bodyTimeout: this.options.timeoutMs,
          dispatcher,
          headers: {
            accept:
              "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.5",
            "accept-encoding": "gzip, deflate, br",
            "user-agent": this.options.userAgent,
          },
          headersTimeout: this.options.timeoutMs,
          method: "GET",
        });
        const location = response.headers.location;
        if (
          response.statusCode >= 300 &&
          response.statusCode < 400 &&
          location !== undefined
        ) {
          await discardBody(response.body);
          if (hop === this.options.maxRedirects) {
            throw new ResearchFetchError(
              "TOO_MANY_REDIRECTS",
              "The response exceeded the redirect limit.",
              false,
            );
          }
          const rawLocation =
            typeof location === "string" ? location : location[0];
          if (rawLocation === undefined) {
            throw new ResearchFetchError(
              "INVALID_REDIRECT",
              "The redirect did not contain a valid destination.",
              false,
            );
          }
          const nextUrl = new URL(rawLocation, target.url).toString();
          redirects.push({ status: response.statusCode, url: nextUrl });
          currentUrl = nextUrl;
          continue;
        }
        if (response.statusCode < 200 || response.statusCode >= 300) {
          await discardBody(response.body);
          throw new ResearchFetchError(
            "HTTP_STATUS_REJECTED",
            `The research source returned HTTP ${response.statusCode}.`,
            response.statusCode >= 500 || response.statusCode === 429,
            response.statusCode,
          );
        }
        const headers = flattenHeaders(response.headers);
        const contentType =
          headers["content-type"]?.split(";")[0]?.trim().toLowerCase() ?? "";
        if (!allowedContentTypes.includes(contentType)) {
          await discardBody(response.body);
          throw new ResearchFetchError(
            "UNSUPPORTED_CONTENT_TYPE",
            "The response is not a supported textual document.",
            false,
          );
        }
        const contentLength = Number(headers["content-length"] ?? 0);
        if (
          Number.isFinite(contentLength) &&
          contentLength > this.options.maxBytes
        ) {
          await discardBody(response.body);
          throw new ResearchFetchError(
            "CONTENT_TOO_LARGE",
            "The response exceeded the configured research size limit.",
            false,
          );
        }
        const contentEncoding =
          headers["content-encoding"]?.trim().toLowerCase() ?? "identity";
        if (
          contentEncoding.length > 0 &&
          !["identity", "gzip", "deflate", "br"].includes(contentEncoding)
        ) {
          await discardBody(response.body);
          throw new ResearchFetchError(
            "UNSUPPORTED_CONTENT_ENCODING",
            "The response uses an unsupported content encoding.",
            false,
          );
        }
        const decodedBody = decodeBody(response.body, contentEncoding);
        const body = await readBoundedBody(
          decodedBody,
          this.options.maxBytes,
          response.body,
        );
        if (body.byteLength === 0) {
          throw new ResearchFetchError(
            "EMPTY_PAGE",
            "The response body was empty.",
            false,
          );
        }
        const charset =
          headers["content-type"]
            ?.match(/charset=([^;\s]+)/i)?.[1]
            ?.toLowerCase() ?? null;
        return {
          body,
          canonicalUrl: this.policy.normalize(target.url.toString()),
          characterEncoding: charset,
          contentType,
          durationMs: Math.round(performance.now() - startedAt),
          fetchedAt: new Date(),
          headers,
          originalUrl,
          redirects,
          status: response.statusCode,
        };
      } catch (error: unknown) {
        if (error instanceof ResearchFetchError) throw error;
        throw new ResearchFetchError(
          "FETCH_FAILED",
          "The research source could not be fetched.",
          true,
        );
      } finally {
        await dispatcher.close();
      }
    }
    throw new ResearchFetchError(
      "TOO_MANY_REDIRECTS",
      "The response exceeded the redirect limit.",
      false,
    );
  }
}
