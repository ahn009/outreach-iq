-- Enable pgvector through the migration system. No vector columns are created
-- until the embedding contract is selected in a later phase.
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "organization_plan" AS ENUM ('starter', 'professional', 'enterprise');

-- CreateEnum
CREATE TYPE "membership_status" AS ENUM ('active', 'suspended');

-- CreateEnum
CREATE TYPE "audit_outcome" AS ENUM ('success', 'failure');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "logo" TEXT,
    "plan" "organization_plan" NOT NULL DEFAULT 'starter',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspaces" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "key" VARCHAR(64) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_key" VARCHAR(64) NOT NULL,
    "status" "membership_status" NOT NULL DEFAULT 'active',
    "version" INTEGER NOT NULL DEFAULT 1,
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token" VARCHAR(255) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "ip_address" VARCHAR(64),
    "user_agent" TEXT,
    "active_organization_id" UUID,
    "active_workspace_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID,
    "actor_user_id" UUID,
    "action" VARCHAR(100) NOT NULL,
    "entity_type" VARCHAR(100) NOT NULL,
    "entity_id" VARCHAR(255),
    "outcome" "audit_outcome" NOT NULL DEFAULT 'success',
    "request_id" VARCHAR(128),
    "correlation_id" VARCHAR(128),
    "ip_address" VARCHAR(64),
    "user_agent" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID,
    "key" VARCHAR(150) NOT NULL,
    "value" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- Data quality and optimistic concurrency constraints
ALTER TABLE "users"
    ADD CONSTRAINT "chk_users_email_normalized"
        CHECK ("email" = lower(btrim("email"))),
    ADD CONSTRAINT "chk_users_version_positive"
        CHECK ("version" > 0);

ALTER TABLE "organizations"
    ADD CONSTRAINT "chk_organizations_slug"
        CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    ADD CONSTRAINT "chk_organizations_metadata_object"
        CHECK (jsonb_typeof("metadata") = 'object'),
    ADD CONSTRAINT "chk_organizations_version_positive"
        CHECK ("version" > 0);

ALTER TABLE "workspaces"
    ADD CONSTRAINT "chk_workspaces_slug"
        CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    ADD CONSTRAINT "chk_workspaces_metadata_object"
        CHECK (jsonb_typeof("metadata") = 'object'),
    ADD CONSTRAINT "chk_workspaces_version_positive"
        CHECK ("version" > 0);

ALTER TABLE "roles"
    ALTER COLUMN "permissions" SET NOT NULL,
    ADD CONSTRAINT "chk_roles_key"
        CHECK ("key" ~ '^[a-z][a-z0-9_.:-]*$'),
    ADD CONSTRAINT "chk_roles_version_positive"
        CHECK ("version" > 0);

ALTER TABLE "memberships"
    ADD CONSTRAINT "chk_memberships_role_key"
        CHECK ("role_key" ~ '^[a-z][a-z0-9_.:-]*$'),
    ADD CONSTRAINT "chk_memberships_version_positive"
        CHECK ("version" > 0);

ALTER TABLE "sessions"
    ADD CONSTRAINT "chk_sessions_active_workspace_scope"
        CHECK (
            "active_workspace_id" IS NULL
            OR "active_organization_id" IS NOT NULL
        );

ALTER TABLE "audit_logs"
    ADD CONSTRAINT "chk_audit_logs_action"
        CHECK ("action" ~ '^[a-z][a-z0-9_.:-]*$'),
    ADD CONSTRAINT "chk_audit_logs_entity_type"
        CHECK ("entity_type" ~ '^[a-z][a-z0-9_.:-]*$'),
    ADD CONSTRAINT "chk_audit_logs_metadata_object"
        CHECK (jsonb_typeof("metadata") = 'object');

ALTER TABLE "settings"
    ADD CONSTRAINT "chk_settings_key"
        CHECK ("key" ~ '^[a-z][a-z0-9_.:-]*$'),
    ADD CONSTRAINT "chk_settings_version_positive"
        CHECK ("version" > 0);

-- CreateIndex
CREATE UNIQUE INDEX "uq_users_email" ON "users"("email");

-- CreateIndex
CREATE INDEX "idx_users_deleted_at" ON "users"("deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_organizations_slug" ON "organizations"("slug");

-- CreateIndex
CREATE INDEX "idx_organizations_plan_deleted" ON "organizations"("plan", "deleted_at");

-- CreateIndex
CREATE INDEX "idx_organizations_deleted_at" ON "organizations"("deleted_at");

-- CreateIndex
CREATE INDEX "idx_workspaces_organization_deleted" ON "workspaces"("organization_id", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_workspaces_organization_slug" ON "workspaces"("organization_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "uq_workspaces_id_organization" ON "workspaces"("id", "organization_id");

-- At most one non-deleted default workspace is allowed per organization.
CREATE UNIQUE INDEX "uq_workspaces_active_default"
    ON "workspaces"("organization_id")
    WHERE "is_default" = true AND "deleted_at" IS NULL;

-- CreateIndex
CREATE INDEX "idx_roles_organization_deleted" ON "roles"("organization_id", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_roles_organization_key" ON "roles"("organization_id", "key");

-- CreateIndex
CREATE INDEX "idx_memberships_user_deleted" ON "memberships"("user_id", "deleted_at");

-- CreateIndex
CREATE INDEX "idx_memberships_organization_status" ON "memberships"("organization_id", "status", "deleted_at");

-- CreateIndex
CREATE INDEX "idx_memberships_organization_role" ON "memberships"("organization_id", "role_key");

-- CreateIndex
CREATE UNIQUE INDEX "uq_memberships_organization_user" ON "memberships"("organization_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sessions_token" ON "sessions"("token");

-- CreateIndex
CREATE INDEX "idx_sessions_user_expires" ON "sessions"("user_id", "expires_at");

-- CreateIndex
CREATE INDEX "idx_sessions_expires_revoked" ON "sessions"("expires_at", "revoked_at");

-- CreateIndex
CREATE INDEX "idx_sessions_active_organization" ON "sessions"("active_organization_id");

-- CreateIndex
CREATE INDEX "idx_audit_logs_organization_created" ON "audit_logs"("organization_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_audit_logs_workspace_created" ON "audit_logs"("workspace_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_audit_logs_actor_created" ON "audit_logs"("actor_user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_audit_logs_entity" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "idx_audit_logs_correlation" ON "audit_logs"("correlation_id");

-- CreateIndex
CREATE INDEX "idx_settings_organization_deleted" ON "settings"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "idx_settings_workspace_deleted" ON "settings"("workspace_id", "deleted_at");

-- PostgreSQL treats NULL values as distinct in ordinary unique constraints.
-- Partial indexes enforce active setting uniqueness at each supported scope.
CREATE UNIQUE INDEX "uq_settings_active_organization_key"
    ON "settings"("organization_id", "key")
    WHERE "workspace_id" IS NULL AND "deleted_at" IS NULL;

CREATE UNIQUE INDEX "uq_settings_active_workspace_key"
    ON "settings"("workspace_id", "key")
    WHERE "workspace_id" IS NOT NULL AND "deleted_at" IS NULL;

-- AddForeignKey
ALTER TABLE "workspaces" ADD CONSTRAINT "fk_workspaces_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roles" ADD CONSTRAINT "fk_roles_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "fk_memberships_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "fk_memberships_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "fk_memberships_role" FOREIGN KEY ("organization_id", "role_key") REFERENCES "roles"("organization_id", "key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "fk_sessions_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "fk_sessions_active_organization" FOREIGN KEY ("active_organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "fk_sessions_active_workspace" FOREIGN KEY ("active_workspace_id", "active_organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "fk_audit_logs_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "fk_audit_logs_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "fk_audit_logs_actor" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settings" ADD CONSTRAINT "fk_settings_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settings" ADD CONSTRAINT "fk_settings_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep audit timestamps correct for writes that do not pass through Prisma.
CREATE FUNCTION "set_updated_at"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW."updated_at" = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_users_set_updated_at"
    BEFORE UPDATE ON "users"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();

CREATE TRIGGER "trg_organizations_set_updated_at"
    BEFORE UPDATE ON "organizations"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();

CREATE TRIGGER "trg_workspaces_set_updated_at"
    BEFORE UPDATE ON "workspaces"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();

CREATE TRIGGER "trg_roles_set_updated_at"
    BEFORE UPDATE ON "roles"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();

CREATE TRIGGER "trg_memberships_set_updated_at"
    BEFORE UPDATE ON "memberships"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();

CREATE TRIGGER "trg_sessions_set_updated_at"
    BEFORE UPDATE ON "sessions"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();

CREATE TRIGGER "trg_settings_set_updated_at"
    BEFORE UPDATE ON "settings"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();
