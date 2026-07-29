import { XMLParser } from "fast-xml-parser";

import type {
  DiscoveredSource,
  ExtractionResult,
  FetchedDocument,
  ResearchProvider,
} from "./research.types.js";

const MAX_XML_NODES = 5_000;

const inferSourceType = (value: string): DiscoveredSource["sourceType"] => {
  const path = new URL(value).pathname.toLowerCase();
  if (path.includes("sitemap")) return "sitemap";
  if (/\/(feed|rss|atom)(\/|\.xml|$)/.test(path)) return "rss";
  if (/\/(about|company)(\/|$)/.test(path)) return "about";
  if (/\/(services?|solutions?)(\/|$)/.test(path)) return "services";
  if (/\/(contact|locations?)(\/|$)/.test(path)) return "contact";
  if (/\/(blog|news|insights?)(\/|$)/.test(path)) return "blog";
  return "website";
};

export class WebsiteResearchProvider implements ResearchProvider {
  public readonly sourceTypes = [
    "website",
    "about",
    "services",
    "contact",
    "blog",
  ] as const;

  public discover(
    document: FetchedDocument,
    extraction: ExtractionResult,
  ): Promise<readonly DiscoveredSource[]> {
    const root = new URL(document.canonicalUrl);
    const conventional: readonly DiscoveredSource[] =
      root.pathname === "/"
        ? [
            {
              discoveryMethod: "html_link",
              sourceType: "about",
              url: new URL("/about", root).toString(),
            },
            {
              discoveryMethod: "html_link",
              sourceType: "services",
              url: new URL("/services", root).toString(),
            },
            {
              discoveryMethod: "html_link",
              sourceType: "contact",
              url: new URL("/contact", root).toString(),
            },
            {
              discoveryMethod: "html_link",
              sourceType: "blog",
              url: new URL("/blog", root).toString(),
            },
            {
              discoveryMethod: "html_link",
              sourceType: "sitemap",
              url: new URL("/sitemap.xml", root).toString(),
            },
            {
              discoveryMethod: "html_link",
              sourceType: "robots",
              url: new URL("/robots.txt", root).toString(),
            },
            {
              discoveryMethod: "html_link",
              sourceType: "rss",
              url: new URL("/feed", root).toString(),
            },
          ]
        : [];
    return Promise.resolve([...extraction.discoveredSources, ...conventional]);
  }
}

export class XmlResearchProvider implements ResearchProvider {
  public readonly sourceTypes = ["sitemap", "rss"] as const;
  private readonly parser = new XMLParser({
    allowBooleanAttributes: false,
    ignoreAttributes: false,
    processEntities: false,
    trimValues: true,
  });

  public discover(
    document: FetchedDocument,
    _extraction: ExtractionResult,
  ): Promise<readonly DiscoveredSource[]> {
    if (
      !document.contentType.includes("xml") &&
      !document.contentType.includes("rss") &&
      !document.contentType.includes("atom")
    ) {
      return Promise.resolve([]);
    }
    const parsed: unknown = this.parser.parse(document.body);
    const found = new Set<string>();
    let visited = 0;
    const visit = (value: unknown): void => {
      if (visited >= MAX_XML_NODES) return;
      visited += 1;
      if (typeof value === "string") {
        try {
          const url = new URL(value, document.canonicalUrl);
          if (["http:", "https:"].includes(url.protocol))
            found.add(url.toString());
        } catch {
          // Non-URL XML values are not discovery candidates.
        }
        return;
      }
      if (Array.isArray(value)) {
        value.forEach(visit);
        return;
      }
      if (typeof value === "object" && value !== null) {
        Object.values(value).forEach(visit);
      }
    };
    visit(parsed);
    return Promise.resolve(
      [...found].slice(0, 500).map((url) => ({
        discoveryMethod: document.contentType.includes("rss")
          ? "feed"
          : "sitemap",
        sourceType: inferSourceType(url),
        url,
      })),
    );
  }
}
