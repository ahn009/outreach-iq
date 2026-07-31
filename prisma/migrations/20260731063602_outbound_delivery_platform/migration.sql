/*
  Warnings:

  - A unique constraint covering the columns `[id,draft_id,organization_id,workspace_id]` on the table `email_draft_versions` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "email_provider" AS ENUM ('gmail', 'smtp', 'microsoft_graph', 'amazon_ses', 'resend', 'sendgrid', 'mailgun');

-- CreateEnum
CREATE TYPE "sender_identity_status" AS ENUM ('active', 'inactive', 'needs_reauthorization', 'suspended');

-- CreateEnum
CREATE TYPE "delivery_status" AS ENUM ('pending', 'queued', 'sending', 'sent', 'delivered', 'opened', 'clicked', 'deferred', 'bounced', 'complained', 'unsubscribed', 'failed', 'cancelled');

-- CreateEnum
CREATE TYPE "delivery_schedule_mode" AS ENUM ('immediate', 'scheduled', 'business_hours');

-- CreateEnum
CREATE TYPE "delivery_attempt_status" AS ENUM ('started', 'succeeded', 'retryable_failure', 'permanent_failure', 'ambiguous');

-- CreateEnum
CREATE TYPE "delivery_outbox_status" AS ENUM ('pending', 'publishing', 'published', 'failed', 'dead_letter');

-- CreateEnum
CREATE TYPE "suppression_reason" AS ENUM ('manual', 'bounce', 'complaint', 'unsubscribe');

-- CreateEnum
CREATE TYPE "delivery_webhook_status" AS ENUM ('received', 'processing', 'processed', 'ignored', 'failed');

-- CreateTable
CREATE TABLE "sender_identities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "created_by_user_id" UUID,
    "display_name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "normalized_email" VARCHAR(320) NOT NULL,
    "provider" "email_provider" NOT NULL,
    "oauth_subject" VARCHAR(255),
    "encrypted_refresh_token" TEXT,
    "refresh_token_iv" VARCHAR(32),
    "refresh_token_auth_tag" VARCHAR(32),
    "credential_key_version" INTEGER,
    "oauth_scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "signature" TEXT,
    "daily_quota" INTEGER NOT NULL DEFAULT 100,
    "hourly_quota" INTEGER NOT NULL DEFAULT 20,
    "timezone" VARCHAR(100) NOT NULL DEFAULT 'UTC',
    "status" "sender_identity_status" NOT NULL DEFAULT 'inactive',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "sender_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_compliance_profiles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "company_name" VARCHAR(255) NOT NULL,
    "postal_address" TEXT NOT NULL,
    "unsubscribe_text" VARCHAR(500) NOT NULL DEFAULT 'Reply unsubscribe or use the unsubscribe link below.',
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "delivery_compliance_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "global_suppressions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email_hash" CHAR(64) NOT NULL,
    "reason" "suppression_reason" NOT NULL,
    "source" VARCHAR(100) NOT NULL,
    "source_reference" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "global_suppressions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_suppressions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "normalized_email" VARCHAR(320) NOT NULL,
    "email_hash" CHAR(64) NOT NULL,
    "reason" "suppression_reason" NOT NULL,
    "source" VARCHAR(100) NOT NULL,
    "source_reference" VARCHAR(255),
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "workspace_suppressions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliveries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "draft_id" UUID NOT NULL,
    "draft_version_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "sender_identity_id" UUID NOT NULL,
    "created_by_user_id" UUID,
    "idempotency_key" VARCHAR(200) NOT NULL,
    "request_hash" CHAR(64) NOT NULL,
    "correlation_id" UUID NOT NULL,
    "status" "delivery_status" NOT NULL DEFAULT 'pending',
    "provider" "email_provider" NOT NULL,
    "schedule_mode" "delivery_schedule_mode" NOT NULL DEFAULT 'immediate',
    "scheduled_for" TIMESTAMPTZ(6) NOT NULL,
    "schedule_timezone" VARCHAR(100) NOT NULL,
    "schedule_policy" JSONB NOT NULL DEFAULT '{}',
    "provider_message_id" VARCHAR(255),
    "provider_thread_id" VARCHAR(255),
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "last_failure_code" VARCHAR(100),
    "last_failure_reason" TEXT,
    "cancelled_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "delivery_id" UUID NOT NULL,
    "recipient_email" VARCHAR(320) NOT NULL,
    "recipient_name" VARCHAR(301),
    "subject" VARCHAR(998) NOT NULL,
    "body_text" TEXT NOT NULL,
    "body_html" TEXT NOT NULL,
    "stable_message_id" VARCHAR(255) NOT NULL,
    "unsubscribe_token_hash" CHAR(64) NOT NULL,
    "unsubscribe_url" TEXT NOT NULL,
    "content_hash" CHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "delivery_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "from_status" "delivery_status",
    "to_status" "delivery_status" NOT NULL,
    "reason_code" VARCHAR(100),
    "reason" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_attempts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "delivery_id" UUID NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "provider" "email_provider" NOT NULL,
    "status" "delivery_attempt_status" NOT NULL,
    "provider_message_id" VARCHAR(255),
    "provider_thread_id" VARCHAR(255),
    "provider_response" JSONB,
    "failure_code" VARCHAR(100),
    "failure_reason" TEXT,
    "retryable" BOOLEAN NOT NULL DEFAULT false,
    "latency_ms" INTEGER,
    "started_at" TIMESTAMPTZ(6) NOT NULL,
    "finished_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_outbox_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "delivery_id" UUID NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "delivery_outbox_status" NOT NULL DEFAULT 'pending',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "available_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ(6),
    "last_failure_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "delivery_outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_webhook_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "delivery_id" UUID,
    "provider" "email_provider" NOT NULL,
    "provider_event_id" VARCHAR(255) NOT NULL,
    "provider_message_id" VARCHAR(255),
    "event_type" VARCHAR(100) NOT NULL,
    "status" "delivery_webhook_status" NOT NULL DEFAULT 'received',
    "payload" JSONB NOT NULL,
    "failure_reason" TEXT,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "processed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "delivery_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_oauth_states" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "sender_identity_id" UUID NOT NULL,
    "state_hash" CHAR(64) NOT NULL,
    "encrypted_code_verifier" TEXT NOT NULL,
    "code_verifier_iv" VARCHAR(32) NOT NULL,
    "code_verifier_auth_tag" VARCHAR(32) NOT NULL,
    "credential_key_version" INTEGER NOT NULL,
    "redirect_uri" TEXT NOT NULL,
    "return_path" VARCHAR(500) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_oauth_states_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_sender_identities_tenant_status" ON "sender_identities"("organization_id", "workspace_id", "status", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sender_identities_id_tenant" ON "sender_identities"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sender_identities_tenant_provider_email" ON "sender_identities"("organization_id", "workspace_id", "provider", "normalized_email");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_compliance_profiles_id_tenant" ON "delivery_compliance_profiles"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_compliance_profiles_tenant" ON "delivery_compliance_profiles"("organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_global_suppressions_email_hash" ON "global_suppressions"("email_hash");

-- CreateIndex
CREATE INDEX "idx_global_suppressions_reason_created" ON "global_suppressions"("reason", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_workspace_suppressions_tenant_email_active" ON "workspace_suppressions"("organization_id", "workspace_id", "email_hash", "is_active");

-- CreateIndex
CREATE INDEX "idx_workspace_suppressions_tenant_reason_created" ON "workspace_suppressions"("organization_id", "workspace_id", "reason", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_workspace_suppressions_id_tenant" ON "workspace_suppressions"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE INDEX "idx_deliveries_tenant_status_schedule" ON "deliveries"("organization_id", "workspace_id", "status", "scheduled_for");

-- CreateIndex
CREATE INDEX "idx_deliveries_tenant_sender_created" ON "deliveries"("organization_id", "workspace_id", "sender_identity_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_deliveries_tenant_contact_created" ON "deliveries"("organization_id", "workspace_id", "contact_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_deliveries_provider_message" ON "deliveries"("provider", "provider_message_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_deliveries_id_tenant" ON "deliveries"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_deliveries_tenant_idempotency" ON "deliveries"("organization_id", "workspace_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_messages_delivery" ON "delivery_messages"("delivery_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_messages_stable_message" ON "delivery_messages"("stable_message_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_messages_unsubscribe_token" ON "delivery_messages"("unsubscribe_token_hash");

-- CreateIndex
CREATE INDEX "idx_delivery_messages_tenant_created" ON "delivery_messages"("organization_id", "workspace_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_messages_id_tenant" ON "delivery_messages"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_messages_delivery_tenant" ON "delivery_messages"("delivery_id", "organization_id", "workspace_id");

-- CreateIndex
CREATE INDEX "idx_delivery_events_tenant_delivery_occurred" ON "delivery_events"("organization_id", "workspace_id", "delivery_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_events_id_tenant" ON "delivery_events"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE INDEX "idx_delivery_attempts_tenant_delivery_created" ON "delivery_attempts"("organization_id", "workspace_id", "delivery_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_attempts_id_tenant" ON "delivery_attempts"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_attempts_delivery_number_sequence" ON "delivery_attempts"("delivery_id", "attempt_number", "sequence");

-- CreateIndex
CREATE INDEX "idx_delivery_outbox_status_available" ON "delivery_outbox_events"("status", "available_at", "created_at");

-- CreateIndex
CREATE INDEX "idx_delivery_outbox_tenant_delivery" ON "delivery_outbox_events"("organization_id", "workspace_id", "delivery_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_outbox_id_tenant" ON "delivery_outbox_events"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_outbox_delivery_event" ON "delivery_outbox_events"("delivery_id", "event_type");

-- CreateIndex
CREATE INDEX "idx_delivery_webhooks_tenant_status_created" ON "delivery_webhook_events"("organization_id", "workspace_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "idx_delivery_webhooks_tenant_delivery_occurred" ON "delivery_webhook_events"("organization_id", "workspace_id", "delivery_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_webhooks_id_tenant" ON "delivery_webhook_events"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_webhooks_provider_event" ON "delivery_webhook_events"("provider", "provider_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_oauth_states_hash" ON "delivery_oauth_states"("state_hash");

-- CreateIndex
CREATE INDEX "idx_delivery_oauth_states_tenant_user_expiry" ON "delivery_oauth_states"("organization_id", "workspace_id", "user_id", "expires_at");

-- CreateIndex
CREATE INDEX "idx_delivery_oauth_states_tenant_sender_expiry" ON "delivery_oauth_states"("organization_id", "workspace_id", "sender_identity_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delivery_oauth_states_id_tenant" ON "delivery_oauth_states"("id", "organization_id", "workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_email_draft_versions_id_draft_tenant" ON "email_draft_versions"("id", "draft_id", "organization_id", "workspace_id");

-- AddForeignKey
ALTER TABLE "sender_identities" ADD CONSTRAINT "fk_sender_identities_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sender_identities" ADD CONSTRAINT "fk_sender_identities_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sender_identities" ADD CONSTRAINT "fk_sender_identities_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_compliance_profiles" ADD CONSTRAINT "fk_delivery_compliance_profiles_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_compliance_profiles" ADD CONSTRAINT "fk_delivery_compliance_profiles_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_suppressions" ADD CONSTRAINT "fk_workspace_suppressions_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_suppressions" ADD CONSTRAINT "fk_workspace_suppressions_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "fk_deliveries_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "fk_deliveries_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "fk_deliveries_draft" FOREIGN KEY ("draft_id", "organization_id", "workspace_id") REFERENCES "email_drafts"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "fk_deliveries_draft_version" FOREIGN KEY ("draft_version_id", "draft_id", "organization_id", "workspace_id") REFERENCES "email_draft_versions"("id", "draft_id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "fk_deliveries_contact" FOREIGN KEY ("contact_id", "organization_id", "workspace_id") REFERENCES "contacts"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "fk_deliveries_sender_identity" FOREIGN KEY ("sender_identity_id", "organization_id", "workspace_id") REFERENCES "sender_identities"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "fk_deliveries_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_messages" ADD CONSTRAINT "fk_delivery_messages_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_messages" ADD CONSTRAINT "fk_delivery_messages_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_messages" ADD CONSTRAINT "fk_delivery_messages_delivery" FOREIGN KEY ("delivery_id", "organization_id", "workspace_id") REFERENCES "deliveries"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_events" ADD CONSTRAINT "fk_delivery_events_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_events" ADD CONSTRAINT "fk_delivery_events_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_events" ADD CONSTRAINT "fk_delivery_events_delivery" FOREIGN KEY ("delivery_id", "organization_id", "workspace_id") REFERENCES "deliveries"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_events" ADD CONSTRAINT "fk_delivery_events_actor" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_attempts" ADD CONSTRAINT "fk_delivery_attempts_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_attempts" ADD CONSTRAINT "fk_delivery_attempts_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_attempts" ADD CONSTRAINT "fk_delivery_attempts_delivery" FOREIGN KEY ("delivery_id", "organization_id", "workspace_id") REFERENCES "deliveries"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_outbox_events" ADD CONSTRAINT "fk_delivery_outbox_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_outbox_events" ADD CONSTRAINT "fk_delivery_outbox_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_outbox_events" ADD CONSTRAINT "fk_delivery_outbox_delivery" FOREIGN KEY ("delivery_id", "organization_id", "workspace_id") REFERENCES "deliveries"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_webhook_events" ADD CONSTRAINT "fk_delivery_webhooks_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_webhook_events" ADD CONSTRAINT "fk_delivery_webhooks_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_webhook_events" ADD CONSTRAINT "fk_delivery_webhooks_delivery" FOREIGN KEY ("delivery_id", "organization_id", "workspace_id") REFERENCES "deliveries"("id", "organization_id", "workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_oauth_states" ADD CONSTRAINT "fk_delivery_oauth_states_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_oauth_states" ADD CONSTRAINT "fk_delivery_oauth_states_workspace" FOREIGN KEY ("workspace_id", "organization_id") REFERENCES "workspaces"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_oauth_states" ADD CONSTRAINT "fk_delivery_oauth_states_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_oauth_states" ADD CONSTRAINT "fk_delivery_oauth_states_sender_identity" FOREIGN KEY ("sender_identity_id", "organization_id", "workspace_id") REFERENCES "sender_identities"("id", "organization_id", "workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Sender credentials are either wholly absent or wholly present. Active Gmail
-- identities must have an encrypted refresh token and a verified OAuth subject.
ALTER TABLE "sender_identities"
  ADD CONSTRAINT "ck_sender_identities_quotas_positive" CHECK (
    "daily_quota" > 0
    AND "hourly_quota" > 0
    AND "hourly_quota" <= "daily_quota"
  ),
  ADD CONSTRAINT "ck_sender_identities_version_positive" CHECK ("version" > 0),
  ADD CONSTRAINT "ck_sender_identities_credential_bundle" CHECK (
    num_nonnulls(
      "encrypted_refresh_token",
      "refresh_token_iv",
      "refresh_token_auth_tag",
      "credential_key_version"
    ) IN (0, 4)
  ),
  ADD CONSTRAINT "ck_sender_identities_active_gmail_credentials" CHECK (
    "provider" <> 'gmail'
    OR "status" <> 'active'
    OR (
      "oauth_subject" IS NOT NULL
      AND "encrypted_refresh_token" IS NOT NULL
      AND "oauth_scopes" @> ARRAY['https://www.googleapis.com/auth/gmail.send']::TEXT[]
    )
  );

ALTER TABLE "delivery_compliance_profiles"
  ADD CONSTRAINT "ck_delivery_compliance_profiles_version_positive" CHECK ("version" > 0),
  ADD CONSTRAINT "ck_delivery_compliance_profiles_company_name_nonempty" CHECK (length(trim("company_name")) > 0),
  ADD CONSTRAINT "ck_delivery_compliance_profiles_postal_address_nonempty" CHECK (length(trim("postal_address")) > 0);

ALTER TABLE "workspace_suppressions"
  ADD CONSTRAINT "ck_workspace_suppressions_version_positive" CHECK ("version" > 0),
  ADD CONSTRAINT "ck_workspace_suppressions_email_nonempty" CHECK (length(trim("normalized_email")) > 3);

CREATE UNIQUE INDEX "uq_workspace_suppressions_active_email"
ON "workspace_suppressions"("organization_id", "workspace_id", "email_hash")
WHERE "is_active" = true AND "deleted_at" IS NULL;

CREATE UNIQUE INDEX "uq_sender_identities_connected_provider_email"
ON "sender_identities"("provider", "normalized_email")
WHERE "oauth_subject" IS NOT NULL
  AND "status" = 'active'
  AND "deleted_at" IS NULL;

ALTER TABLE "deliveries"
  ADD CONSTRAINT "ck_deliveries_attempt_count_nonnegative" CHECK ("attempt_count" >= 0),
  ADD CONSTRAINT "ck_deliveries_version_positive" CHECK ("version" > 0),
  ADD CONSTRAINT "ck_deliveries_schedule_policy_object" CHECK (jsonb_typeof("schedule_policy") = 'object'),
  ADD CONSTRAINT "ck_deliveries_cancelled_timestamp" CHECK (
    ("status" = 'cancelled' AND "cancelled_at" IS NOT NULL)
    OR ("status" <> 'cancelled')
  );

ALTER TABLE "delivery_attempts"
  ADD CONSTRAINT "ck_delivery_attempts_numbers_positive" CHECK (
    "attempt_number" > 0 AND "sequence" > 0
  ),
  ADD CONSTRAINT "ck_delivery_attempts_latency_nonnegative" CHECK (
    "latency_ms" IS NULL OR "latency_ms" >= 0
  ),
  ADD CONSTRAINT "ck_delivery_attempts_finished_after_started" CHECK (
    "finished_at" IS NULL OR "finished_at" >= "started_at"
  ),
  ADD CONSTRAINT "ck_delivery_attempts_started_shape" CHECK (
    "status" <> 'started'
    OR (
      "sequence" = 1
      AND "finished_at" IS NULL
      AND "provider_message_id" IS NULL
      AND "failure_code" IS NULL
    )
  );

ALTER TABLE "delivery_outbox_events"
  ADD CONSTRAINT "ck_delivery_outbox_attempt_count_nonnegative" CHECK ("attempt_count" >= 0),
  ADD CONSTRAINT "ck_delivery_outbox_published_timestamp" CHECK (
    ("status" = 'published' AND "published_at" IS NOT NULL)
    OR ("status" <> 'published')
  );

ALTER TABLE "delivery_oauth_states"
  ADD CONSTRAINT "ck_delivery_oauth_states_expiry" CHECK ("expires_at" > "created_at"),
  ADD CONSTRAINT "ck_delivery_oauth_states_consumption" CHECK (
    "consumed_at" IS NULL OR "consumed_at" >= "created_at"
  );

-- The current delivery row is a projection. Identity, approved source version,
-- recipient, provider, idempotency key, and correlation ID cannot be rewritten.
CREATE FUNCTION prevent_delivery_identity_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF (
    NEW."organization_id",
    NEW."workspace_id",
    NEW."draft_id",
    NEW."draft_version_id",
    NEW."contact_id",
    NEW."sender_identity_id",
    NEW."idempotency_key",
    NEW."request_hash",
    NEW."correlation_id",
    NEW."provider",
    NEW."created_at"
  ) IS DISTINCT FROM (
    OLD."organization_id",
    OLD."workspace_id",
    OLD."draft_id",
    OLD."draft_version_id",
    OLD."contact_id",
    OLD."sender_identity_id",
    OLD."idempotency_key",
    OLD."request_hash",
    OLD."correlation_id",
    OLD."provider",
    OLD."created_at"
  ) THEN
    RAISE EXCEPTION 'delivery identity and approved source are immutable';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_deliveries_identity_immutable"
BEFORE UPDATE ON "deliveries"
FOR EACH ROW EXECUTE FUNCTION prevent_delivery_identity_update();

-- Enforce legal delivery transitions at the database boundary as defense in
-- depth. Same-state updates are allowed for projection metadata.
CREATE FUNCTION enforce_delivery_status_transition()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."status" = OLD."status" THEN
    RETURN NEW;
  END IF;

  IF NOT (
    (OLD."status" = 'pending' AND NEW."status" IN ('queued', 'cancelled', 'failed'))
    OR (OLD."status" = 'queued' AND NEW."status" IN ('sending', 'deferred', 'cancelled', 'failed'))
    OR (OLD."status" = 'sending' AND NEW."status" IN ('sent', 'deferred', 'failed'))
    OR (OLD."status" = 'deferred' AND NEW."status" IN ('queued', 'cancelled', 'failed'))
    OR (OLD."status" = 'sent' AND NEW."status" IN ('delivered', 'bounced', 'complained', 'unsubscribed'))
    OR (OLD."status" = 'delivered' AND NEW."status" IN ('opened', 'clicked', 'bounced', 'complained', 'unsubscribed'))
    OR (OLD."status" = 'opened' AND NEW."status" IN ('clicked', 'bounced', 'complained', 'unsubscribed'))
    OR (OLD."status" = 'clicked' AND NEW."status" IN ('bounced', 'complained', 'unsubscribed'))
  ) THEN
    RAISE EXCEPTION 'invalid delivery status transition from % to %', OLD."status", NEW."status";
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_deliveries_status_transition"
BEFORE UPDATE OF "status" ON "deliveries"
FOR EACH ROW EXECUTE FUNCTION enforce_delivery_status_transition();

-- Immutable delivery payloads and history cannot be rewritten after insert.
CREATE TRIGGER "trg_global_suppressions_immutable"
BEFORE UPDATE ON "global_suppressions"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

CREATE TRIGGER "trg_delivery_messages_immutable"
BEFORE UPDATE ON "delivery_messages"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

CREATE TRIGGER "trg_delivery_events_immutable"
BEFORE UPDATE ON "delivery_events"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

CREATE TRIGGER "trg_delivery_attempts_immutable"
BEFORE UPDATE ON "delivery_attempts"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_immutable_record_update();

-- Synchronize Phase 10 permissions into existing system-role templates.
UPDATE "roles"
SET "permissions" = ARRAY(
  SELECT DISTINCT permission
  FROM unnest(
    "permissions" || ARRAY[
      'deliveries.read',
      'deliveries.send',
      'deliveries.manage',
      'delivery_settings.manage'
    ]::TEXT[]
  ) AS permission
)
WHERE "key" IN ('owner', 'admin') AND "is_system" = true;

UPDATE "roles"
SET "permissions" = ARRAY(
  SELECT DISTINCT permission
  FROM unnest(
    "permissions" || ARRAY[
      'deliveries.read',
      'deliveries.send',
      'deliveries.manage'
    ]::TEXT[]
  ) AS permission
)
WHERE "key" = 'manager' AND "is_system" = true;

UPDATE "roles"
SET "permissions" = ARRAY(
  SELECT DISTINCT permission
  FROM unnest("permissions" || ARRAY['deliveries.read']::TEXT[]) AS permission
)
WHERE "key" = 'member' AND "is_system" = true;
