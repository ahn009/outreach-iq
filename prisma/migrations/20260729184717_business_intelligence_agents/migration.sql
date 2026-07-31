-- CreateEnum
CREATE TYPE "ai_artifact_type" AS ENUM ('company_profile', 'pain_point_analysis', 'opportunity_detection', 'offer_matching', 'outreach_strategy', 'contact_persona', 'communication_style');

-- CreateTable
CREATE TABLE "ai_artifacts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "contact_id" UUID,
    "execution_id" UUID NOT NULL,
    "prompt_version_id" UUID NOT NULL,
    "artifact_type" "ai_artifact_type" NOT NULL,
    "agent_name" VARCHAR(100) NOT NULL,
    "agent_version" VARCHAR(80) NOT NULL,
    "provider" "ai_provider" NOT NULL,
    "model" VARCHAR(160) NOT NULL,
    "input" JSONB NOT NULL,
    "output" JSONB NOT NULL,
    "fallback" BOOLEAN NOT NULL DEFAULT false,
    "prompt_tokens" INTEGER NOT NULL DEFAULT 0,
    "cached_input_tokens" INTEGER NOT NULL DEFAULT 0,
    "completion_tokens" INTEGER NOT NULL DEFAULT 0,
    "reasoning_tokens" INTEGER NOT NULL DEFAULT 0,
    "total_tokens" INTEGER NOT NULL DEFAULT 0,
    "estimated_cost" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "latency_ms" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_artifact_evidence" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "artifact_id" UUID NOT NULL,
    "evidence_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_artifact_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_artifact_dependencies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "artifact_id" UUID NOT NULL,
    "dependency_artifact_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_artifact_dependencies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_contacts_id_company_tenant" ON "contacts"("id", "company_id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_artifacts_execution" ON "ai_artifacts"("execution_id");

-- CreateIndex
CREATE INDEX "idx_ai_artifacts_tenant_company_type" ON "ai_artifacts"("organization_id", "workspace_id", "company_id", "artifact_type", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_ai_artifacts_tenant_contact_type" ON "ai_artifacts"("organization_id", "workspace_id", "contact_id", "artifact_type", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_artifacts_id_tenant" ON "ai_artifacts"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_artifacts_execution_tenant" ON "ai_artifacts"("execution_id", "organization_id", "workspace_id");

-- CreateIndex
CREATE INDEX "idx_ai_artifact_evidence_tenant_evidence" ON "ai_artifact_evidence"("organization_id", "workspace_id", "evidence_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_artifact_evidence_id_tenant" ON "ai_artifact_evidence"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_artifact_evidence_artifact_evidence" ON "ai_artifact_evidence"("artifact_id", "evidence_id");

-- CreateIndex
CREATE INDEX "idx_ai_artifact_dependencies_tenant_dependency" ON "ai_artifact_dependencies"("organization_id", "workspace_id", "dependency_artifact_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_artifact_dependencies_id_tenant" ON "ai_artifact_dependencies"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_artifact_dependencies_pair" ON "ai_artifact_dependencies"("artifact_id", "dependency_artifact_id");

-- AddForeignKey
ALTER TABLE "ai_artifacts" ADD CONSTRAINT "fk_ai_artifacts_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifacts" ADD CONSTRAINT "fk_ai_artifacts_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifacts" ADD CONSTRAINT "fk_ai_artifacts_company" FOREIGN KEY ("company_id", "organization_id", "workspace_id") REFERENCES "companies"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifacts" ADD CONSTRAINT "fk_ai_artifacts_contact" FOREIGN KEY ("contact_id", "company_id", "organization_id", "workspace_id") REFERENCES "contacts"("id", "company_id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifacts" ADD CONSTRAINT "fk_ai_artifacts_execution" FOREIGN KEY ("execution_id", "organization_id", "workspace_id") REFERENCES "ai_executions"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifacts" ADD CONSTRAINT "fk_ai_artifacts_prompt_version" FOREIGN KEY ("prompt_version_id", "organization_id", "workspace_id") REFERENCES "ai_prompt_versions"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifact_evidence" ADD CONSTRAINT "fk_ai_artifact_evidence_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifact_evidence" ADD CONSTRAINT "fk_ai_artifact_evidence_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifact_evidence" ADD CONSTRAINT "fk_ai_artifact_evidence_artifact" FOREIGN KEY ("artifact_id", "organization_id", "workspace_id") REFERENCES "ai_artifacts"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifact_evidence" ADD CONSTRAINT "fk_ai_artifact_evidence_research" FOREIGN KEY ("evidence_id", "organization_id", "workspace_id") REFERENCES "research_evidence"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifact_dependencies" ADD CONSTRAINT "fk_ai_artifact_dependencies_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifact_dependencies" ADD CONSTRAINT "fk_ai_artifact_dependencies_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifact_dependencies" ADD CONSTRAINT "fk_ai_artifact_dependencies_artifact" FOREIGN KEY ("artifact_id", "organization_id", "workspace_id") REFERENCES "ai_artifacts"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_artifact_dependencies" ADD CONSTRAINT "fk_ai_artifact_dependencies_dependency" FOREIGN KEY ("dependency_artifact_id", "organization_id", "workspace_id") REFERENCES "ai_artifacts"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Accounting values are snapshots and must remain internally valid.
ALTER TABLE "ai_artifacts"
  ADD CONSTRAINT "ck_ai_artifacts_token_counts_nonnegative" CHECK (
    "prompt_tokens" >= 0
    AND "cached_input_tokens" >= 0
    AND "completion_tokens" >= 0
    AND "reasoning_tokens" >= 0
    AND "total_tokens" >= 0
  ),
  ADD CONSTRAINT "ck_ai_artifacts_cost_nonnegative" CHECK ("estimated_cost" >= 0),
  ADD CONSTRAINT "ck_ai_artifacts_latency_nonnegative" CHECK ("latency_ms" IS NULL OR "latency_ms" >= 0);

ALTER TABLE "ai_artifact_dependencies"
  ADD CONSTRAINT "ck_ai_artifact_dependencies_not_self" CHECK ("artifact_id" <> "dependency_artifact_id");

-- Intelligence history and its lineage are append-only.
CREATE TRIGGER "trg_ai_artifacts_immutable"
BEFORE UPDATE ON "ai_artifacts"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

CREATE TRIGGER "trg_ai_artifact_evidence_immutable"
BEFORE UPDATE ON "ai_artifact_evidence"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

CREATE TRIGGER "trg_ai_artifact_dependencies_immutable"
BEFORE UPDATE ON "ai_artifact_dependencies"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();
