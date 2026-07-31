/*
  Warnings:

  - A unique constraint covering the columns `[id,company_id,contact_id,organization_id,workspace_id]` on the table `ai_artifacts` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "ai_artifact_review_decision" AS ENUM ('approved', 'rejected');

-- CreateEnum
CREATE TYPE "email_draft_status" AS ENUM ('draft', 'in_review', 'approved', 'rejected', 'archived');

-- CreateEnum
CREATE TYPE "email_draft_artifact_role" AS ENUM ('plan', 'subject', 'opening', 'email', 'cta', 'verification', 'deliverability', 'quality');

-- CreateEnum
CREATE TYPE "email_draft_lifecycle_action" AS ENUM ('generated', 'submitted_for_review', 'approved', 'rejected', 'regenerated', 'archived');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ai_artifact_type" ADD VALUE 'email_plan';
ALTER TYPE "ai_artifact_type" ADD VALUE 'subject_lines';
ALTER TYPE "ai_artifact_type" ADD VALUE 'opening_lines';
ALTER TYPE "ai_artifact_type" ADD VALUE 'email_body';
ALTER TYPE "ai_artifact_type" ADD VALUE 'cta_options';
ALTER TYPE "ai_artifact_type" ADD VALUE 'fact_verification';
ALTER TYPE "ai_artifact_type" ADD VALUE 'deliverability_review';
ALTER TYPE "ai_artifact_type" ADD VALUE 'quality_review';

-- CreateTable
CREATE TABLE "ai_artifact_reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "artifact_id" UUID NOT NULL,
    "reviewer_user_id" UUID,
    "decision" "ai_artifact_review_decision" NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_artifact_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_drafts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "strategy_artifact_id" UUID NOT NULL,
    "created_by_user_id" UUID,
    "status" "email_draft_status" NOT NULL DEFAULT 'draft',
    "current_version_number" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "email_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_draft_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "draft_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "selected_subject_rank" INTEGER NOT NULL DEFAULT 1,
    "selected_opening_rank" INTEGER NOT NULL DEFAULT 1,
    "selected_cta_rank" INTEGER NOT NULL DEFAULT 1,
    "prompt_tokens" INTEGER NOT NULL DEFAULT 0,
    "cached_input_tokens" INTEGER NOT NULL DEFAULT 0,
    "completion_tokens" INTEGER NOT NULL DEFAULT 0,
    "reasoning_tokens" INTEGER NOT NULL DEFAULT 0,
    "total_tokens" INTEGER NOT NULL DEFAULT 0,
    "estimated_cost" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "total_latency_ms" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_draft_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_draft_version_artifacts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "draft_version_id" UUID NOT NULL,
    "artifact_id" UUID NOT NULL,
    "role" "email_draft_artifact_role" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_draft_version_artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_draft_version_evidence" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "draft_version_id" UUID NOT NULL,
    "evidence_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_draft_version_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_draft_version_prompts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "draft_version_id" UUID NOT NULL,
    "prompt_version_id" UUID NOT NULL,
    "agent_name" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_draft_version_prompts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_draft_lifecycle_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "draft_id" UUID NOT NULL,
    "draft_version_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "action" "email_draft_lifecycle_action" NOT NULL,
    "from_status" "email_draft_status",
    "to_status" "email_draft_status" NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_draft_lifecycle_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_ai_artifact_reviews_tenant_artifact_created" ON "ai_artifact_reviews"("organization_id", "workspace_id", "artifact_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_artifact_reviews_id_tenant" ON "ai_artifact_reviews"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE INDEX "idx_email_drafts_tenant_status_updated" ON "email_drafts"("organization_id", "workspace_id", "status", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "idx_email_drafts_tenant_company_contact" ON "email_drafts"("organization_id", "workspace_id", "company_id", "contact_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_email_drafts_tenant_strategy" ON "email_drafts"("organization_id", "workspace_id", "strategy_artifact_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_email_drafts_id_tenant" ON "email_drafts"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE INDEX "idx_email_draft_versions_tenant_draft_number" ON "email_draft_versions"("organization_id", "workspace_id", "draft_id", "version_number" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_email_draft_versions_id_tenant" ON "email_draft_versions"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_email_draft_versions_draft_number" ON "email_draft_versions"("draft_id", "version_number");

-- CreateIndex
CREATE INDEX "idx_email_draft_version_artifacts_tenant_artifact" ON "email_draft_version_artifacts"("organization_id", "workspace_id", "artifact_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_email_draft_version_artifacts_id_tenant" ON "email_draft_version_artifacts"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_email_draft_version_artifacts_version_role" ON "email_draft_version_artifacts"("draft_version_id", "role");

-- CreateIndex
CREATE UNIQUE INDEX "uq_email_draft_version_artifacts_version_artifact" ON "email_draft_version_artifacts"("draft_version_id", "artifact_id");

-- CreateIndex
CREATE INDEX "idx_email_draft_version_evidence_tenant_evidence" ON "email_draft_version_evidence"("organization_id", "workspace_id", "evidence_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_email_draft_version_evidence_id_tenant" ON "email_draft_version_evidence"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_email_draft_version_evidence_version_evidence" ON "email_draft_version_evidence"("draft_version_id", "evidence_id");

-- CreateIndex
CREATE INDEX "idx_email_draft_version_prompts_tenant_prompt" ON "email_draft_version_prompts"("organization_id", "workspace_id", "prompt_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_email_draft_version_prompts_id_tenant" ON "email_draft_version_prompts"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_email_draft_version_prompts_version_agent" ON "email_draft_version_prompts"("draft_version_id", "agent_name");

-- CreateIndex
CREATE INDEX "idx_email_draft_lifecycle_events_tenant_draft" ON "email_draft_lifecycle_events"("organization_id", "workspace_id", "draft_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_email_draft_lifecycle_events_id_tenant" ON "email_draft_lifecycle_events"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_artifacts_id_company_contact_tenant" ON "ai_artifacts"("id", "company_id", "contact_id", "organization_id", "workspace_id");

-- AddForeignKey
ALTER TABLE "ai_artifact_reviews" ADD CONSTRAINT "fk_ai_artifact_reviews_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifact_reviews" ADD CONSTRAINT "fk_ai_artifact_reviews_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifact_reviews" ADD CONSTRAINT "fk_ai_artifact_reviews_artifact" FOREIGN KEY ("artifact_id", "organization_id", "workspace_id") REFERENCES "ai_artifacts"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifact_reviews" ADD CONSTRAINT "fk_ai_artifact_reviews_reviewer" FOREIGN KEY ("reviewer_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_drafts" ADD CONSTRAINT "fk_email_drafts_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_drafts" ADD CONSTRAINT "fk_email_drafts_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_drafts" ADD CONSTRAINT "fk_email_drafts_company" FOREIGN KEY ("company_id", "organization_id", "workspace_id") REFERENCES "companies"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_drafts" ADD CONSTRAINT "fk_email_drafts_contact" FOREIGN KEY ("contact_id", "company_id", "organization_id", "workspace_id") REFERENCES "contacts"("id", "company_id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_drafts" ADD CONSTRAINT "fk_email_drafts_strategy_artifact" FOREIGN KEY ("strategy_artifact_id", "company_id", "contact_id", "organization_id", "workspace_id") REFERENCES "ai_artifacts"("id", "company_id", "contact_id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_drafts" ADD CONSTRAINT "fk_email_drafts_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_versions" ADD CONSTRAINT "fk_email_draft_versions_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_versions" ADD CONSTRAINT "fk_email_draft_versions_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_versions" ADD CONSTRAINT "fk_email_draft_versions_draft" FOREIGN KEY ("draft_id", "organization_id", "workspace_id") REFERENCES "email_drafts"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_version_artifacts" ADD CONSTRAINT "fk_email_draft_version_artifacts_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_version_artifacts" ADD CONSTRAINT "fk_email_draft_version_artifacts_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_version_artifacts" ADD CONSTRAINT "fk_email_draft_version_artifacts_version" FOREIGN KEY ("draft_version_id", "organization_id", "workspace_id") REFERENCES "email_draft_versions"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_version_artifacts" ADD CONSTRAINT "fk_email_draft_version_artifacts_artifact" FOREIGN KEY ("artifact_id", "organization_id", "workspace_id") REFERENCES "ai_artifacts"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_version_evidence" ADD CONSTRAINT "fk_email_draft_version_evidence_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_version_evidence" ADD CONSTRAINT "fk_email_draft_version_evidence_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_version_evidence" ADD CONSTRAINT "fk_email_draft_version_evidence_version" FOREIGN KEY ("draft_version_id", "organization_id", "workspace_id") REFERENCES "email_draft_versions"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_version_evidence" ADD CONSTRAINT "fk_email_draft_version_evidence_research" FOREIGN KEY ("evidence_id", "organization_id", "workspace_id") REFERENCES "research_evidence"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_version_prompts" ADD CONSTRAINT "fk_email_draft_version_prompts_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_version_prompts" ADD CONSTRAINT "fk_email_draft_version_prompts_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_version_prompts" ADD CONSTRAINT "fk_email_draft_version_prompts_version" FOREIGN KEY ("draft_version_id", "organization_id", "workspace_id") REFERENCES "email_draft_versions"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_version_prompts" ADD CONSTRAINT "fk_email_draft_version_prompts_prompt" FOREIGN KEY ("prompt_version_id", "organization_id", "workspace_id") REFERENCES "ai_prompt_versions"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_lifecycle_events" ADD CONSTRAINT "fk_email_draft_lifecycle_events_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_lifecycle_events" ADD CONSTRAINT "fk_email_draft_lifecycle_events_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_lifecycle_events" ADD CONSTRAINT "fk_email_draft_lifecycle_events_draft" FOREIGN KEY ("draft_id", "organization_id", "workspace_id") REFERENCES "email_drafts"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_lifecycle_events" ADD CONSTRAINT "fk_email_draft_lifecycle_events_version" FOREIGN KEY ("draft_version_id", "organization_id", "workspace_id") REFERENCES "email_draft_versions"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_draft_lifecycle_events" ADD CONSTRAINT "fk_email_draft_lifecycle_events_actor" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Draft projections are mutable, but their counters must remain valid.
ALTER TABLE "email_drafts"
  ADD CONSTRAINT "ck_email_drafts_current_version_positive" CHECK ("current_version_number" > 0),
  ADD CONSTRAINT "ck_email_drafts_version_positive" CHECK ("version" > 0);

-- Version accounting and selections are immutable snapshots with optimistic defaults.
ALTER TABLE "email_draft_versions"
  ADD CONSTRAINT "ck_email_draft_versions_version_positive" CHECK ("version_number" > 0),
  ADD CONSTRAINT "ck_email_draft_versions_selected_ranks_positive" CHECK (
    "selected_subject_rank" > 0
    AND "selected_opening_rank" > 0
    AND "selected_cta_rank" > 0
  ),
  ADD CONSTRAINT "ck_email_draft_versions_token_counts_nonnegative" CHECK (
    "prompt_tokens" >= 0
    AND "cached_input_tokens" >= 0
    AND "completion_tokens" >= 0
    AND "reasoning_tokens" >= 0
    AND "total_tokens" >= 0
  ),
  ADD CONSTRAINT "ck_email_draft_versions_cost_nonnegative" CHECK ("estimated_cost" >= 0),
  ADD CONSTRAINT "ck_email_draft_versions_latency_nonnegative" CHECK ("total_latency_ms" >= 0);

-- Reviews, generated versions, lineage, and lifecycle history are append-only.
CREATE TRIGGER "trg_ai_artifact_reviews_immutable"
BEFORE UPDATE ON "ai_artifact_reviews"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

CREATE TRIGGER "trg_email_draft_versions_immutable"
BEFORE UPDATE ON "email_draft_versions"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

CREATE TRIGGER "trg_email_draft_version_artifacts_immutable"
BEFORE UPDATE ON "email_draft_version_artifacts"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

CREATE TRIGGER "trg_email_draft_version_evidence_immutable"
BEFORE UPDATE ON "email_draft_version_evidence"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

CREATE TRIGGER "trg_email_draft_version_prompts_immutable"
BEFORE UPDATE ON "email_draft_version_prompts"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

CREATE TRIGGER "trg_email_draft_lifecycle_events_immutable"
BEFORE UPDATE ON "email_draft_lifecycle_events"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

-- Synchronize Phase 9 permissions into existing system-role templates.
UPDATE "roles"
SET "permissions" = ARRAY(
  SELECT DISTINCT permission
  FROM unnest(
    "permissions" || ARRAY[
      'email_drafts.read',
      'email_drafts.generate',
      'email_drafts.review'
    ]::TEXT[]
  ) AS permission
)
WHERE "is_system" = true AND "key" IN ('owner', 'admin', 'manager');

UPDATE "roles"
SET "permissions" = ARRAY(
  SELECT DISTINCT permission
  FROM unnest("permissions" || ARRAY['email_drafts.read']::TEXT[]) AS permission
)
WHERE "is_system" = true AND "key" = 'member';
