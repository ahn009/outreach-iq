import { z } from "zod";

const tenantOwnedSchema = z.object({
  organizationId: z.uuid(),
  workspaceId: z.uuid(),
});

const versionedSchema = z.object({
  version: z.number().int().positive(),
});

export const researchJobStatusSchema = z.enum([
  "pending",
  "running",
  "completed",
  "completed_with_errors",
  "failed",
]);
export const researchSourceTypeSchema = z.enum([
  "website",
  "about",
  "services",
  "contact",
  "blog",
  "sitemap",
  "robots",
  "rss",
]);
export const researchDiscoveryMethodSchema = z.enum([
  "seed",
  "html_link",
  "sitemap",
  "robots",
  "feed",
]);
export const researchFetchMethodSchema = z.enum(["http", "playwright"]);
export const researchAttemptStatusSchema = z.enum([
  "running",
  "succeeded",
  "failed",
  "skipped",
]);
export const researchErrorStageSchema = z.enum([
  "discovery",
  "robots",
  "fetch",
  "content_detection",
  "extraction",
  "quality",
  "storage",
  "persistence",
]);
export const researchEvidenceTypeSchema = z.enum([
  "metadata",
  "heading",
  "visible_text",
  "structured_data",
  "open_graph",
  "microdata",
  "link",
  "feed",
  "sitemap",
  "robots",
]);
export const researchExtractionMethodSchema = z.enum([
  "html_metadata",
  "css_selector",
  "json_ld",
  "open_graph",
  "microdata",
  "attribute",
  "pattern",
  "xml",
]);
export const researchFactTypeSchema = z.enum([
  "website_title",
  "company_description",
  "address",
  "phone",
  "email",
  "service",
  "pricing",
  "industry",
  "opening_hours",
  "award",
  "certification",
  "technology",
  "social_link",
  "blog_post",
]);
export const researchProfileStatusSchema = z.enum([
  "empty",
  "partial",
  "complete",
  "failed",
]);

export const confidenceSchema = z.number().finite().min(0).max(1);
export const sha256Schema = z.string().regex(/^[0-9a-f]{64}$/);
export const httpUrlSchema = z.url().refine(
  (value) => {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
  },
  { message: "Only HTTP and HTTPS URLs are supported." },
);

export const immutableResearchRecordSchema = tenantOwnedSchema.extend({
  createdAt: z.coerce.date(),
  id: z.uuid(),
  version: z.literal(1),
});

export const mutableResearchRecordSchema = tenantOwnedSchema
  .merge(versionedSchema)
  .extend({
    createdAt: z.coerce.date(),
    deletedAt: z.coerce.date().nullable(),
    id: z.uuid(),
    updatedAt: z.coerce.date(),
  });

export type ResearchJobStatus = z.output<typeof researchJobStatusSchema>;
export type ResearchSourceType = z.output<typeof researchSourceTypeSchema>;
export type ResearchDiscoveryMethod = z.output<
  typeof researchDiscoveryMethodSchema
>;
export type ResearchFetchMethod = z.output<typeof researchFetchMethodSchema>;
export type ResearchAttemptStatus = z.output<
  typeof researchAttemptStatusSchema
>;
export type ResearchErrorStage = z.output<typeof researchErrorStageSchema>;
export type ResearchEvidenceType = z.output<typeof researchEvidenceTypeSchema>;
export type ResearchExtractionMethod = z.output<
  typeof researchExtractionMethodSchema
>;
export type ResearchFactType = z.output<typeof researchFactTypeSchema>;
export type ResearchProfileStatus = z.output<
  typeof researchProfileStatusSchema
>;
