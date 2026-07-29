import type {
  ResearchEvidenceType,
  ResearchExtractionMethod,
  ResearchFactType,
  ResearchSourceType,
} from "@outreach-iq/database";

export interface RedirectHop {
  readonly status: number;
  readonly url: string;
}

export interface FetchedDocument {
  readonly body: Buffer;
  readonly canonicalUrl: string;
  readonly characterEncoding: string | null;
  readonly contentType: string;
  readonly durationMs: number;
  readonly fetchedAt: Date;
  readonly headers: Readonly<Record<string, string>>;
  readonly originalUrl: string;
  readonly redirects: readonly RedirectHop[];
  readonly status: number;
}

export interface ExtractedLink {
  readonly label: string;
  readonly url: string;
}

export interface ExtractedImage {
  readonly alt: string;
  readonly src: string;
}

export interface ExtractedFact {
  readonly confidence: number;
  readonly displayValue: string;
  readonly evidenceType: ResearchEvidenceType;
  readonly excerpt: string;
  readonly extractionMethod: ResearchExtractionMethod;
  readonly factType: ResearchFactType;
  readonly locator: Readonly<Record<string, string | number>>;
  readonly value: string | readonly string[];
}

export interface ExtractedMetadata {
  readonly author: string | null;
  readonly canonicalUrl: string | null;
  readonly description: string | null;
  readonly headings: readonly Readonly<Record<string, string | number>>[];
  readonly images: readonly ExtractedImage[];
  readonly internalLinks: readonly ExtractedLink[];
  readonly jsonLd: readonly unknown[];
  readonly microdata: readonly Readonly<Record<string, unknown>>[];
  readonly modifiedAt: Date | null;
  readonly navigation: readonly ExtractedLink[];
  readonly openGraph: Readonly<Record<string, string>>;
  readonly publishedAt: Date | null;
  readonly robots: readonly string[];
  readonly socialLinks: readonly ExtractedLink[];
  readonly title: string | null;
}

export interface ExtractionResult {
  readonly discoveredSources: readonly DiscoveredSource[];
  readonly facts: readonly ExtractedFact[];
  readonly language: string | null;
  readonly markdown: string;
  readonly metadata: ExtractedMetadata;
  readonly quality: ResearchQuality;
}

export interface ResearchQuality {
  readonly reasons: readonly string[];
  readonly requiresBrowser: boolean;
  readonly score: number;
}

export interface DiscoveredSource {
  readonly discoveryMethod: "html_link" | "sitemap" | "robots" | "feed";
  readonly sourceType: ResearchSourceType;
  readonly url: string;
}

export interface ResearchProvider {
  readonly sourceTypes: readonly ResearchSourceType[];
  discover(
    document: FetchedDocument,
    extraction: ExtractionResult,
  ): Promise<readonly DiscoveredSource[]>;
}
