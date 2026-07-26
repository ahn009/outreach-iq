-- Search support for normalized names and user-facing full-text queries.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateEnum
CREATE TYPE "lead_source" AS ENUM ('manual', 'csv', 'xlsx', 'google_sheets', 'api');

-- CreateEnum
CREATE TYPE "contact_status" AS ENUM ('active', 'inactive', 'invalid', 'do_not_contact');

-- CreateEnum
CREATE TYPE "lead_entity_type" AS ENUM ('company', 'contact');

-- CreateEnum
CREATE TYPE "custom_field_type" AS ENUM ('text', 'number', 'date', 'boolean', 'url', 'select');

-- CreateEnum
CREATE TYPE "import_source_type" AS ENUM ('csv', 'xlsx', 'google_sheets');

-- CreateEnum
CREATE TYPE "import_status" AS ENUM ('pending', 'preview_ready', 'importing', 'completed', 'completed_with_errors', 'failed', 'cancelled');

-- CreateEnum
CREATE TYPE "import_row_status" AS ENUM ('valid', 'invalid', 'duplicate', 'imported', 'skipped');

-- CreateEnum
CREATE TYPE "import_resolution_status" AS ENUM ('unresolved', 'resolved', 'ignored');

-- CreateTable
CREATE TABLE "companies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "normalized_name" VARCHAR(255) NOT NULL,
    "legal_name" VARCHAR(255),
    "domain" VARCHAR(255),
    "normalized_domain" VARCHAR(255),
    "website" TEXT,
    "industry" VARCHAR(150),
    "company_size" VARCHAR(100),
    "employee_count" INTEGER,
    "headquarters" VARCHAR(255),
    "country" CHAR(2),
    "city" VARCHAR(150),
    "phone" VARCHAR(50),
    "normalized_phone" VARCHAR(50),
    "linkedin_url" TEXT,
    "normalized_linkedin_url" TEXT,
    "description" TEXT,
    "source" "lead_source" NOT NULL DEFAULT 'manual',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contacts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID,
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "first_name" VARCHAR(150) NOT NULL,
    "last_name" VARCHAR(150),
    "full_name" VARCHAR(301) NOT NULL,
    "job_title" VARCHAR(200),
    "email" VARCHAR(320),
    "normalized_email" VARCHAR(320),
    "phone" VARCHAR(50),
    "normalized_phone" VARCHAR(50),
    "linkedin_url" TEXT,
    "normalized_linkedin_url" TEXT,
    "timezone" VARCHAR(100),
    "language" VARCHAR(35),
    "status" "contact_status" NOT NULL DEFAULT 'active',
    "source" "lead_source" NOT NULL DEFAULT 'manual',
    "notes" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tags" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "normalized_name" VARCHAR(100) NOT NULL,
    "color" VARCHAR(7),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_tags" (
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "tag_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "company_tags_pkey" PRIMARY KEY ("company_id","tag_id")
);

-- CreateTable
CREATE TABLE "contact_tags" (
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "tag_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_tags_pkey" PRIMARY KEY ("contact_id","tag_id")
);

-- CreateTable
CREATE TABLE "custom_fields" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "entity_type" "lead_entity_type" NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "type" "custom_field_type" NOT NULL,
    "options" JSONB NOT NULL DEFAULT '[]',
    "is_required" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "custom_fields_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_custom_values" (
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "custom_field_id" UUID NOT NULL,
    "value" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "company_custom_values_pkey" PRIMARY KEY ("company_id","custom_field_id")
);

-- CreateTable
CREATE TABLE "contact_custom_values" (
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "custom_field_id" UUID NOT NULL,
    "value" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "contact_custom_values_pkey" PRIMARY KEY ("contact_id","custom_field_id")
);

-- CreateTable
CREATE TABLE "lead_lists" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "normalized_name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "lead_lists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_list_members" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "lead_list_id" UUID NOT NULL,
    "entity_type" "lead_entity_type" NOT NULL,
    "company_id" UUID,
    "contact_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_list_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_notes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "entity_type" "lead_entity_type" NOT NULL,
    "company_id" UUID,
    "contact_id" UUID,
    "author_user_id" UUID,
    "body" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "lead_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_jobs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "created_by_user_id" UUID,
    "source_type" "import_source_type" NOT NULL,
    "source_name" VARCHAR(255) NOT NULL,
    "source_metadata" JSONB NOT NULL DEFAULT '{}',
    "column_mapping" JSONB NOT NULL DEFAULT '{}',
    "status" "import_status" NOT NULL DEFAULT 'pending',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "rows_processed" INTEGER NOT NULL DEFAULT 0,
    "rows_imported" INTEGER NOT NULL DEFAULT 0,
    "rows_failed" INTEGER NOT NULL DEFAULT 0,
    "duplicate_count" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "error_report" JSONB,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_rows" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "import_job_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "row_number" INTEGER NOT NULL,
    "original_data" JSONB NOT NULL,
    "normalized_data" JSONB NOT NULL,
    "validation_errors" JSONB NOT NULL DEFAULT '[]',
    "duplicate_matches" JSONB NOT NULL DEFAULT '[]',
    "status" "import_row_status" NOT NULL,
    "imported_company_id" UUID,
    "imported_contact_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_rows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_errors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "import_job_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "row_number" INTEGER NOT NULL,
    "original_data" JSONB NOT NULL,
    "validation_errors" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "resolution_status" "import_resolution_status" NOT NULL DEFAULT 'unresolved',
    "resolution_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "import_errors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "column_mappings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "normalized_name" VARCHAR(150) NOT NULL,
    "source_type" "import_source_type" NOT NULL,
    "mapping" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "column_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "duplicate_rule_sets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "entity_type" "lead_entity_type" NOT NULL,
    "rules" JSONB NOT NULL,
    "threshold" DECIMAL(4,3) NOT NULL DEFAULT 0.8,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "duplicate_rule_sets_pkey" PRIMARY KEY ("id")
);

-- Domain invariants that cannot be expressed by Prisma's schema language.
ALTER TABLE "companies"
    ADD CONSTRAINT "ck_companies_employee_count" CHECK ("employee_count" IS NULL OR "employee_count" >= 0),
    ADD CONSTRAINT "ck_companies_country" CHECK ("country" IS NULL OR "country" ~ '^[A-Z]{2}$'),
    ADD CONSTRAINT "ck_companies_version" CHECK ("version" > 0);

ALTER TABLE "contacts"
    ADD CONSTRAINT "ck_contacts_version" CHECK ("version" > 0);

ALTER TABLE "tags"
    ADD CONSTRAINT "ck_tags_color" CHECK ("color" IS NULL OR "color" ~ '^#[0-9A-Fa-f]{6}$'),
    ADD CONSTRAINT "ck_tags_version" CHECK ("version" > 0);

ALTER TABLE "custom_fields"
    ADD CONSTRAINT "ck_custom_fields_options" CHECK (jsonb_typeof("options") = 'array'),
    ADD CONSTRAINT "ck_custom_fields_position" CHECK ("position" >= 0),
    ADD CONSTRAINT "ck_custom_fields_select_options" CHECK ("type" = 'select' OR "options" = '[]'::jsonb),
    ADD CONSTRAINT "ck_custom_fields_version" CHECK ("version" > 0);

ALTER TABLE "lead_list_members"
    ADD CONSTRAINT "ck_lead_list_members_target" CHECK (
        ("entity_type" = 'company' AND "company_id" IS NOT NULL AND "contact_id" IS NULL)
        OR
        ("entity_type" = 'contact' AND "contact_id" IS NOT NULL AND "company_id" IS NULL)
    );

ALTER TABLE "lead_notes"
    ADD CONSTRAINT "ck_lead_notes_target" CHECK (
        ("entity_type" = 'company' AND "company_id" IS NOT NULL AND "contact_id" IS NULL)
        OR
        ("entity_type" = 'contact' AND "contact_id" IS NOT NULL AND "company_id" IS NULL)
    ),
    ADD CONSTRAINT "ck_lead_notes_body" CHECK (length(btrim("body")) > 0),
    ADD CONSTRAINT "ck_lead_notes_version" CHECK ("version" > 0);

ALTER TABLE "import_jobs"
    ADD CONSTRAINT "ck_import_jobs_progress" CHECK ("progress" BETWEEN 0 AND 100),
    ADD CONSTRAINT "ck_import_jobs_counts" CHECK (
        "total_rows" >= 0 AND "rows_processed" >= 0 AND "rows_imported" >= 0
        AND "rows_failed" >= 0 AND "duplicate_count" >= 0
    ),
    ADD CONSTRAINT "ck_import_jobs_version" CHECK ("version" > 0);

ALTER TABLE "import_rows"
    ADD CONSTRAINT "ck_import_rows_row_number" CHECK ("row_number" > 0),
    ADD CONSTRAINT "ck_import_rows_import_target" CHECK (
        NOT ("imported_company_id" IS NOT NULL AND "imported_contact_id" IS NOT NULL)
    );

ALTER TABLE "import_errors"
    ADD CONSTRAINT "ck_import_errors_row_number" CHECK ("row_number" > 0);

ALTER TABLE "duplicate_rule_sets"
    ADD CONSTRAINT "ck_duplicate_rule_sets_rules" CHECK (jsonb_typeof("rules") = 'array'),
    ADD CONSTRAINT "ck_duplicate_rule_sets_threshold" CHECK ("threshold" > 0 AND "threshold" <= 1),
    ADD CONSTRAINT "ck_duplicate_rule_sets_version" CHECK ("version" > 0);

-- CreateIndex
CREATE INDEX "idx_companies_tenant_deleted_created" ON "companies"("organization_id", "workspace_id", "deleted_at", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_companies_tenant_domain" ON "companies"("organization_id", "workspace_id", "normalized_domain");

-- CreateIndex
CREATE INDEX "idx_companies_tenant_name" ON "companies"("organization_id", "workspace_id", "normalized_name");

-- CreateIndex
CREATE INDEX "idx_companies_tenant_linkedin" ON "companies"("organization_id", "workspace_id", "normalized_linkedin_url");

-- CreateIndex
CREATE INDEX "idx_companies_tenant_phone" ON "companies"("organization_id", "workspace_id", "normalized_phone");

-- CreateIndex
CREATE UNIQUE INDEX "uq_companies_id_tenant" ON "companies"("id", "organization_id", "workspace_id");

CREATE INDEX "idx_companies_name_trigram" ON "companies"
USING GIN ("normalized_name" gin_trgm_ops)
WHERE "deleted_at" IS NULL;

CREATE INDEX "idx_companies_search" ON "companies"
USING GIN (
    to_tsvector(
        'simple',
        coalesce("name", '') || ' ' ||
        coalesce("legal_name", '') || ' ' ||
        coalesce("domain", '') || ' ' ||
        coalesce("industry", '') || ' ' ||
        coalesce("city", '') || ' ' ||
        coalesce("country", '')
    )
)
WHERE "deleted_at" IS NULL;

-- CreateIndex
CREATE INDEX "idx_contacts_tenant_deleted_created" ON "contacts"("organization_id", "workspace_id", "deleted_at", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_contacts_tenant_company" ON "contacts"("organization_id", "workspace_id", "company_id", "deleted_at");

-- CreateIndex
CREATE INDEX "idx_contacts_tenant_email" ON "contacts"("organization_id", "workspace_id", "normalized_email");

-- CreateIndex
CREATE INDEX "idx_contacts_tenant_linkedin" ON "contacts"("organization_id", "workspace_id", "normalized_linkedin_url");

-- CreateIndex
CREATE INDEX "idx_contacts_tenant_phone" ON "contacts"("organization_id", "workspace_id", "normalized_phone");

-- CreateIndex
CREATE INDEX "idx_contacts_tenant_status" ON "contacts"("organization_id", "workspace_id", "status", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_contacts_id_tenant" ON "contacts"("id", "organization_id", "workspace_id");

CREATE INDEX "idx_contacts_name_trigram" ON "contacts"
USING GIN ("full_name" gin_trgm_ops)
WHERE "deleted_at" IS NULL;

CREATE INDEX "idx_contacts_search" ON "contacts"
USING GIN (
    to_tsvector(
        'simple',
        coalesce("full_name", '') || ' ' ||
        coalesce("email", '') || ' ' ||
        coalesce("job_title", '') || ' ' ||
        coalesce("phone", '')
    )
)
WHERE "deleted_at" IS NULL;

-- CreateIndex
CREATE INDEX "idx_tags_tenant_deleted_name" ON "tags"("organization_id", "workspace_id", "deleted_at", "name");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tags_id_tenant" ON "tags"("id", "organization_id", "workspace_id");

CREATE UNIQUE INDEX "uq_tags_active_name" ON "tags"("organization_id", "workspace_id", "normalized_name")
WHERE "deleted_at" IS NULL;

-- CreateIndex
CREATE INDEX "idx_company_tags_tenant_tag" ON "company_tags"("organization_id", "workspace_id", "tag_id");

-- CreateIndex
CREATE INDEX "idx_contact_tags_tenant_tag" ON "contact_tags"("organization_id", "workspace_id", "tag_id");

-- CreateIndex
CREATE INDEX "idx_custom_fields_tenant_entity" ON "custom_fields"("organization_id", "workspace_id", "entity_type", "deleted_at", "position");

-- CreateIndex
CREATE UNIQUE INDEX "uq_custom_fields_id_tenant" ON "custom_fields"("id", "organization_id", "workspace_id");

CREATE UNIQUE INDEX "uq_custom_fields_active_key" ON "custom_fields"("organization_id", "workspace_id", "entity_type", "key")
WHERE "deleted_at" IS NULL;

-- CreateIndex
CREATE INDEX "idx_company_custom_values_tenant_field" ON "company_custom_values"("organization_id", "workspace_id", "custom_field_id");

-- CreateIndex
CREATE INDEX "idx_contact_custom_values_tenant_field" ON "contact_custom_values"("organization_id", "workspace_id", "custom_field_id");

-- CreateIndex
CREATE INDEX "idx_lead_lists_tenant_deleted_name" ON "lead_lists"("organization_id", "workspace_id", "deleted_at", "name");

-- CreateIndex
CREATE UNIQUE INDEX "uq_lead_lists_id_tenant" ON "lead_lists"("id", "organization_id", "workspace_id");

CREATE UNIQUE INDEX "uq_lead_lists_active_name" ON "lead_lists"("organization_id", "workspace_id", "normalized_name")
WHERE "deleted_at" IS NULL;

-- CreateIndex
CREATE INDEX "idx_lead_list_members_tenant_list" ON "lead_list_members"("organization_id", "workspace_id", "lead_list_id");

-- CreateIndex
CREATE INDEX "idx_lead_list_members_company" ON "lead_list_members"("company_id");

-- CreateIndex
CREATE INDEX "idx_lead_list_members_contact" ON "lead_list_members"("contact_id");

CREATE UNIQUE INDEX "uq_lead_list_members_company" ON "lead_list_members"("lead_list_id", "company_id")
WHERE "company_id" IS NOT NULL;

CREATE UNIQUE INDEX "uq_lead_list_members_contact" ON "lead_list_members"("lead_list_id", "contact_id")
WHERE "contact_id" IS NOT NULL;

-- CreateIndex
CREATE INDEX "idx_lead_notes_company" ON "lead_notes"("organization_id", "workspace_id", "company_id", "deleted_at", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_lead_notes_contact" ON "lead_notes"("organization_id", "workspace_id", "contact_id", "deleted_at", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_import_jobs_tenant_created" ON "import_jobs"("organization_id", "workspace_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_import_jobs_tenant_status" ON "import_jobs"("organization_id", "workspace_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_import_jobs_id_tenant" ON "import_jobs"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE INDEX "idx_import_rows_tenant_job_status" ON "import_rows"("organization_id", "workspace_id", "import_job_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_import_rows_job_row" ON "import_rows"("import_job_id", "row_number");

-- CreateIndex
CREATE INDEX "idx_import_errors_tenant_job_row" ON "import_errors"("organization_id", "workspace_id", "import_job_id", "row_number");

-- CreateIndex
CREATE INDEX "idx_import_errors_job_resolution" ON "import_errors"("import_job_id", "resolution_status");

-- CreateIndex
CREATE INDEX "idx_column_mappings_tenant_source" ON "column_mappings"("organization_id", "workspace_id", "source_type", "deleted_at");

CREATE UNIQUE INDEX "uq_column_mappings_active_name" ON "column_mappings"("organization_id", "workspace_id", "source_type", "normalized_name")
WHERE "deleted_at" IS NULL;

-- CreateIndex
CREATE INDEX "idx_duplicate_rule_sets_tenant_entity" ON "duplicate_rule_sets"("organization_id", "workspace_id", "entity_type", "deleted_at");

CREATE UNIQUE INDEX "uq_duplicate_rule_sets_default" ON "duplicate_rule_sets"("organization_id", "workspace_id", "entity_type")
WHERE "deleted_at" IS NULL AND "is_default" = true;

-- Extend existing system-role grants without replacing custom permissions.
UPDATE "roles"
SET "permissions" = ARRAY(
    SELECT DISTINCT permission
    FROM unnest(
        "permissions" || ARRAY[
            'leads.read',
            'leads.manage',
            'imports.manage',
            'custom_fields.manage'
        ]::TEXT[]
    ) AS permission
)
WHERE "key" IN ('owner', 'admin', 'manager') AND "deleted_at" IS NULL;

UPDATE "roles"
SET "permissions" = ARRAY(
    SELECT DISTINCT permission
    FROM unnest("permissions" || ARRAY['leads.read']::TEXT[]) AS permission
)
WHERE "key" = 'member' AND "deleted_at" IS NULL;

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "fk_companies_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "fk_companies_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "fk_contacts_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "fk_contacts_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "fk_contacts_company" FOREIGN KEY ("company_id", "organization_id", "workspace_id") REFERENCES "companies"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tags" ADD CONSTRAINT "fk_tags_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tags" ADD CONSTRAINT "fk_tags_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_tags" ADD CONSTRAINT "fk_company_tags_company" FOREIGN KEY ("company_id", "organization_id", "workspace_id") REFERENCES "companies"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_tags" ADD CONSTRAINT "fk_company_tags_tag" FOREIGN KEY ("tag_id", "organization_id", "workspace_id") REFERENCES "tags"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_tags" ADD CONSTRAINT "fk_contact_tags_contact" FOREIGN KEY ("contact_id", "organization_id", "workspace_id") REFERENCES "contacts"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_tags" ADD CONSTRAINT "fk_contact_tags_tag" FOREIGN KEY ("tag_id", "organization_id", "workspace_id") REFERENCES "tags"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_fields" ADD CONSTRAINT "fk_custom_fields_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_fields" ADD CONSTRAINT "fk_custom_fields_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_custom_values" ADD CONSTRAINT "fk_company_custom_values_company" FOREIGN KEY ("company_id", "organization_id", "workspace_id") REFERENCES "companies"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_custom_values" ADD CONSTRAINT "fk_company_custom_values_field" FOREIGN KEY ("custom_field_id", "organization_id", "workspace_id") REFERENCES "custom_fields"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_custom_values" ADD CONSTRAINT "fk_contact_custom_values_contact" FOREIGN KEY ("contact_id", "organization_id", "workspace_id") REFERENCES "contacts"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_custom_values" ADD CONSTRAINT "fk_contact_custom_values_field" FOREIGN KEY ("custom_field_id", "organization_id", "workspace_id") REFERENCES "custom_fields"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_lists" ADD CONSTRAINT "fk_lead_lists_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_lists" ADD CONSTRAINT "fk_lead_lists_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_list_members" ADD CONSTRAINT "fk_lead_list_members_list" FOREIGN KEY ("lead_list_id", "organization_id", "workspace_id") REFERENCES "lead_lists"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_list_members" ADD CONSTRAINT "fk_lead_list_members_company" FOREIGN KEY ("company_id", "organization_id", "workspace_id") REFERENCES "companies"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_list_members" ADD CONSTRAINT "fk_lead_list_members_contact" FOREIGN KEY ("contact_id", "organization_id", "workspace_id") REFERENCES "contacts"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_notes" ADD CONSTRAINT "fk_lead_notes_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_notes" ADD CONSTRAINT "fk_lead_notes_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_notes" ADD CONSTRAINT "fk_lead_notes_company" FOREIGN KEY ("company_id", "organization_id", "workspace_id") REFERENCES "companies"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_notes" ADD CONSTRAINT "fk_lead_notes_contact" FOREIGN KEY ("contact_id", "organization_id", "workspace_id") REFERENCES "contacts"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_notes" ADD CONSTRAINT "fk_lead_notes_author" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "fk_import_jobs_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "fk_import_jobs_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "fk_import_jobs_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_rows" ADD CONSTRAINT "fk_import_rows_job" FOREIGN KEY ("import_job_id", "organization_id", "workspace_id") REFERENCES "import_jobs"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_rows" ADD CONSTRAINT "fk_import_rows_company" FOREIGN KEY ("imported_company_id", "organization_id", "workspace_id") REFERENCES "companies"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_rows" ADD CONSTRAINT "fk_import_rows_contact" FOREIGN KEY ("imported_contact_id", "organization_id", "workspace_id") REFERENCES "contacts"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_errors" ADD CONSTRAINT "fk_import_errors_job" FOREIGN KEY ("import_job_id", "organization_id", "workspace_id") REFERENCES "import_jobs"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "column_mappings" ADD CONSTRAINT "fk_column_mappings_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "column_mappings" ADD CONSTRAINT "fk_column_mappings_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duplicate_rule_sets" ADD CONSTRAINT "fk_duplicate_rule_sets_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duplicate_rule_sets" ADD CONSTRAINT "fk_duplicate_rule_sets_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
