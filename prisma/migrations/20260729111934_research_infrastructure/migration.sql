-- CreateEnum
CREATE TYPE "research_job_status" AS ENUM ('pending', 'running', 'completed', 'completed_with_errors', 'failed');

-- CreateEnum
CREATE TYPE "research_source_type" AS ENUM ('website', 'about', 'services', 'contact', 'blog', 'sitemap', 'robots', 'rss');

-- CreateEnum
CREATE TYPE "research_discovery_method" AS ENUM ('seed', 'html_link', 'sitemap', 'robots', 'feed');

-- CreateEnum
CREATE TYPE "research_fetch_method" AS ENUM ('http', 'playwright');

-- CreateEnum
CREATE TYPE "research_attempt_status" AS ENUM ('running', 'succeeded', 'failed', 'skipped');

-- CreateEnum
CREATE TYPE "research_error_stage" AS ENUM ('discovery', 'robots', 'fetch', 'content_detection', 'extraction', 'quality', 'storage', 'persistence');

-- CreateEnum
CREATE TYPE "research_evidence_type" AS ENUM ('metadata', 'heading', 'visible_text', 'structured_data', 'open_graph', 'microdata', 'link', 'feed', 'sitemap', 'robots');

-- CreateEnum
CREATE TYPE "research_extraction_method" AS ENUM ('html_metadata', 'css_selector', 'json_ld', 'open_graph', 'microdata', 'attribute', 'pattern', 'xml');

-- CreateEnum
CREATE TYPE "research_fact_type" AS ENUM ('website_title', 'company_description', 'address', 'phone', 'email', 'service', 'pricing', 'industry', 'opening_hours', 'award', 'certification', 'technology', 'social_link', 'blog_post');

-- CreateEnum
CREATE TYPE "research_profile_status" AS ENUM ('empty', 'partial', 'complete', 'failed');

-- CreateTable
CREATE TABLE "research_jobs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "requested_by_user_id" UUID,
    "status" "research_job_status" NOT NULL DEFAULT 'pending',
    "root_url" TEXT NOT NULL,
    "max_sources" INTEGER NOT NULL DEFAULT 12,
    "sources_discovered" INTEGER NOT NULL DEFAULT 0,
    "sources_processed" INTEGER NOT NULL DEFAULT 0,
    "snapshots_created" INTEGER NOT NULL DEFAULT 0,
    "facts_created" INTEGER NOT NULL DEFAULT 0,
    "errors_count" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "correlation_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "research_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_sources" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "source_type" "research_source_type" NOT NULL,
    "original_url" TEXT NOT NULL,
    "canonical_url" TEXT NOT NULL,
    "normalized_canonical_url" VARCHAR(2048) NOT NULL,
    "normalized_host" VARCHAR(255) NOT NULL,
    "discovery_method" "research_discovery_method" NOT NULL,
    "first_discovered_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_fetched_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "research_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_attempts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "research_job_id" UUID NOT NULL,
    "source_id" UUID,
    "requested_url" TEXT NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "fetch_method" "research_fetch_method" NOT NULL,
    "status" "research_attempt_status" NOT NULL DEFAULT 'running',
    "http_status" INTEGER,
    "retryable" BOOLEAN NOT NULL DEFAULT false,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(6),
    "duration_ms" INTEGER,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "research_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_snapshots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "research_job_id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "duplicate_of_snapshot_id" UUID,
    "original_url" TEXT NOT NULL,
    "canonical_url" TEXT NOT NULL,
    "fetch_method" "research_fetch_method" NOT NULL,
    "http_status" INTEGER NOT NULL,
    "redirect_chain" JSONB NOT NULL DEFAULT '[]',
    "response_headers" JSONB NOT NULL DEFAULT '{}',
    "content_type" VARCHAR(255) NOT NULL,
    "content_hash" CHAR(64) NOT NULL,
    "raw_storage_key" VARCHAR(255) NOT NULL,
    "raw_content_encoding" VARCHAR(32) NOT NULL DEFAULT 'gzip',
    "raw_byte_length" INTEGER NOT NULL,
    "stored_byte_length" INTEGER NOT NULL,
    "extracted_markdown" TEXT NOT NULL,
    "language" VARCHAR(35),
    "character_encoding" VARCHAR(50),
    "fetch_duration_ms" INTEGER NOT NULL,
    "quality_score" DOUBLE PRECISION NOT NULL,
    "extraction_version" VARCHAR(50) NOT NULL,
    "fetched_at" TIMESTAMPTZ(6) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "research_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "source_metadata" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "snapshot_id" UUID NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "author" TEXT,
    "canonical_url" TEXT,
    "published_at" TIMESTAMPTZ(6),
    "modified_at" TIMESTAMPTZ(6),
    "robots" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "headings" JSONB NOT NULL DEFAULT '[]',
    "navigation" JSONB NOT NULL DEFAULT '[]',
    "internal_links" JSONB NOT NULL DEFAULT '[]',
    "social_links" JSONB NOT NULL DEFAULT '[]',
    "images" JSONB NOT NULL DEFAULT '[]',
    "open_graph" JSONB NOT NULL DEFAULT '{}',
    "json_ld" JSONB NOT NULL DEFAULT '[]',
    "microdata" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "source_metadata_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_facts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "research_job_id" UUID NOT NULL,
    "profile_id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "snapshot_id" UUID NOT NULL,
    "fact_type" "research_fact_type" NOT NULL,
    "value" JSONB NOT NULL,
    "display_value" TEXT NOT NULL,
    "extraction_method" "research_extraction_method" NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "observed_at" TIMESTAMPTZ(6) NOT NULL,
    "fingerprint" CHAR(64) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "research_facts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_evidence" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "fact_id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "snapshot_id" UUID NOT NULL,
    "evidence_type" "research_evidence_type" NOT NULL,
    "source_url" TEXT NOT NULL,
    "excerpt" TEXT NOT NULL,
    "locator" JSONB NOT NULL DEFAULT '{}',
    "extraction_method" "research_extraction_method" NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "observed_at" TIMESTAMPTZ(6) NOT NULL,
    "fingerprint" CHAR(64) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "research_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_profiles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "last_research_job_id" UUID,
    "status" "research_profile_status" NOT NULL DEFAULT 'empty',
    "fact_count" INTEGER NOT NULL DEFAULT 0,
    "source_count" INTEGER NOT NULL DEFAULT 0,
    "last_researched_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "research_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_errors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "research_job_id" UUID NOT NULL,
    "source_id" UUID,
    "attempt_id" UUID,
    "stage" "research_error_stage" NOT NULL,
    "code" VARCHAR(100) NOT NULL,
    "message" TEXT NOT NULL,
    "requested_url" TEXT,
    "retryable" BOOLEAN NOT NULL DEFAULT false,
    "details" JSONB NOT NULL DEFAULT '{}',
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "research_errors_pkey" PRIMARY KEY ("id")
);

-- Domain invariants
ALTER TABLE "research_jobs"
    ADD CONSTRAINT "ck_research_jobs_version" CHECK ("version" > 0),
    ADD CONSTRAINT "ck_research_jobs_max_sources" CHECK ("max_sources" BETWEEN 1 AND 50),
    ADD CONSTRAINT "ck_research_jobs_counts" CHECK (
        "sources_discovered" >= 0 AND
        "sources_processed" >= 0 AND
        "snapshots_created" >= 0 AND
        "facts_created" >= 0 AND
        "errors_count" >= 0 AND
        "sources_processed" <= "sources_discovered"
    ),
    ADD CONSTRAINT "ck_research_jobs_lifecycle" CHECK (
        ("status" = 'pending' AND "started_at" IS NULL AND "finished_at" IS NULL) OR
        ("status" = 'running' AND "started_at" IS NOT NULL AND "finished_at" IS NULL) OR
        ("status" IN ('completed', 'completed_with_errors', 'failed') AND "started_at" IS NOT NULL AND "finished_at" IS NOT NULL)
    );

ALTER TABLE "research_sources"
    ADD CONSTRAINT "ck_research_sources_version" CHECK ("version" > 0),
    ADD CONSTRAINT "ck_research_sources_host" CHECK (length(btrim("normalized_host")) > 0),
    ADD CONSTRAINT "ck_research_sources_url" CHECK (length(btrim("normalized_canonical_url")) > 0);

ALTER TABLE "research_attempts"
    ADD CONSTRAINT "ck_research_attempts_version" CHECK ("version" > 0),
    ADD CONSTRAINT "ck_research_attempts_number" CHECK ("attempt_number" > 0),
    ADD CONSTRAINT "ck_research_attempts_status" CHECK ("http_status" IS NULL OR "http_status" BETWEEN 100 AND 599),
    ADD CONSTRAINT "ck_research_attempts_duration" CHECK ("duration_ms" IS NULL OR "duration_ms" >= 0),
    ADD CONSTRAINT "ck_research_attempts_lifecycle" CHECK (
        ("status" = 'running' AND "finished_at" IS NULL) OR
        ("status" IN ('succeeded', 'failed', 'skipped') AND "finished_at" IS NOT NULL AND "duration_ms" IS NOT NULL)
    );

ALTER TABLE "research_snapshots"
    ADD CONSTRAINT "ck_research_snapshots_version" CHECK ("version" = 1),
    ADD CONSTRAINT "ck_research_snapshots_status" CHECK ("http_status" BETWEEN 200 AND 299),
    ADD CONSTRAINT "ck_research_snapshots_sizes" CHECK ("raw_byte_length" > 0 AND "stored_byte_length" > 0),
    ADD CONSTRAINT "ck_research_snapshots_duration" CHECK ("fetch_duration_ms" >= 0),
    ADD CONSTRAINT "ck_research_snapshots_quality" CHECK ("quality_score" BETWEEN 0 AND 1),
    ADD CONSTRAINT "ck_research_snapshots_hash" CHECK ("content_hash" ~ '^[0-9a-f]{64}$'),
    ADD CONSTRAINT "ck_research_snapshots_redirects" CHECK (jsonb_typeof("redirect_chain") = 'array'),
    ADD CONSTRAINT "ck_research_snapshots_headers" CHECK (jsonb_typeof("response_headers") = 'object');

ALTER TABLE "source_metadata"
    ALTER COLUMN "robots" SET NOT NULL,
    ADD CONSTRAINT "ck_source_metadata_version" CHECK ("version" = 1),
    ADD CONSTRAINT "ck_source_metadata_headings" CHECK (jsonb_typeof("headings") = 'array'),
    ADD CONSTRAINT "ck_source_metadata_navigation" CHECK (jsonb_typeof("navigation") = 'array'),
    ADD CONSTRAINT "ck_source_metadata_internal_links" CHECK (jsonb_typeof("internal_links") = 'array'),
    ADD CONSTRAINT "ck_source_metadata_social_links" CHECK (jsonb_typeof("social_links") = 'array'),
    ADD CONSTRAINT "ck_source_metadata_images" CHECK (jsonb_typeof("images") = 'array'),
    ADD CONSTRAINT "ck_source_metadata_open_graph" CHECK (jsonb_typeof("open_graph") = 'object'),
    ADD CONSTRAINT "ck_source_metadata_json_ld" CHECK (jsonb_typeof("json_ld") = 'array'),
    ADD CONSTRAINT "ck_source_metadata_microdata" CHECK (jsonb_typeof("microdata") = 'array');

ALTER TABLE "research_facts"
    ADD CONSTRAINT "ck_research_facts_version" CHECK ("version" = 1),
    ADD CONSTRAINT "ck_research_facts_confidence" CHECK ("confidence" BETWEEN 0 AND 1),
    ADD CONSTRAINT "ck_research_facts_display" CHECK (length(btrim("display_value")) > 0),
    ADD CONSTRAINT "ck_research_facts_fingerprint" CHECK ("fingerprint" ~ '^[0-9a-f]{64}$');

ALTER TABLE "research_evidence"
    ADD CONSTRAINT "ck_research_evidence_version" CHECK ("version" = 1),
    ADD CONSTRAINT "ck_research_evidence_confidence" CHECK ("confidence" BETWEEN 0 AND 1),
    ADD CONSTRAINT "ck_research_evidence_excerpt" CHECK (length(btrim("excerpt")) > 0),
    ADD CONSTRAINT "ck_research_evidence_locator" CHECK (jsonb_typeof("locator") = 'object'),
    ADD CONSTRAINT "ck_research_evidence_fingerprint" CHECK ("fingerprint" ~ '^[0-9a-f]{64}$');

ALTER TABLE "research_profiles"
    ADD CONSTRAINT "ck_research_profiles_version" CHECK ("version" > 0),
    ADD CONSTRAINT "ck_research_profiles_counts" CHECK ("fact_count" >= 0 AND "source_count" >= 0);

ALTER TABLE "research_errors"
    ADD CONSTRAINT "ck_research_errors_version" CHECK ("version" = 1),
    ADD CONSTRAINT "ck_research_errors_code" CHECK (length(btrim("code")) > 0),
    ADD CONSTRAINT "ck_research_errors_message" CHECK (length(btrim("message")) > 0),
    ADD CONSTRAINT "ck_research_errors_details" CHECK (jsonb_typeof("details") = 'object');

-- CreateIndex
CREATE INDEX "idx_research_jobs_tenant_created" ON "research_jobs"("organization_id", "workspace_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_research_jobs_tenant_company" ON "research_jobs"("organization_id", "workspace_id", "company_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_research_jobs_tenant_status" ON "research_jobs"("organization_id", "workspace_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_research_jobs_creator_created" ON "research_jobs"("requested_by_user_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_research_jobs_id_tenant" ON "research_jobs"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE INDEX "idx_research_sources_tenant_company_type" ON "research_sources"("organization_id", "workspace_id", "company_id", "source_type", "deleted_at");

-- CreateIndex
CREATE INDEX "idx_research_sources_tenant_host" ON "research_sources"("organization_id", "workspace_id", "normalized_host", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_research_sources_id_tenant" ON "research_sources"("id", "organization_id", "workspace_id");

-- One active canonical source per tenant company.
CREATE UNIQUE INDEX "uq_research_sources_active_canonical"
ON "research_sources"("organization_id", "workspace_id", "company_id", "normalized_canonical_url")
WHERE "deleted_at" IS NULL;

-- CreateIndex
CREATE INDEX "idx_research_attempts_tenant_job" ON "research_attempts"("organization_id", "workspace_id", "research_job_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_research_attempts_id_tenant" ON "research_attempts"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_research_attempts_job_source_method_number" ON "research_attempts"("research_job_id", "source_id", "fetch_method", "attempt_number");

-- CreateIndex
CREATE INDEX "idx_research_snapshots_tenant_source" ON "research_snapshots"("organization_id", "workspace_id", "source_id", "fetched_at" DESC);

-- CreateIndex
CREATE INDEX "idx_research_snapshots_tenant_job" ON "research_snapshots"("organization_id", "workspace_id", "research_job_id", "fetched_at");

-- CreateIndex
CREATE INDEX "idx_research_snapshots_tenant_hash" ON "research_snapshots"("organization_id", "workspace_id", "content_hash");

-- CreateIndex
CREATE UNIQUE INDEX "uq_research_snapshots_id_tenant" ON "research_snapshots"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_source_metadata_snapshot" ON "source_metadata"("snapshot_id");

-- CreateIndex
CREATE INDEX "idx_source_metadata_tenant_created" ON "source_metadata"("organization_id", "workspace_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_source_metadata_id_tenant" ON "source_metadata"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_source_metadata_snapshot_tenant" ON "source_metadata"("snapshot_id", "organization_id", "workspace_id");

-- CreateIndex
CREATE INDEX "idx_research_facts_tenant_company_type" ON "research_facts"("organization_id", "workspace_id", "company_id", "fact_type", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_research_facts_tenant_snapshot" ON "research_facts"("organization_id", "workspace_id", "snapshot_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_research_facts_id_tenant" ON "research_facts"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_research_facts_job_fingerprint" ON "research_facts"("research_job_id", "fingerprint");

-- CreateIndex
CREATE INDEX "idx_research_evidence_tenant_snapshot" ON "research_evidence"("organization_id", "workspace_id", "snapshot_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_research_evidence_id_tenant" ON "research_evidence"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_research_evidence_fact_fingerprint" ON "research_evidence"("fact_id", "fingerprint");

-- CreateIndex
CREATE INDEX "idx_research_profiles_tenant_company" ON "research_profiles"("organization_id", "workspace_id", "company_id", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_research_profiles_id_tenant" ON "research_profiles"("id", "organization_id", "workspace_id");

-- One active factual profile per tenant company.
CREATE UNIQUE INDEX "uq_research_profiles_active_company"
ON "research_profiles"("organization_id", "workspace_id", "company_id")
WHERE "deleted_at" IS NULL;

-- CreateIndex
CREATE INDEX "idx_research_errors_tenant_job" ON "research_errors"("organization_id", "workspace_id", "research_job_id", "occurred_at");

-- CreateIndex
CREATE INDEX "idx_research_errors_tenant_code" ON "research_errors"("organization_id", "workspace_id", "code", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_research_errors_id_tenant" ON "research_errors"("id", "organization_id", "workspace_id");

-- AddForeignKey
ALTER TABLE "research_jobs" ADD CONSTRAINT "fk_research_jobs_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_jobs" ADD CONSTRAINT "fk_research_jobs_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_jobs" ADD CONSTRAINT "fk_research_jobs_company" FOREIGN KEY ("company_id", "organization_id", "workspace_id") REFERENCES "companies"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_jobs" ADD CONSTRAINT "fk_research_jobs_creator" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_sources" ADD CONSTRAINT "fk_research_sources_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_sources" ADD CONSTRAINT "fk_research_sources_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_sources" ADD CONSTRAINT "fk_research_sources_company" FOREIGN KEY ("company_id", "organization_id", "workspace_id") REFERENCES "companies"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_attempts" ADD CONSTRAINT "fk_research_attempts_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_attempts" ADD CONSTRAINT "fk_research_attempts_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_attempts" ADD CONSTRAINT "fk_research_attempts_job" FOREIGN KEY ("research_job_id", "organization_id", "workspace_id") REFERENCES "research_jobs"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_attempts" ADD CONSTRAINT "fk_research_attempts_source" FOREIGN KEY ("source_id", "organization_id", "workspace_id") REFERENCES "research_sources"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_snapshots" ADD CONSTRAINT "fk_research_snapshots_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_snapshots" ADD CONSTRAINT "fk_research_snapshots_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_snapshots" ADD CONSTRAINT "fk_research_snapshots_job" FOREIGN KEY ("research_job_id", "organization_id", "workspace_id") REFERENCES "research_jobs"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_snapshots" ADD CONSTRAINT "fk_research_snapshots_source" FOREIGN KEY ("source_id", "organization_id", "workspace_id") REFERENCES "research_sources"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_snapshots" ADD CONSTRAINT "fk_research_snapshots_attempt" FOREIGN KEY ("attempt_id", "organization_id", "workspace_id") REFERENCES "research_attempts"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_snapshots" ADD CONSTRAINT "fk_research_snapshots_duplicate" FOREIGN KEY ("duplicate_of_snapshot_id", "organization_id", "workspace_id") REFERENCES "research_snapshots"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_metadata" ADD CONSTRAINT "fk_source_metadata_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_metadata" ADD CONSTRAINT "fk_source_metadata_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_metadata" ADD CONSTRAINT "fk_source_metadata_snapshot" FOREIGN KEY ("snapshot_id", "organization_id", "workspace_id") REFERENCES "research_snapshots"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_facts" ADD CONSTRAINT "fk_research_facts_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_facts" ADD CONSTRAINT "fk_research_facts_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_facts" ADD CONSTRAINT "fk_research_facts_company" FOREIGN KEY ("company_id", "organization_id", "workspace_id") REFERENCES "companies"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_facts" ADD CONSTRAINT "fk_research_facts_job" FOREIGN KEY ("research_job_id", "organization_id", "workspace_id") REFERENCES "research_jobs"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_facts" ADD CONSTRAINT "fk_research_facts_profile" FOREIGN KEY ("profile_id", "organization_id", "workspace_id") REFERENCES "research_profiles"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_facts" ADD CONSTRAINT "fk_research_facts_source" FOREIGN KEY ("source_id", "organization_id", "workspace_id") REFERENCES "research_sources"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_facts" ADD CONSTRAINT "fk_research_facts_snapshot" FOREIGN KEY ("snapshot_id", "organization_id", "workspace_id") REFERENCES "research_snapshots"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_evidence" ADD CONSTRAINT "fk_research_evidence_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_evidence" ADD CONSTRAINT "fk_research_evidence_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_evidence" ADD CONSTRAINT "fk_research_evidence_fact" FOREIGN KEY ("fact_id", "organization_id", "workspace_id") REFERENCES "research_facts"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_evidence" ADD CONSTRAINT "fk_research_evidence_source" FOREIGN KEY ("source_id", "organization_id", "workspace_id") REFERENCES "research_sources"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_evidence" ADD CONSTRAINT "fk_research_evidence_snapshot" FOREIGN KEY ("snapshot_id", "organization_id", "workspace_id") REFERENCES "research_snapshots"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_profiles" ADD CONSTRAINT "fk_research_profiles_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_profiles" ADD CONSTRAINT "fk_research_profiles_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_profiles" ADD CONSTRAINT "fk_research_profiles_company" FOREIGN KEY ("company_id", "organization_id", "workspace_id") REFERENCES "companies"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_profiles" ADD CONSTRAINT "fk_research_profiles_last_job" FOREIGN KEY ("last_research_job_id", "organization_id", "workspace_id") REFERENCES "research_jobs"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_errors" ADD CONSTRAINT "fk_research_errors_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_errors" ADD CONSTRAINT "fk_research_errors_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_errors" ADD CONSTRAINT "fk_research_errors_job" FOREIGN KEY ("research_job_id", "organization_id", "workspace_id") REFERENCES "research_jobs"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_errors" ADD CONSTRAINT "fk_research_errors_source" FOREIGN KEY ("source_id", "organization_id", "workspace_id") REFERENCES "research_sources"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_errors" ADD CONSTRAINT "fk_research_errors_attempt" FOREIGN KEY ("attempt_id", "organization_id", "workspace_id") REFERENCES "research_attempts"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Immutable factual lineage. Controlled hard deletion remains available for
-- tenant erasure and retention through foreign-key cascades.
CREATE FUNCTION prevent_research_record_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION '% records are immutable', TG_TABLE_NAME
        USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER "trg_research_snapshots_immutable"
BEFORE UPDATE ON "research_snapshots"
FOR EACH ROW EXECUTE FUNCTION prevent_research_record_update();

CREATE TRIGGER "trg_source_metadata_immutable"
BEFORE UPDATE ON "source_metadata"
FOR EACH ROW EXECUTE FUNCTION prevent_research_record_update();

CREATE TRIGGER "trg_research_facts_immutable"
BEFORE UPDATE ON "research_facts"
FOR EACH ROW EXECUTE FUNCTION prevent_research_record_update();

CREATE TRIGGER "trg_research_evidence_immutable"
BEFORE UPDATE ON "research_evidence"
FOR EACH ROW EXECUTE FUNCTION prevent_research_record_update();

CREATE TRIGGER "trg_research_errors_immutable"
BEFORE UPDATE ON "research_errors"
FOR EACH ROW EXECUTE FUNCTION prevent_research_record_update();

-- Phase 6 permissions are applied to existing organization role templates.
UPDATE "roles"
SET "permissions" = "permissions" || ARRAY['research.read', 'research.manage']::TEXT[],
    "version" = "version" + 1,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "key" IN ('owner', 'admin', 'manager')
  AND NOT "permissions" @> ARRAY['research.read', 'research.manage']::TEXT[];

UPDATE "roles"
SET "permissions" = array_append("permissions", 'research.read'),
    "version" = "version" + 1,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "key" = 'member'
  AND NOT ("permissions" @> ARRAY['research.read']::TEXT[]);
