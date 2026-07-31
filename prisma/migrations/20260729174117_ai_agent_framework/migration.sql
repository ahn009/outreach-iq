-- CreateEnum
CREATE TYPE "ai_provider" AS ENUM ('openai', 'anthropic', 'gemini', 'openrouter', 'local');

-- CreateEnum
CREATE TYPE "ai_reasoning_effort" AS ENUM ('none', 'low', 'medium', 'high', 'xhigh', 'max');

-- CreateEnum
CREATE TYPE "ai_execution_status" AS ENUM ('pending', 'running', 'retrying', 'succeeded', 'succeeded_with_fallback', 'validation_failed', 'failed', 'cancelling', 'cancelled', 'timed_out');

-- CreateEnum
CREATE TYPE "ai_execution_event_type" AS ENUM ('started', 'dependency_started', 'model_selected', 'provider_requested', 'provider_completed', 'retry_scheduled', 'validation_failed', 'cancellation_requested', 'cancelled', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "ai_approval_status" AS ENUM ('not_required', 'pending', 'approved', 'changes_requested', 'rejected');

-- CreateTable
CREATE TABLE "ai_prompts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "ai_prompts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_prompt_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "prompt_id" UUID NOT NULL,
    "created_by_user_id" UUID,
    "version_tag" VARCHAR(80) NOT NULL,
    "content" TEXT NOT NULL,
    "content_hash" CHAR(64) NOT NULL,
    "variables" JSONB NOT NULL DEFAULT '[]',
    "output_schema" JSONB NOT NULL DEFAULT '{}',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_prompt_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_model_routes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "route_key" VARCHAR(100) NOT NULL,
    "agent_name" VARCHAR(100) NOT NULL,
    "provider" "ai_provider" NOT NULL,
    "model" VARCHAR(160) NOT NULL,
    "reasoning_effort" "ai_reasoning_effort" NOT NULL DEFAULT 'low',
    "max_output_tokens" INTEGER NOT NULL DEFAULT 2048,
    "input_cost_per_million" DECIMAL(14,6) NOT NULL,
    "cached_input_cost_per_million" DECIMAL(14,6) NOT NULL DEFAULT 0,
    "output_cost_per_million" DECIMAL(14,6) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "ai_model_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_executions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "requested_by_user_id" UUID,
    "prompt_version_id" UUID,
    "parent_execution_id" UUID,
    "root_execution_id" UUID,
    "correlation_id" UUID NOT NULL,
    "agent_name" VARCHAR(100) NOT NULL,
    "agent_version" VARCHAR(80) NOT NULL,
    "status" "ai_execution_status" NOT NULL DEFAULT 'pending',
    "provider" "ai_provider",
    "model" VARCHAR(160),
    "model_route_key" VARCHAR(100),
    "input_hash" CHAR(64) NOT NULL,
    "output" JSONB,
    "error_code" VARCHAR(100),
    "error_message" TEXT,
    "approval_status" "ai_approval_status" NOT NULL DEFAULT 'not_required',
    "timeout_ms" INTEGER NOT NULL,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "prompt_tokens" INTEGER NOT NULL DEFAULT 0,
    "cached_input_tokens" INTEGER NOT NULL DEFAULT 0,
    "completion_tokens" INTEGER NOT NULL DEFAULT 0,
    "reasoning_tokens" INTEGER NOT NULL DEFAULT 0,
    "total_tokens" INTEGER NOT NULL DEFAULT 0,
    "estimated_cost" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "pricing_snapshot" JSONB NOT NULL DEFAULT '{}',
    "latency_ms" INTEGER,
    "cancellation_requested_at" TIMESTAMPTZ(6),
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_execution_evidence" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "execution_id" UUID NOT NULL,
    "evidence_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_execution_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_execution_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "execution_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "type" "ai_execution_event_type" NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_execution_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_execution_memory" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "execution_id" UUID NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "value" JSONB NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_execution_memory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_ai_prompts_tenant_active" ON "ai_prompts"("organization_id", "workspace_id", "active", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_prompts_id_tenant" ON "ai_prompts"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_prompts_tenant_key" ON "ai_prompts"("organization_id", "workspace_id", "key");

-- CreateIndex
CREATE INDEX "idx_ai_prompt_versions_tenant_prompt" ON "ai_prompt_versions"("organization_id", "workspace_id", "prompt_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_prompt_versions_id_tenant" ON "ai_prompt_versions"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_prompt_versions_prompt_tag" ON "ai_prompt_versions"("prompt_id", "version_tag");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_prompt_versions_prompt_hash" ON "ai_prompt_versions"("prompt_id", "content_hash");

-- CreateIndex
CREATE INDEX "idx_ai_model_routes_tenant_agent" ON "ai_model_routes"("organization_id", "workspace_id", "agent_name", "enabled", "is_default", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_model_routes_id_tenant" ON "ai_model_routes"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_model_routes_tenant_key" ON "ai_model_routes"("organization_id", "workspace_id", "route_key");

-- CreateIndex
CREATE INDEX "idx_ai_executions_tenant_created" ON "ai_executions"("organization_id", "workspace_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_ai_executions_tenant_status" ON "ai_executions"("organization_id", "workspace_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_ai_executions_tenant_agent" ON "ai_executions"("organization_id", "workspace_id", "agent_name", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_ai_executions_tenant_correlation" ON "ai_executions"("organization_id", "workspace_id", "correlation_id");

-- CreateIndex
CREATE INDEX "idx_ai_executions_parent" ON "ai_executions"("parent_execution_id");

-- CreateIndex
CREATE INDEX "idx_ai_executions_root" ON "ai_executions"("root_execution_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_executions_id_tenant" ON "ai_executions"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE INDEX "idx_ai_execution_evidence_tenant_evidence" ON "ai_execution_evidence"("organization_id", "workspace_id", "evidence_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_execution_evidence_id_tenant" ON "ai_execution_evidence"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_execution_evidence_execution_evidence" ON "ai_execution_evidence"("execution_id", "evidence_id");

-- CreateIndex
CREATE INDEX "idx_ai_execution_events_tenant_execution" ON "ai_execution_events"("organization_id", "workspace_id", "execution_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_execution_events_id_tenant" ON "ai_execution_events"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_execution_events_execution_sequence" ON "ai_execution_events"("execution_id", "sequence");

-- CreateIndex
CREATE INDEX "idx_ai_execution_memory_tenant_expiry" ON "ai_execution_memory"("organization_id", "workspace_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_execution_memory_id_tenant" ON "ai_execution_memory"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ai_execution_memory_execution_key" ON "ai_execution_memory"("execution_id", "key");

-- AddForeignKey
ALTER TABLE "ai_prompts" ADD CONSTRAINT "fk_ai_prompts_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_prompts" ADD CONSTRAINT "fk_ai_prompts_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_prompt_versions" ADD CONSTRAINT "fk_ai_prompt_versions_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_prompt_versions" ADD CONSTRAINT "fk_ai_prompt_versions_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_prompt_versions" ADD CONSTRAINT "fk_ai_prompt_versions_prompt" FOREIGN KEY ("prompt_id", "organization_id", "workspace_id") REFERENCES "ai_prompts"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_prompt_versions" ADD CONSTRAINT "fk_ai_prompt_versions_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_model_routes" ADD CONSTRAINT "fk_ai_model_routes_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_model_routes" ADD CONSTRAINT "fk_ai_model_routes_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_executions" ADD CONSTRAINT "fk_ai_executions_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_executions" ADD CONSTRAINT "fk_ai_executions_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_executions" ADD CONSTRAINT "fk_ai_executions_requester" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_executions" ADD CONSTRAINT "fk_ai_executions_prompt_version" FOREIGN KEY ("prompt_version_id", "organization_id", "workspace_id") REFERENCES "ai_prompt_versions"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_executions" ADD CONSTRAINT "fk_ai_executions_parent" FOREIGN KEY ("parent_execution_id", "organization_id", "workspace_id") REFERENCES "ai_executions"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_executions" ADD CONSTRAINT "fk_ai_executions_root" FOREIGN KEY ("root_execution_id", "organization_id", "workspace_id") REFERENCES "ai_executions"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_execution_evidence" ADD CONSTRAINT "fk_ai_execution_evidence_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_execution_evidence" ADD CONSTRAINT "fk_ai_execution_evidence_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_execution_evidence" ADD CONSTRAINT "fk_ai_execution_evidence_execution" FOREIGN KEY ("execution_id", "organization_id", "workspace_id") REFERENCES "ai_executions"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_execution_evidence" ADD CONSTRAINT "fk_ai_execution_evidence_research" FOREIGN KEY ("evidence_id", "organization_id", "workspace_id") REFERENCES "research_evidence"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_execution_events" ADD CONSTRAINT "fk_ai_execution_events_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_execution_events" ADD CONSTRAINT "fk_ai_execution_events_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_execution_events" ADD CONSTRAINT "fk_ai_execution_events_execution" FOREIGN KEY ("execution_id", "organization_id", "workspace_id") REFERENCES "ai_executions"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_execution_memory" ADD CONSTRAINT "fk_ai_execution_memory_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_execution_memory" ADD CONSTRAINT "fk_ai_execution_memory_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_execution_memory" ADD CONSTRAINT "fk_ai_execution_memory_execution" FOREIGN KEY ("execution_id", "organization_id", "workspace_id") REFERENCES "ai_executions"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep operational limits and accounting values within valid ranges.
ALTER TABLE "ai_prompts"
  ADD CONSTRAINT "ck_ai_prompts_version_positive" CHECK ("version" > 0);

ALTER TABLE "ai_model_routes"
  ADD CONSTRAINT "ck_ai_model_routes_version_positive" CHECK ("version" > 0),
  ADD CONSTRAINT "ck_ai_model_routes_max_output_tokens" CHECK ("max_output_tokens" BETWEEN 1 AND 128000),
  ADD CONSTRAINT "ck_ai_model_routes_input_cost_nonnegative" CHECK ("input_cost_per_million" >= 0),
  ADD CONSTRAINT "ck_ai_model_routes_cached_input_cost_nonnegative" CHECK ("cached_input_cost_per_million" >= 0),
  ADD CONSTRAINT "ck_ai_model_routes_output_cost_nonnegative" CHECK ("output_cost_per_million" >= 0);

ALTER TABLE "ai_executions"
  ADD CONSTRAINT "ck_ai_executions_version_positive" CHECK ("version" > 0),
  ADD CONSTRAINT "ck_ai_executions_timeout_positive" CHECK ("timeout_ms" > 0),
  ADD CONSTRAINT "ck_ai_executions_retry_count_nonnegative" CHECK ("retry_count" >= 0),
  ADD CONSTRAINT "ck_ai_executions_token_counts_nonnegative" CHECK (
    "prompt_tokens" >= 0
    AND "cached_input_tokens" >= 0
    AND "completion_tokens" >= 0
    AND "reasoning_tokens" >= 0
    AND "total_tokens" >= 0
  ),
  ADD CONSTRAINT "ck_ai_executions_cost_nonnegative" CHECK ("estimated_cost" >= 0),
  ADD CONSTRAINT "ck_ai_executions_latency_nonnegative" CHECK ("latency_ms" IS NULL OR "latency_ms" >= 0);

ALTER TABLE "ai_execution_events"
  ADD CONSTRAINT "ck_ai_execution_events_sequence_positive" CHECK ("sequence" > 0),
  ADD CONSTRAINT "ck_ai_execution_events_attempt_nonnegative" CHECK ("attempt" >= 0);

-- Only one enabled default route may exist for an agent in a workspace.
CREATE UNIQUE INDEX "uq_ai_model_routes_tenant_agent_default"
ON "ai_model_routes" ("organization_id", "workspace_id", "agent_name")
WHERE "enabled" = true AND "is_default" = true AND "deleted_at" IS NULL;

-- Prompt history, evidence links, and execution logs are append-only.
CREATE FUNCTION prevent_ai_immutable_record_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'AI provenance records are immutable';
END;
$$;

CREATE TRIGGER "trg_ai_prompt_versions_immutable"
BEFORE UPDATE ON "ai_prompt_versions"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

CREATE TRIGGER "trg_ai_execution_evidence_immutable"
BEFORE UPDATE ON "ai_execution_evidence"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

CREATE TRIGGER "trg_ai_execution_events_immutable"
BEFORE UPDATE ON "ai_execution_events"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

-- Synchronize the new permissions into existing system roles.
UPDATE "roles"
SET "permissions" = ARRAY(
  SELECT DISTINCT permission
  FROM unnest("permissions" || ARRAY['ai.read', 'ai.execute', 'ai.manage']::TEXT[]) AS permission
)
WHERE "is_system" = true AND "key" IN ('owner', 'admin');

UPDATE "roles"
SET "permissions" = ARRAY(
  SELECT DISTINCT permission
  FROM unnest("permissions" || ARRAY['ai.read', 'ai.execute']::TEXT[]) AS permission
)
WHERE "is_system" = true AND "key" = 'manager';

UPDATE "roles"
SET "permissions" = ARRAY(
  SELECT DISTINCT permission
  FROM unnest("permissions" || ARRAY['ai.read']::TEXT[]) AS permission
)
WHERE "is_system" = true AND "key" = 'member';
