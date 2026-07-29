import { createHash } from "node:crypto";

import * as cheerio from "cheerio";
import TurndownService from "turndown";

import type {
  DiscoveredSource,
  ExtractedFact,
  ExtractedLink,
  ExtractionResult,
  FetchedDocument,
  ResearchQuality,
} from "./research.types.js";

const EXTRACTION_VERSION = "html-v1";
const MAX_EXCERPT_LENGTH = 1_000;
const MAX_COLLECTION_ITEMS = 250;
const socialHosts = new Set([
  "facebook.com",
  "instagram.com",
  "linkedin.com",
  "twitter.com",
  "x.com",
  "youtube.com",
]);

const clean = (value: string): string => value.replace(/\s+/g, " ").trim();
const excerpt = (value: string): string =>
  clean(value).slice(0, MAX_EXCERPT_LENGTH);
const optionalText = (value: string | undefined): string | null => {
  const normalized = clean(value ?? "");
  return normalized.length > 0 ? normalized : null;
};
const optionalDate = (value: string | undefined): Date | null => {
  if (value === undefined || value.trim().length === 0) return null;
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? null : date;
};

const safeUrl = (value: string | undefined, baseUrl: string): string | null => {
  if (value === undefined || value.trim().length === 0) return null;
  try {
    const url = new URL(value, baseUrl);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
};

const sourceTypeForUrl = (
  url: string,
): DiscoveredSource["sourceType"] | null => {
  const path = new URL(url).pathname.toLowerCase();
  if (/\/(about|company|who-we-are)(\/|$)/.test(path)) return "about";
  if (/\/(services?|solutions?|products?)(\/|$)/.test(path)) return "services";
  if (/\/(contact|locations?)(\/|$)/.test(path)) return "contact";
  if (/\/(blog|news|insights?)(\/|$)/.test(path)) return "blog";
  if (/sitemap.*\.xml$/.test(path)) return "sitemap";
  if (path.endsWith("/robots.txt")) return "robots";
  if (/\/(feed|rss|atom)(\/|\.xml|$)/.test(path)) return "rss";
  return null;
};

const collectLinks = (
  $: cheerio.CheerioAPI,
  selector: string,
  baseUrl: string,
): readonly ExtractedLink[] => {
  const links = new Map<string, ExtractedLink>();
  $(selector)
    .slice(0, MAX_COLLECTION_ITEMS)
    .each((_index, element) => {
      const url = safeUrl($(element).attr("href"), baseUrl);
      if (url !== null) {
        links.set(url, { label: clean($(element).text()).slice(0, 250), url });
      }
    });
  return [...links.values()];
};

const parseJsonLd = ($: cheerio.CheerioAPI): readonly unknown[] => {
  const values: unknown[] = [];
  $('script[type="application/ld+json"]')
    .slice(0, 50)
    .each((_index, element) => {
      try {
        const parsed: unknown = JSON.parse($(element).text());
        values.push(parsed);
      } catch {
        // Invalid publisher JSON-LD is ignored; the raw immutable snapshot remains.
      }
    });
  return values;
};

const extractPatternFacts = (
  text: string,
  canonicalUrl: string,
): readonly ExtractedFact[] => {
  const facts: ExtractedFact[] = [];
  const emails = new Set(
    [...text.matchAll(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi)].map(
      ([value]) => value.toLowerCase(),
    ),
  );
  for (const email of [...emails].slice(0, 20)) {
    facts.push({
      confidence: 0.92,
      displayValue: email,
      evidenceType: "visible_text",
      excerpt: email,
      extractionMethod: "pattern",
      factType: "email",
      locator: { pattern: "email", url: canonicalUrl },
      value: email,
    });
  }
  const phones = new Set(
    [...text.matchAll(/(?:\+?\d[\d\s().-]{7,}\d)/g)]
      .map(([value]) => clean(value))
      .filter((value) => value.replace(/\D/g, "").length >= 8),
  );
  for (const phone of [...phones].slice(0, 20)) {
    facts.push({
      confidence: 0.75,
      displayValue: phone,
      evidenceType: "visible_text",
      excerpt: phone,
      extractionMethod: "pattern",
      factType: "phone",
      locator: { pattern: "phone", url: canonicalUrl },
      value: phone,
    });
  }
  return facts;
};

const valuesAsText = (value: unknown): readonly string[] => {
  if (typeof value === "string") {
    const normalized = clean(value);
    return normalized.length > 0 ? [normalized] : [];
  }
  if (Array.isArray(value)) return value.flatMap(valuesAsText);
  if (typeof value === "object" && value !== null) {
    return Object.values(value).flatMap(valuesAsText);
  }
  return [];
};

const extractJsonLdFacts = (
  values: readonly unknown[],
): readonly ExtractedFact[] => {
  const facts: ExtractedFact[] = [];
  let visited = 0;
  const mappings: Readonly<
    Record<
      string,
      {
        readonly confidence: number;
        readonly factType: ExtractedFact["factType"];
      }
    >
  > = {
    address: { confidence: 0.96, factType: "address" },
    award: { confidence: 0.96, factType: "award" },
    certification: { confidence: 0.96, factType: "certification" },
    description: { confidence: 0.95, factType: "company_description" },
    email: { confidence: 0.98, factType: "email" },
    industry: { confidence: 0.96, factType: "industry" },
    openinghours: { confidence: 0.97, factType: "opening_hours" },
    openinghoursspecification: {
      confidence: 0.95,
      factType: "opening_hours",
    },
    pricerange: { confidence: 0.96, factType: "pricing" },
    servicetype: { confidence: 0.96, factType: "service" },
    telephone: { confidence: 0.98, factType: "phone" },
  };
  const visit = (value: unknown, path: string): void => {
    if (visited >= 500) return;
    visited += 1;
    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, `${path}[${index}]`));
      return;
    }
    if (typeof value !== "object" || value === null) return;
    for (const [key, child] of Object.entries(value)) {
      const childPath = `${path}.${key}`;
      const mapping = mappings[key.toLowerCase()];
      if (mapping !== undefined) {
        const extracted = valuesAsText(child).slice(0, 20);
        if (extracted.length > 0) {
          const displayValue = extracted.join(", ").slice(0, 2_000);
          facts.push({
            confidence: mapping.confidence,
            displayValue,
            evidenceType: "structured_data",
            excerpt: excerpt(displayValue),
            extractionMethod: "json_ld",
            factType: mapping.factType,
            locator: { jsonPath: childPath },
            value: extracted.length === 1 ? (extracted[0] ?? "") : extracted,
          });
        }
      }
      if (key.toLowerCase() === "sameas") {
        for (const link of valuesAsText(child).slice(0, 20)) {
          if (!/^https?:\/\//i.test(link)) continue;
          const url = safeUrl(link, "https://example.invalid");
          if (url !== null) {
            facts.push({
              confidence: 0.98,
              displayValue: url,
              evidenceType: "structured_data",
              excerpt: url,
              extractionMethod: "json_ld",
              factType: "social_link",
              locator: { jsonPath: childPath },
              value: url,
            });
          }
        }
      }
      visit(child, childPath);
    }
  };
  values.forEach((value, index) => visit(value, `$[${index}]`));
  return facts;
};

const extractSectionFacts = (
  $: cheerio.CheerioAPI,
): readonly ExtractedFact[] => {
  const facts: ExtractedFact[] = [];
  const sections: readonly {
    readonly pattern: RegExp;
    readonly type: ExtractedFact["factType"];
  }[] = [
    { pattern: /\b(services?|what we do|solutions?)\b/i, type: "service" },
    { pattern: /\b(pricing|plans?)\b/i, type: "pricing" },
    { pattern: /\b(industries|sectors?)\b/i, type: "industry" },
    { pattern: /\b(awards?|recognition)\b/i, type: "award" },
    {
      pattern: /\b(certifications?|accreditations?)\b/i,
      type: "certification",
    },
    {
      pattern: /\b(technologies|technology stack|platforms?)\b/i,
      type: "technology",
    },
  ];
  $("h2,h3")
    .slice(0, 100)
    .each((_index, heading) => {
      const headingText = clean($(heading).text());
      const section = sections.find(({ pattern }) => pattern.test(headingText));
      if (section === undefined) return;
      $(heading)
        .nextUntil("h1,h2,h3")
        .find("li,p")
        .addBack("li,p")
        .slice(0, 20)
        .each((_itemIndex, item) => {
          const displayValue = clean($(item).text()).slice(0, 2_000);
          if (displayValue.length < 3) return;
          facts.push({
            confidence: 0.82,
            displayValue,
            evidenceType: "visible_text",
            excerpt: excerpt(displayValue),
            extractionMethod: "css_selector",
            factType: section.type,
            locator: { heading: headingText },
            value: displayValue,
          });
        });
    });
  return facts;
};

export class HtmlContentExtractor {
  private readonly turndown = new TurndownService({
    bulletListMarker: "-",
    headingStyle: "atx",
  });

  public extract(document: FetchedDocument): ExtractionResult {
    const $ = cheerio.loadBuffer(document.body, {
      xml: document.contentType.includes("xml"),
    });
    $(
      "script:not([type='application/ld+json']),style,noscript,template",
    ).remove();
    const title = optionalText($("title").first().text());
    const description = optionalText(
      $('meta[name="description"]').attr("content") ??
        $('meta[property="og:description"]').attr("content"),
    );
    const bodyText = clean($("body").text());
    const markdown = this.turndown.turndown($("body").html() ?? "");
    const allLinks = collectLinks($, "a[href]", document.canonicalUrl);
    const documentHost = new URL(document.canonicalUrl).hostname;
    const internalLinks = allLinks.filter(
      ({ url }) => new URL(url).hostname === documentHost,
    );
    const socialLinks = allLinks.filter(({ url }) => {
      const hostname = new URL(url).hostname.replace(/^www\./, "");
      return socialHosts.has(hostname);
    });
    const navigation = collectLinks(
      $,
      "nav a[href], header a[href]",
      document.canonicalUrl,
    );
    const headings = $("h1,h2,h3")
      .slice(0, MAX_COLLECTION_ITEMS)
      .map((_index, element) => ({
        level: Number(element.tagName.slice(1)),
        text: clean($(element).text()).slice(0, 500),
      }))
      .get()
      .filter(({ text }) => text.length > 0);
    const images = $("img[src]")
      .slice(0, MAX_COLLECTION_ITEMS)
      .map((_index, element) => ({
        alt: clean($(element).attr("alt") ?? "").slice(0, 500),
        src: safeUrl($(element).attr("src"), document.canonicalUrl) ?? "",
      }))
      .get()
      .filter(({ src }) => src.length > 0);
    const openGraphEntries: Array<readonly [string, string]> = [];
    $('meta[property^="og:"]')
      .slice(0, 100)
      .each((_index, element) => {
        const name = $(element).attr("property") ?? "";
        const value = clean($(element).attr("content") ?? "");
        if (name.length > 0 && value.length > 0) {
          openGraphEntries.push([name, value]);
        }
      });
    const openGraph = Object.fromEntries(openGraphEntries);
    const microdata = $("[itemscope]")
      .slice(0, 50)
      .map((_index, element) => ({
        itemtype: $(element).attr("itemtype") ?? null,
        properties: $(element)
          .find("[itemprop]")
          .slice(0, 100)
          .map((_propertyIndex, property) => ({
            name: $(property).attr("itemprop") ?? "",
            value: clean(
              $(property).attr("content") ??
                $(property).attr("href") ??
                $(property).text(),
            ).slice(0, 1_000),
          }))
          .get(),
      }))
      .get();
    const canonicalUrl = safeUrl(
      $('link[rel="canonical"]').attr("href"),
      document.canonicalUrl,
    );
    const jsonLd = parseJsonLd($);
    const facts: ExtractedFact[] = [
      ...extractPatternFacts(bodyText, document.canonicalUrl),
      ...extractJsonLdFacts(jsonLd),
      ...extractSectionFacts($),
    ];
    if (title !== null) {
      facts.push({
        confidence: 0.98,
        displayValue: title,
        evidenceType: "metadata",
        excerpt: title,
        extractionMethod: "html_metadata",
        factType: "website_title",
        locator: { selector: "title" },
        value: title,
      });
    }
    if (description !== null) {
      facts.push({
        confidence: 0.9,
        displayValue: description,
        evidenceType: "metadata",
        excerpt: excerpt(description),
        extractionMethod: "html_metadata",
        factType: "company_description",
        locator: { selector: 'meta[name="description"]' },
        value: description,
      });
    }
    for (const link of socialLinks) {
      facts.push({
        confidence: 0.95,
        displayValue: link.url,
        evidenceType: "link",
        excerpt: link.label.length > 0 ? link.label : link.url,
        extractionMethod: "attribute",
        factType: "social_link",
        locator: { attribute: "href", url: link.url },
        value: link.url,
      });
    }
    const discoveredSources = internalLinks.flatMap(
      ({ url }): readonly DiscoveredSource[] => {
        const sourceType = sourceTypeForUrl(url);
        return sourceType === null
          ? []
          : [{ discoveryMethod: "html_link", sourceType, url }];
      },
    );
    const quality = this.score({
      bodyTextLength: bodyText.length,
      headingCount: headings.length,
      linkCount: internalLinks.length,
      markdownLength: markdown.length,
      title,
    });
    const uniqueFacts = [
      ...new Map(
        facts.map((fact) => [
          `${fact.factType}:${fact.displayValue.toLowerCase()}`,
          fact,
        ]),
      ).values(),
    ];
    return {
      discoveredSources,
      facts: uniqueFacts,
      language:
        optionalText($("html").attr("lang")) ??
        document.headers["content-language"]?.split(",")[0]?.trim() ??
        null,
      markdown,
      metadata: {
        author: optionalText($('meta[name="author"]').attr("content")),
        canonicalUrl,
        description,
        headings,
        images,
        internalLinks,
        jsonLd,
        microdata,
        modifiedAt: optionalDate(
          $('meta[property="article:modified_time"]').attr("content"),
        ),
        navigation,
        openGraph,
        publishedAt: optionalDate(
          $('meta[property="article:published_time"]').attr("content"),
        ),
        robots: ($('meta[name="robots"]').attr("content") ?? "")
          .split(",")
          .map(clean)
          .filter((value) => value.length > 0),
        socialLinks,
        title,
      },
      quality,
    };
  }

  public extractionVersion(): string {
    return EXTRACTION_VERSION;
  }

  private score(input: {
    readonly bodyTextLength: number;
    readonly headingCount: number;
    readonly linkCount: number;
    readonly markdownLength: number;
    readonly title: string | null;
  }): ResearchQuality {
    let score = 0;
    const reasons: string[] = [];
    if (input.title !== null) score += 0.15;
    else reasons.push("missing_title");
    if (input.bodyTextLength >= 500) score += 0.4;
    else reasons.push("insufficient_visible_text");
    if (input.markdownLength >= 300) score += 0.25;
    else reasons.push("insufficient_extracted_content");
    if (input.headingCount > 0) score += 0.1;
    if (input.linkCount > 0) score += 0.1;
    const normalizedScore = Math.round(score * 100) / 100;
    return {
      reasons,
      requiresBrowser:
        normalizedScore < 0.45 ||
        (input.bodyTextLength < 200 && input.linkCount === 0),
      score: normalizedScore,
    };
  }
}

export const fingerprint = (...parts: readonly string[]): string =>
  createHash("sha256").update(parts.join("\u001f")).digest("hex");
