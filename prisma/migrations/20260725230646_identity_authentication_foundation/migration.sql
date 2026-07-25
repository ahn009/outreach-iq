/*
  Warnings:

  - You are about to drop the column `revoked_at` on the `sessions` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "idx_sessions_expires_revoked";

-- Better Auth represents revocation by deleting the database session. Rows
-- already marked as revoked must not become active when the custom flag is
-- removed.
DELETE FROM "sessions" WHERE "revoked_at" IS NOT NULL;

-- AlterTable
ALTER TABLE "audit_logs" ALTER COLUMN "organization_id" DROP NOT NULL;

ALTER TABLE "audit_logs"
    ADD CONSTRAINT "chk_audit_logs_workspace_scope"
        CHECK (
            "workspace_id" IS NULL
            OR "organization_id" IS NOT NULL
        );

-- Normalize Phase 3 development role templates to the Phase 4 RBAC contract.
-- The membership foreign key cascades role-key updates within the same tenant.
UPDATE "roles"
SET
    "key" = 'manager',
    "name" = 'Manager',
    "description" = 'Operational workspace and membership management.',
    "permissions" = ARRAY[
        'organization.read',
        'workspace.read',
        'workspace.manage',
        'member.read',
        'settings.read',
        'settings.manage'
    ]::TEXT[]
WHERE
    "key" = 'viewer'
    AND "is_system" = true
    AND NOT EXISTS (
        SELECT 1
        FROM "roles" AS "existing_manager"
        WHERE
            "existing_manager"."organization_id" = "roles"."organization_id"
            AND "existing_manager"."key" = 'manager'
    );

UPDATE "roles"
SET "permissions" = ARRAY[
    'organization.read',
    'organization.update',
    'organization.transfer',
    'workspace.read',
    'workspace.manage',
    'member.read',
    'member.manage',
    'role.read',
    'role.manage',
    'settings.read',
    'settings.manage'
]::TEXT[]
WHERE "key" = 'owner' AND "is_system" = true;

UPDATE "roles"
SET "permissions" = ARRAY[
    'organization.read',
    'organization.update',
    'workspace.read',
    'workspace.manage',
    'member.read',
    'member.manage',
    'role.read',
    'role.manage',
    'settings.read',
    'settings.manage'
]::TEXT[]
WHERE "key" = 'admin' AND "is_system" = true;

UPDATE "roles"
SET "permissions" = ARRAY[
    'organization.read',
    'workspace.read',
    'member.read',
    'settings.read'
]::TEXT[]
WHERE "key" = 'member' AND "is_system" = true;

-- AlterTable
ALTER TABLE "sessions" DROP COLUMN "revoked_at";

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" VARCHAR(255) NOT NULL,
    "provider_id" VARCHAR(100) NOT NULL,
    "user_id" UUID NOT NULL,
    "access_token" TEXT,
    "refresh_token" TEXT,
    "id_token" TEXT,
    "access_token_expires_at" TIMESTAMPTZ(6),
    "refresh_token_expires_at" TIMESTAMPTZ(6),
    "scope" TEXT,
    "password" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "identifier" VARCHAR(512) NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "authentication_rate_limits" (
    "key" VARCHAR(128) NOT NULL,
    "count" INTEGER NOT NULL,
    "window_started_at" TIMESTAMPTZ(6) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "authentication_rate_limits_pkey" PRIMARY KEY ("key")
);

ALTER TABLE "authentication_rate_limits"
    ADD CONSTRAINT "chk_authentication_rate_limits_count_positive"
        CHECK ("count" > 0),
    ADD CONSTRAINT "chk_authentication_rate_limits_window"
        CHECK ("expires_at" > "window_started_at");

-- CreateIndex
CREATE INDEX "idx_accounts_user" ON "accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_accounts_provider_account" ON "accounts"("provider_id", "account_id");

-- CreateIndex
CREATE INDEX "idx_verifications_identifier" ON "verifications"("identifier");

-- CreateIndex
CREATE INDEX "idx_verifications_expires" ON "verifications"("expires_at");

-- CreateIndex
CREATE INDEX "idx_authentication_rate_limits_expires" ON "authentication_rate_limits"("expires_at");

-- CreateIndex
CREATE INDEX "idx_sessions_expires" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "idx_audit_logs_action_created" ON "audit_logs"("action", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "fk_accounts_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep timestamps correct when Better Auth or maintenance processes write
-- outside Prisma's @updatedAt behavior.
CREATE TRIGGER "trg_accounts_set_updated_at"
    BEFORE UPDATE ON "accounts"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();

CREATE TRIGGER "trg_verifications_set_updated_at"
    BEFORE UPDATE ON "verifications"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();

CREATE TRIGGER "trg_authentication_rate_limits_set_updated_at"
    BEFORE UPDATE ON "authentication_rate_limits"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();

-- RLS-ready helpers read only transaction-local tenant settings. Policies are
-- intentionally activated after a restricted application role is deployed.
CREATE FUNCTION "app_current_organization_id"()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.organization_id', true), '')::uuid;
$$;

CREATE FUNCTION "app_current_workspace_id"()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.workspace_id', true), '')::uuid;
$$;
