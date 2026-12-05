-- NotOnlyHere PostgreSQL schema (merged Prisma migrations, phases 0–18)
-- Source: apps/api/prisma/migrations/

-- ============================================================
-- Migration: 20260730120000_phase0_baseline
-- ============================================================
-- Phase 0 baseline migration
CREATE TYPE "UserStatus" AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'BANNED', 'DELETION_PENDING', 'ANONYMIZED');
CREATE TYPE "OutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'DELIVERED', 'DEAD');

CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "email_verified_at" TIMESTAMP(3),
    "activated_at" TIMESTAMP(3),
    "age_attested_at" TIMESTAMP(3),
    "terms_version" TEXT NOT NULL,
    "privacy_version" TEXT NOT NULL,
    "community_guidelines_version" TEXT NOT NULL,
    "terms_accepted_at" TIMESTAMP(3) NOT NULL,
    "privacy_accepted_at" TIMESTAMP(3) NOT NULL,
    "community_guidelines_accepted_at" TIMESTAMP(3) NOT NULL,
    "locale" TEXT,
    "time_zone" TEXT,
    "last_login_at" TIMESTAMP(3),
    "deletion_requested_at" TIMESTAMP(3),
    "deletion_due_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "anonymized_reference" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "profiles" (
    "user_id" UUID NOT NULL,
    "username" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "bio" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "profiles_pkey" PRIMARY KEY ("user_id")
);

CREATE TABLE "session_families" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "absolute_expires_at" TIMESTAMP(3) NOT NULL,
    "last_used_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "revocation_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "session_families_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "generation" INTEGER NOT NULL,
    "refresh_token_hash" BYTEA NOT NULL,
    "issued_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "rotated_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "replaced_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "admin_roles" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    CONSTRAINT "admin_roles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "admin_role_permissions" (
    "role_id" UUID NOT NULL,
    "permission" TEXT NOT NULL,
    CONSTRAINT "admin_role_permissions_pkey" PRIMARY KEY ("role_id","permission")
);

CREATE TABLE "admin_user_roles" (
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "admin_user_roles_pkey" PRIMARY KEY ("user_id","role_id")
);

CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL,
    "aggregate_type" TEXT NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "event_version" INTEGER NOT NULL DEFAULT 1,
    "payload" JSONB NOT NULL,
    "status" "OutboxStatus" NOT NULL DEFAULT 'PENDING',
    "available_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "locked_at" TIMESTAMP(3),
    "locked_by" TEXT,
    "delivered_at" TIMESTAMP(3),
    "last_error_code" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "outbox_consumptions" (
    "consumer" TEXT NOT NULL,
    "event_id" UUID NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL,
    "result" TEXT NOT NULL,
    CONSTRAINT "outbox_consumptions_pkey" PRIMARY KEY ("consumer","event_id")
);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "users_anonymized_reference_key" ON "users"("anonymized_reference");
CREATE INDEX "users_status_created_at_idx" ON "users"("status", "created_at");
CREATE UNIQUE INDEX "profiles_username_key" ON "profiles"("username");
CREATE INDEX "session_families_user_id_revoked_at_idx" ON "session_families"("user_id", "revoked_at");
CREATE UNIQUE INDEX "sessions_family_id_generation_key" ON "sessions"("family_id", "generation");
CREATE INDEX "sessions_family_id_revoked_at_idx" ON "sessions"("family_id", "revoked_at");
CREATE UNIQUE INDEX "admin_roles_key_key" ON "admin_roles"("key");
CREATE INDEX "outbox_events_status_available_at_id_idx" ON "outbox_events"("status", "available_at", "id");

ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "session_families" ADD CONSTRAINT "session_families_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "session_families"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "admin_role_permissions" ADD CONSTRAINT "admin_role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "admin_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "admin_user_roles" ADD CONSTRAINT "admin_user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "admin_user_roles" ADD CONSTRAINT "admin_user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "admin_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "outbox_consumptions" ADD CONSTRAINT "outbox_consumptions_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "outbox_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731120000_phase1_auth
-- ============================================================
-- Phase 1: authentication tables
CREATE TYPE "IdentityProvider" AS ENUM ('GOOGLE', 'APPLE');
CREATE TYPE "TokenPurpose" AS ENUM ('VERIFY_EMAIL', 'RESET_PASSWORD', 'CHANGE_EMAIL');

CREATE TABLE "credentials" (
    "user_id" UUID NOT NULL,
    "password_hash" TEXT NOT NULL,
    "password_changed_at" TIMESTAMP(3) NOT NULL,
    "failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "credentials_pkey" PRIMARY KEY ("user_id")
);

CREATE TABLE "user_identities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" "IdentityProvider" NOT NULL,
    "provider_subject" TEXT NOT NULL,
    "provider_email" TEXT,
    "provider_email_verified" BOOLEAN NOT NULL DEFAULT false,
    "linked_at" TIMESTAMP(3) NOT NULL,
    "last_used_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "user_identities_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "email_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "purpose" "TokenPurpose" NOT NULL,
    "token_hash" BYTEA NOT NULL,
    "target_email" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "email_tokens_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "oauth_transactions" (
    "id" UUID NOT NULL,
    "provider" "IdentityProvider" NOT NULL,
    "state_hash" BYTEA NOT NULL,
    "code_verifier" TEXT,
    "nonce" TEXT,
    "return_to" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "oauth_transactions_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "session_families" ADD COLUMN "user_agent_summary" TEXT;

CREATE UNIQUE INDEX "user_identities_provider_provider_subject_key" ON "user_identities"("provider", "provider_subject");
CREATE UNIQUE INDEX "user_identities_user_id_provider_key" ON "user_identities"("user_id", "provider");
CREATE INDEX "user_identities_user_id_idx" ON "user_identities"("user_id");
CREATE UNIQUE INDEX "email_tokens_token_hash_key" ON "email_tokens"("token_hash");
CREATE INDEX "email_tokens_user_id_purpose_created_at_idx" ON "email_tokens"("user_id", "purpose", "created_at");
CREATE INDEX "email_tokens_expires_at_idx" ON "email_tokens"("expires_at");
CREATE INDEX "oauth_transactions_expires_at_idx" ON "oauth_transactions"("expires_at");

ALTER TABLE "credentials" ADD CONSTRAINT "credentials_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_identities" ADD CONSTRAINT "user_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "email_tokens" ADD CONSTRAINT "email_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731140000_phase2_social
-- ============================================================
-- Phase 2: profiles, connections, blocks, media, exports, activity
CREATE TYPE "ConnectionStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');
CREATE TYPE "MediaPurpose" AS ENUM ('AVATAR', 'PROFILE_COVER', 'POST_IMAGE', 'BLOG_IMAGE', 'RESOURCE_MEDIA');
CREATE TYPE "MediaStatus" AS ENUM ('PENDING', 'READY', 'FAILED', 'DELETED');
CREATE TYPE "AccountExportStatus" AS ENUM ('QUEUED', 'PROCESSING', 'READY', 'FAILED', 'EXPIRED');
CREATE TYPE "ActivityType" AS ENUM ('PROFILE_UPDATED', 'CONNECTION_ACCEPTED');

CREATE TABLE "media_assets" (
    "id" UUID NOT NULL,
    "owner_user_id" UUID,
    "purpose" "MediaPurpose" NOT NULL,
    "status" "MediaStatus" NOT NULL DEFAULT 'PENDING',
    "object_key" TEXT NOT NULL,
    "original_filename" TEXT,
    "declared_mime" TEXT,
    "detected_mime" TEXT,
    "byte_size" BIGINT,
    "width" INTEGER,
    "height" INTEGER,
    "verified_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "connections" (
    "id" UUID NOT NULL,
    "requester_id" UUID NOT NULL,
    "addressee_id" UUID NOT NULL,
    "status" "ConnectionStatus" NOT NULL,
    "responded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "connections_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "user_blocks" (
    "blocker_id" UUID NOT NULL,
    "blocked_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_blocks_pkey" PRIMARY KEY ("blocker_id","blocked_id")
);

CREATE TABLE "account_exports" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "AccountExportStatus" NOT NULL,
    "object_key" TEXT,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "error_code" TEXT,
    "idempotency_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_exports_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "activity_events" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "ActivityType" NOT NULL,
    "summary" TEXT NOT NULL,
    "metadata" JSONB,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_events_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "profiles" ADD COLUMN "avatar_media_id" UUID;
ALTER TABLE "profiles" ADD COLUMN "cover_media_id" UUID;

CREATE UNIQUE INDEX "media_assets_object_key_key" ON "media_assets"("object_key");
CREATE INDEX "media_assets_owner_user_id_created_at_idx" ON "media_assets"("owner_user_id", "created_at");
CREATE INDEX "media_assets_status_created_at_idx" ON "media_assets"("status", "created_at");

CREATE UNIQUE INDEX "connections_requester_id_addressee_id_key" ON "connections"("requester_id", "addressee_id");
CREATE INDEX "connections_addressee_id_status_created_at_idx" ON "connections"("addressee_id", "status", "created_at");
CREATE INDEX "connections_requester_id_status_idx" ON "connections"("requester_id", "status");

CREATE INDEX "user_blocks_blocked_id_blocker_id_idx" ON "user_blocks"("blocked_id", "blocker_id");

CREATE UNIQUE INDEX "account_exports_object_key_key" ON "account_exports"("object_key");
CREATE UNIQUE INDEX "account_exports_user_id_idempotency_key_key" ON "account_exports"("user_id", "idempotency_key");
CREATE INDEX "account_exports_user_id_requested_at_idx" ON "account_exports"("user_id", "requested_at");

CREATE INDEX "activity_events_user_id_occurred_at_idx" ON "activity_events"("user_id", "occurred_at" DESC);

ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "connections" ADD CONSTRAINT "connections_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "connections" ADD CONSTRAINT "connections_addressee_id_fkey" FOREIGN KEY ("addressee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocker_id_fkey" FOREIGN KEY ("blocker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "account_exports" ADD CONSTRAINT "account_exports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_avatar_media_id_fkey" FOREIGN KEY ("avatar_media_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_cover_media_id_fkey" FOREIGN KEY ("cover_media_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "connections_normalized_pair_idx" ON "connections" (
  LEAST("requester_id"::text, "addressee_id"::text),
  GREATEST("requester_id"::text, "addressee_id"::text)
);

ALTER TABLE "connections" ADD CONSTRAINT "connections_users_differ_chk" CHECK ("requester_id" <> "addressee_id");
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_users_differ_chk" CHECK ("blocker_id" <> "blocked_id");

-- ============================================================
-- Migration: 20260731160000_phase3_posts
-- ============================================================
-- Phase 3: posts and feed
CREATE TYPE "PostVisibility" AS ENUM ('PUBLIC', 'MEMBERS', 'CONNECTIONS', 'ONLY_ME');
CREATE TYPE "ContentStatus" AS ENUM ('ACTIVE', 'DELETED');

ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'POST_CREATED';

CREATE TABLE "posts" (
    "id" UUID NOT NULL,
    "author_user_id" UUID NOT NULL,
    "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
    "circle_id" UUID,
    "body" TEXT NOT NULL,
    "visibility" "PostVisibility" NOT NULL DEFAULT 'MEMBERS',
    "status" "ContentStatus" NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 1,
    "edited_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "posts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "posts_created_at_id_idx" ON "posts"("created_at" DESC, "id" DESC);
CREATE INDEX "posts_author_user_id_created_at_idx" ON "posts"("author_user_id", "created_at" DESC);
CREATE INDEX "posts_active_feed_idx" ON "posts"("created_at" DESC, "id" DESC) WHERE "status" = 'ACTIVE';

ALTER TABLE "posts" ADD CONSTRAINT "posts_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731180000_phase4_feed_media
-- ============================================================
-- Phase 4: post media, link previews, comments, reactions
CREATE TYPE "ReactionKind" AS ENUM ('SUPPORT', 'HUG', 'INSIGHTFUL');

CREATE TABLE "post_media" (
    "post_id" UUID NOT NULL,
    "media_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "alt_text" TEXT,
    CONSTRAINT "post_media_pkey" PRIMARY KEY ("post_id","media_id")
);

CREATE TABLE "post_link_previews" (
    "post_id" UUID NOT NULL,
    "source_url" TEXT NOT NULL,
    "canonical_url" TEXT NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "site_name" TEXT,
    "fetch_status" TEXT NOT NULL,
    "fetched_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "post_link_previews_pkey" PRIMARY KEY ("post_id")
);

CREATE TABLE "comments" (
    "id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "author_user_id" UUID NOT NULL,
    "parent_comment_id" UUID,
    "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
    "body" TEXT NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 1,
    "edited_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "comments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "post_reactions" (
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "ReactionKind" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "post_reactions_pkey" PRIMARY KEY ("post_id","user_id")
);

CREATE TABLE "comment_reactions" (
    "comment_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "ReactionKind" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "comment_reactions_pkey" PRIMARY KEY ("comment_id","user_id")
);

CREATE UNIQUE INDEX "post_media_post_id_position_key" ON "post_media"("post_id", "position");
CREATE INDEX "comments_post_id_created_at_id_idx" ON "comments"("post_id", "created_at", "id");
CREATE INDEX "comments_author_user_id_created_at_idx" ON "comments"("author_user_id", "created_at");
CREATE INDEX "post_reactions_user_id_created_at_idx" ON "post_reactions"("user_id", "created_at");
CREATE INDEX "comment_reactions_user_id_created_at_idx" ON "comment_reactions"("user_id", "created_at");

ALTER TABLE "post_media" ADD CONSTRAINT "post_media_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "post_link_previews" ADD CONSTRAINT "post_link_previews_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "comments" ADD CONSTRAINT "comments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "comments" ADD CONSTRAINT "comments_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "comments" ADD CONSTRAINT "comments_parent_comment_id_fkey" FOREIGN KEY ("parent_comment_id") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_reactions" ADD CONSTRAINT "post_reactions_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_reactions" ADD CONSTRAINT "post_reactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "comment_reactions" ADD CONSTRAINT "comment_reactions_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "comment_reactions" ADD CONSTRAINT "comment_reactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "post_media" ADD CONSTRAINT "post_media_position_check" CHECK ("position" BETWEEN 0 AND 3);

-- ============================================================
-- Migration: 20260731200000_phase5_anonymous
-- ============================================================
-- Phase 5: anonymous posts/comments, daily quota, admin reveal audit

ALTER TABLE "posts" DROP CONSTRAINT "posts_author_user_id_fkey";
ALTER TABLE "posts" ALTER COLUMN "author_user_id" DROP NOT NULL;
ALTER TABLE "posts" ADD CONSTRAINT "posts_author_user_id_fkey"
  FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "comments" DROP CONSTRAINT "comments_author_user_id_fkey";
ALTER TABLE "comments" ALTER COLUMN "author_user_id" DROP NOT NULL;
ALTER TABLE "comments" ADD CONSTRAINT "comments_author_user_id_fkey"
  FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "post_anonymous_authors" (
    "post_id" UUID NOT NULL,
    "user_id" UUID,
    "display_label" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "post_anonymous_authors_pkey" PRIMARY KEY ("post_id")
);

CREATE TABLE "comment_anonymous_authors" (
    "comment_id" UUID NOT NULL,
    "user_id" UUID,
    "display_label" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "comment_anonymous_authors_pkey" PRIMARY KEY ("comment_id")
);

CREATE TABLE "anonymous_usage_daily" (
    "user_id" UUID NOT NULL,
    "usage_date" DATE NOT NULL,
    "contribution_count" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "anonymous_usage_daily_pkey" PRIMARY KEY ("user_id","usage_date"),
    CONSTRAINT "anonymous_usage_daily_contribution_count_check"
      CHECK ("contribution_count" >= 0 AND "contribution_count" <= 10)
);

CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_user_id" UUID,
    "impersonated_user_id" UUID,
    "actor_reference" UUID,
    "actor_type" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" UUID,
    "result" TEXT NOT NULL,
    "request_id" TEXT,
    "trace_id" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "audit_logs_occurred_at_idx" ON "audit_logs"("occurred_at" DESC);
CREATE INDEX "audit_logs_actor_user_id_occurred_at_idx" ON "audit_logs"("actor_user_id", "occurred_at" DESC);
CREATE INDEX "audit_logs_target_type_target_id_occurred_at_idx" ON "audit_logs"("target_type", "target_id", "occurred_at" DESC);

ALTER TABLE "post_anonymous_authors" ADD CONSTRAINT "post_anonymous_authors_post_id_fkey"
  FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_anonymous_authors" ADD CONSTRAINT "post_anonymous_authors_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "comment_anonymous_authors" ADD CONSTRAINT "comment_anonymous_authors_comment_id_fkey"
  FOREIGN KEY ("comment_id") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "comment_anonymous_authors" ADD CONSTRAINT "comment_anonymous_authors_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "anonymous_usage_daily" ADD CONSTRAINT "anonymous_usage_daily_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey"
  FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731210000_phase6_circles
-- ============================================================
-- Phase 6: circles directory and membership

CREATE TYPE "CircleVisibility" AS ENUM ('PUBLIC', 'PRIVATE', 'HIDDEN');
CREATE TYPE "CircleJoinPolicy" AS ENUM ('OPEN', 'APPROVAL', 'PRIVATE');
CREATE TYPE "CircleRole" AS ENUM ('MEMBER', 'ADMIN');
CREATE TYPE "MembershipStatus" AS ENUM ('PENDING', 'ACTIVE', 'DECLINED', 'LEFT', 'REMOVED');
CREATE TYPE "CircleStatus" AS ENUM ('PENDING', 'ACTIVE', 'ARCHIVED');

CREATE TABLE "circles" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "guidelines" TEXT NOT NULL,
    "visibility" "CircleVisibility" NOT NULL,
    "join_policy" "CircleJoinPolicy" NOT NULL,
    "created_by_user_id" UUID,
    "avatar_media_id" UUID,
    "status" "CircleStatus" NOT NULL DEFAULT 'ACTIVE',
    "admin_featured" BOOLEAN NOT NULL DEFAULT false,
    "member_count" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "circles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "circles_slug_key" ON "circles"("slug");
CREATE INDEX "circles_status_created_at_idx" ON "circles"("status", "created_at" DESC);
CREATE INDEX "circles_directory_idx" ON "circles"("created_at" DESC, "id" DESC)
  WHERE "status" = 'ACTIVE' AND "visibility" != 'HIDDEN';

CREATE TABLE "circle_members" (
    "circle_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "CircleRole" NOT NULL DEFAULT 'MEMBER',
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "requested_at" TIMESTAMP(3),
    "joined_at" TIMESTAMP(3),
    "decided_at" TIMESTAMP(3),
    "left_at" TIMESTAMP(3),
    "invited_by_user_id" UUID,
    "decided_by_user_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "circle_members_pkey" PRIMARY KEY ("circle_id","user_id")
);

CREATE INDEX "circle_members_user_id_status_joined_at_idx" ON "circle_members"("user_id", "status", "joined_at");
CREATE INDEX "circle_members_circle_id_role_idx" ON "circle_members"("circle_id", "role")
  WHERE "status" = 'ACTIVE';

CREATE TABLE "circle_invites" (
    "id" UUID NOT NULL,
    "circle_id" UUID NOT NULL,
    "inviter_user_id" UUID,
    "invitee_user_id" UUID,
    "invitee_email" TEXT,
    "token_hash" BYTEA NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "accepted_at" TIMESTAMP(3),
    "declined_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "accepted_by_user_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "circle_invites_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "circle_invites_token_hash_key" ON "circle_invites"("token_hash");
CREATE INDEX "circle_invites_circle_id_created_at_idx" ON "circle_invites"("circle_id", "created_at");
CREATE INDEX "circle_invites_invitee_user_id_expires_at_idx" ON "circle_invites"("invitee_user_id", "expires_at");

ALTER TABLE "circles" ADD CONSTRAINT "circles_created_by_user_id_fkey"
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "circles" ADD CONSTRAINT "circles_avatar_media_id_fkey"
  FOREIGN KEY ("avatar_media_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "circle_members" ADD CONSTRAINT "circle_members_circle_id_fkey"
  FOREIGN KEY ("circle_id") REFERENCES "circles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "circle_members" ADD CONSTRAINT "circle_members_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "circle_members" ADD CONSTRAINT "circle_members_invited_by_user_id_fkey"
  FOREIGN KEY ("invited_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "circle_members" ADD CONSTRAINT "circle_members_decided_by_user_id_fkey"
  FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "circle_invites" ADD CONSTRAINT "circle_invites_circle_id_fkey"
  FOREIGN KEY ("circle_id") REFERENCES "circles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "circle_invites" ADD CONSTRAINT "circle_invites_inviter_user_id_fkey"
  FOREIGN KEY ("inviter_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "circle_invites" ADD CONSTRAINT "circle_invites_invitee_user_id_fkey"
  FOREIGN KEY ("invitee_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "circle_invites" ADD CONSTRAINT "circle_invites_accepted_by_user_id_fkey"
  FOREIGN KEY ("accepted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "posts" ADD CONSTRAINT "posts_circle_id_fkey"
  FOREIGN KEY ("circle_id") REFERENCES "circles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731220000_phase7_circle_admin
-- ============================================================
-- Phase 7: circle mutes and admin participation controls

CREATE TABLE "circle_mutes" (
    "circle_id" UUID NOT NULL,
    "muted_user_id" UUID NOT NULL,
    "muted_by_user_id" UUID,
    "reason" TEXT,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "circle_mutes_pkey" PRIMARY KEY ("circle_id","muted_user_id")
);

ALTER TABLE "circle_mutes" ADD CONSTRAINT "circle_mutes_circle_id_fkey"
  FOREIGN KEY ("circle_id") REFERENCES "circles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "circle_mutes" ADD CONSTRAINT "circle_mutes_muted_user_id_fkey"
  FOREIGN KEY ("muted_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "circle_mutes" ADD CONSTRAINT "circle_mutes_muted_by_user_id_fkey"
  FOREIGN KEY ("muted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731230000_phase8_messaging
-- ============================================================
-- Phase 8: connection-only direct messaging

CREATE TYPE "MessageStatus" AS ENUM ('ACTIVE', 'DELETED');

CREATE TABLE "conversations" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'DIRECT',
    "pair_key" BYTEA NOT NULL,
    "last_message_id" UUID,
    "last_message_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "conversations_kind_check" CHECK ("kind" = 'DIRECT')
);

CREATE UNIQUE INDEX "conversations_pair_key_key" ON "conversations"("pair_key");

CREATE TABLE "conversation_participants" (
    "conversation_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "left_at" TIMESTAMP(3),

    CONSTRAINT "conversation_participants_pkey" PRIMARY KEY ("conversation_id","user_id")
);

CREATE INDEX "conversation_participants_user_id_left_at_conversation_id_idx"
  ON "conversation_participants"("user_id", "left_at", "conversation_id");

CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "sender_user_id" UUID,
    "client_message_id" UUID NOT NULL,
    "body" TEXT,
    "status" "MessageStatus" NOT NULL DEFAULT 'ACTIVE',
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "messages_sender_user_id_client_message_id_key"
  ON "messages"("sender_user_id", "client_message_id");
CREATE INDEX "messages_conversation_id_created_at_id_idx"
  ON "messages"("conversation_id", "created_at" DESC, "id" DESC);

CREATE TABLE "message_reactions" (
    "message_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "emoji" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_reactions_pkey" PRIMARY KEY ("message_id","user_id","emoji")
);

ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_conversation_id_fkey"
  FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_fkey"
  FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_user_id_fkey"
  FOREIGN KEY ("sender_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "message_reactions" ADD CONSTRAINT "message_reactions_message_id_fkey"
  FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "message_reactions" ADD CONSTRAINT "message_reactions_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "conversations" ADD CONSTRAINT "conversations_last_message_id_fkey"
  FOREIGN KEY ("last_message_id") REFERENCES "messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731240000_phase9_notifications
-- ============================================================
-- Phase 9: notifications, email deliveries, and admin broadcasts

CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'CANCELLED');

CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "recipient_user_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "actor_user_id" UUID,
    "post_id" UUID,
    "comment_id" UUID,
    "connection_id" UUID,
    "circle_id" UUID,
    "circle_invite_id" UUID,
    "conversation_id" UUID,
    "event_id" UUID,
    "target_user_id" UUID,
    "title_key" TEXT NOT NULL,
    "body_key" TEXT NOT NULL,
    "template_params" JSONB NOT NULL DEFAULT '{}',
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "notifications_recipient_user_id_read_at_created_at_idx"
  ON "notifications"("recipient_user_id", "read_at", "created_at" DESC);

CREATE TABLE "email_deliveries" (
    "id" UUID NOT NULL,
    "recipient_user_id" UUID,
    "recipient_email_hash" BYTEA NOT NULL,
    "template_key" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "notification_id" UUID,
    "provider_message_id" TEXT,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "attempt_count" SMALLINT NOT NULL DEFAULT 0,
    "last_attempt_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "failed_at" TIMESTAMP(3),
    "error_code" TEXT,
    "deduplication_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_deliveries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "email_deliveries_deduplication_key_key" ON "email_deliveries"("deduplication_key");
CREATE UNIQUE INDEX "email_deliveries_provider_message_id_key" ON "email_deliveries"("provider_message_id");
CREATE INDEX "email_deliveries_status_created_at_idx" ON "email_deliveries"("status", "created_at");

CREATE TABLE "admin_broadcasts" (
    "id" UUID NOT NULL,
    "created_by_user_id" UUID,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "audience_type" TEXT NOT NULL,
    "audience_filter" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "idempotency_key" TEXT NOT NULL,
    "scheduled_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "recipient_count" INTEGER NOT NULL DEFAULT 0,
    "sent_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_broadcasts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "admin_broadcasts_created_by_user_id_idempotency_key_key"
  ON "admin_broadcasts"("created_by_user_id", "idempotency_key");

CREATE TABLE "broadcast_recipients" (
    "broadcast_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "notification_id" UUID,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "broadcast_recipients_pkey" PRIMARY KEY ("broadcast_id","user_id")
);

CREATE INDEX "broadcast_recipients_broadcast_id_status_idx" ON "broadcast_recipients"("broadcast_id", "status");

ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_user_id_fkey"
  FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actor_user_id_fkey"
  FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_post_id_fkey"
  FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_comment_id_fkey"
  FOREIGN KEY ("comment_id") REFERENCES "comments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_connection_id_fkey"
  FOREIGN KEY ("connection_id") REFERENCES "connections"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_circle_id_fkey"
  FOREIGN KEY ("circle_id") REFERENCES "circles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_circle_invite_id_fkey"
  FOREIGN KEY ("circle_invite_id") REFERENCES "circle_invites"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_conversation_id_fkey"
  FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_target_user_id_fkey"
  FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_recipient_user_id_fkey"
  FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_notification_id_fkey"
  FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "admin_broadcasts" ADD CONSTRAINT "admin_broadcasts_created_by_user_id_fkey"
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "broadcast_recipients" ADD CONSTRAINT "broadcast_recipients_broadcast_id_fkey"
  FOREIGN KEY ("broadcast_id") REFERENCES "admin_broadcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "broadcast_recipients" ADD CONSTRAINT "broadcast_recipients_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "broadcast_recipients" ADD CONSTRAINT "broadcast_recipients_notification_id_fkey"
  FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731250000_phase10_wellness
-- ============================================================
-- Phase 10: wellness mood check-ins

CREATE TABLE "wellness_checkins" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "mood" SMALLINT NOT NULL,
    "note_ciphertext" BYTEA,
    "note_key_version" TEXT,
    "note_nonce" BYTEA,
    "checked_in_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "local_date" DATE NOT NULL,
    "time_zone" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wellness_checkins_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "wellness_checkins_mood_check" CHECK ("mood" BETWEEN 1 AND 5)
);

CREATE UNIQUE INDEX "wellness_checkins_user_id_local_date_key" ON "wellness_checkins"("user_id", "local_date");
CREATE INDEX "wellness_checkins_user_id_checked_in_at_idx" ON "wellness_checkins"("user_id", "checked_in_at" DESC);

ALTER TABLE "wellness_checkins" ADD CONSTRAINT "wellness_checkins_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731260000_phase11_events
-- ============================================================
-- Phase 11: standalone events, RSVPs, and reminders

CREATE TYPE "EventStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CANCELLED');
CREATE TYPE "RsvpStatus" AS ENUM ('GOING', 'MAYBE', 'NOT_GOING');
CREATE TYPE "EventReminderKind" AS ENUM ('HOURS_24', 'HOURS_1');

CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "creator_user_id" UUID,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "time_zone" TEXT NOT NULL,
    "location_name" TEXT,
    "status" "EventStatus" NOT NULL DEFAULT 'PUBLISHED',
    "schedule_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "events_schedule_version_check" CHECK ("schedule_version" > 0),
    CONSTRAINT "events_time_check" CHECK ("ends_at" > "starts_at")
);

CREATE UNIQUE INDEX "events_slug_key" ON "events"("slug");
CREATE INDEX "events_status_starts_at_id_idx" ON "events"("status", "starts_at", "id");

ALTER TABLE "events" ADD CONSTRAINT "events_creator_user_id_fkey"
  FOREIGN KEY ("creator_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "event_schedule_versions" (
    "event_id" UUID NOT NULL,
    "schedule_version" INTEGER NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "time_zone" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_schedule_versions_pkey" PRIMARY KEY ("event_id", "schedule_version"),
    CONSTRAINT "event_schedule_versions_time_check" CHECK ("ends_at" > "starts_at")
);

ALTER TABLE "event_schedule_versions" ADD CONSTRAINT "event_schedule_versions_event_id_fkey"
  FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "event_rsvps" (
    "event_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "RsvpStatus" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_rsvps_pkey" PRIMARY KEY ("event_id", "user_id")
);

CREATE INDEX "event_rsvps_user_id_status_event_id_idx" ON "event_rsvps"("user_id", "status", "event_id");

ALTER TABLE "event_rsvps" ADD CONSTRAINT "event_rsvps_event_id_fkey"
  FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_rsvps" ADD CONSTRAINT "event_rsvps_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "event_reminders" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "EventReminderKind" NOT NULL,
    "schedule_version" INTEGER NOT NULL,
    "remind_at" TIMESTAMP(3) NOT NULL,
    "sent_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "email_delivery_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_reminders_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "event_reminders_event_id_user_id_kind_schedule_version_key"
  ON "event_reminders"("event_id", "user_id", "kind", "schedule_version");
CREATE INDEX "event_reminders_remind_at_idx" ON "event_reminders"("remind_at");

ALTER TABLE "event_reminders" ADD CONSTRAINT "event_reminders_event_id_fkey"
  FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_reminders" ADD CONSTRAINT "event_reminders_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_reminders" ADD CONSTRAINT "event_reminders_event_id_schedule_version_fkey"
  FOREIGN KEY ("event_id", "schedule_version") REFERENCES "event_schedule_versions"("event_id", "schedule_version")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_reminders" ADD CONSTRAINT "event_reminders_email_delivery_id_fkey"
  FOREIGN KEY ("email_delivery_id") REFERENCES "email_deliveries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "notifications" ADD CONSTRAINT "notifications_event_id_fkey"
  FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731270000_phase12_ava
-- ============================================================
-- Phase 12: Ava AI conversations, consent, and usage quota

CREATE TYPE "AiRole" AS ENUM ('USER', 'ASSISTANT');
CREATE TYPE "AiConsentType" AS ENUM ('AI_USE', 'PERSONALIZATION', 'CIRCLE_RECOMMENDATIONS');

CREATE TABLE "ai_consents" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "consent_type" "AiConsentType" NOT NULL,
    "document_version" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL,
    "revokes_consent_id" UUID,
    "source" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_consents_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ai_consents_user_id_consent_type_recorded_at_id_idx"
  ON "ai_consents"("user_id", "consent_type", "recorded_at" DESC, "id" DESC);

ALTER TABLE "ai_consents" ADD CONSTRAINT "ai_consents_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ai_consents" ADD CONSTRAINT "ai_consents_revokes_consent_id_fkey"
  FOREIGN KEY ("revokes_consent_id") REFERENCES "ai_consents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "ai_preferences" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "preference_key" TEXT NOT NULL,
    "value_ciphertext" BYTEA NOT NULL,
    "value_key_version" INTEGER NOT NULL,
    "value_nonce" BYTEA,
    "consent_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_preferences_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ai_preferences_user_id_preference_key_key"
  ON "ai_preferences"("user_id", "preference_key");

ALTER TABLE "ai_preferences" ADD CONSTRAINT "ai_preferences_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ai_preferences" ADD CONSTRAINT "ai_preferences_consent_id_fkey"
  FOREIGN KEY ("consent_id") REFERENCES "ai_consents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "ai_conversations" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title_ciphertext" BYTEA,
    "title_key_version" INTEGER,
    "title_nonce" BYTEA,
    "provider_conversation_ref" TEXT,
    "prompt_template_version" TEXT NOT NULL,
    "last_message_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_conversations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ai_conversations_user_id_last_message_at_idx"
  ON "ai_conversations"("user_id", "last_message_at" DESC);

ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ai_messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "role" "AiRole" NOT NULL,
    "content_ciphertext" BYTEA NOT NULL,
    "content_key_version" INTEGER NOT NULL,
    "content_nonce" BYTEA,
    "provider" TEXT,
    "model" TEXT,
    "provider_request_id" TEXT,
    "input_tokens" INTEGER,
    "output_tokens" INTEGER,
    "latency_ms" INTEGER,
    "consent_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_messages_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ai_messages_conversation_id_created_at_id_idx"
  ON "ai_messages"("conversation_id", "created_at", "id");

ALTER TABLE "ai_messages" ADD CONSTRAINT "ai_messages_conversation_id_fkey"
  FOREIGN KEY ("conversation_id") REFERENCES "ai_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ai_messages" ADD CONSTRAINT "ai_messages_consent_id_fkey"
  FOREIGN KEY ("consent_id") REFERENCES "ai_consents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ai_usage_daily" (
    "user_id" UUID NOT NULL,
    "usage_date" DATE NOT NULL,
    "accepted_message_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_usage_daily_pkey" PRIMARY KEY ("user_id", "usage_date"),
    CONSTRAINT "ai_usage_daily_count_check" CHECK ("accepted_message_count" BETWEEN 0 AND 50)
);

ALTER TABLE "ai_usage_daily" ADD CONSTRAINT "ai_usage_daily_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731280000_phase13_moderation
-- ============================================================
-- Phase 13: AI moderation-assist flags

CREATE TYPE "AiFlagStatus" AS ENUM ('OPEN', 'REVIEWED', 'DISMISSED', 'ACTIONED');

CREATE TABLE "ai_mod_flags" (
    "id" UUID NOT NULL,
    "post_id" UUID,
    "comment_id" UUID,
    "category" TEXT NOT NULL,
    "confidence" DECIMAL(5,4),
    "status" "AiFlagStatus" NOT NULL DEFAULT 'OPEN',
    "model_version" TEXT NOT NULL,
    "rationale_code" TEXT,
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "resolution_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_mod_flags_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ai_mod_flags_target_check" CHECK (
      ("post_id" IS NOT NULL AND "comment_id" IS NULL) OR
      ("post_id" IS NULL AND "comment_id" IS NOT NULL)
    ),
    CONSTRAINT "ai_mod_flags_confidence_check" CHECK (
      "confidence" IS NULL OR ("confidence" >= 0 AND "confidence" <= 1)
    )
);

CREATE INDEX "ai_mod_flags_status_created_at_idx" ON "ai_mod_flags"("status", "created_at");
CREATE INDEX "ai_mod_flags_post_id_idx" ON "ai_mod_flags"("post_id");
CREATE INDEX "ai_mod_flags_comment_id_idx" ON "ai_mod_flags"("comment_id");

ALTER TABLE "ai_mod_flags" ADD CONSTRAINT "ai_mod_flags_post_id_fkey"
  FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ai_mod_flags" ADD CONSTRAINT "ai_mod_flags_comment_id_fkey"
  FOREIGN KEY ("comment_id") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ai_mod_flags" ADD CONSTRAINT "ai_mod_flags_reviewed_by_user_id_fkey"
  FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731290000_phase14_resources
-- ============================================================
-- Phase 14: resource library and progress

CREATE TYPE "ResourceKind" AS ENUM ('ARTICLE', 'VIDEO', 'WORKSHEET');
CREATE TYPE "ResourceAccess" AS ENUM ('PUBLIC_FREE', 'MEMBER', 'PAID_ONCE');

CREATE TABLE "resources" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "kind" "ResourceKind" NOT NULL,
    "access" "ResourceAccess" NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "body_rich" JSONB,
    "body_plain" TEXT,
    "media_asset_id" UUID,
    "external_video_url" TEXT,
    "price_minor" BIGINT,
    "currency" CHAR(3),
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMP(3),
    "created_by_user_id" UUID,
    "updated_by_user_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resources_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "resources_status_check" CHECK ("status" IN ('DRAFT', 'PUBLISHED', 'ARCHIVED'))
);

CREATE UNIQUE INDEX "resources_slug_key" ON "resources"("slug");
CREATE INDEX "resources_status_access_published_at_idx" ON "resources"("status", "access", "published_at" DESC);
CREATE INDEX "resources_kind_status_idx" ON "resources"("kind", "status");

ALTER TABLE "resources" ADD CONSTRAINT "resources_media_asset_id_fkey"
  FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "resources" ADD CONSTRAINT "resources_created_by_user_id_fkey"
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "resources" ADD CONSTRAINT "resources_updated_by_user_id_fkey"
  FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "resource_progress" (
    "resource_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "progress_percent" INTEGER NOT NULL DEFAULT 0,
    "completed_at" TIMESTAMP(3),
    "last_position_seconds" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resource_progress_pkey" PRIMARY KEY ("resource_id", "user_id"),
    CONSTRAINT "resource_progress_percent_check" CHECK ("progress_percent" BETWEEN 0 AND 100),
    CONSTRAINT "resource_progress_position_check" CHECK ("last_position_seconds" IS NULL OR "last_position_seconds" >= 0)
);

CREATE INDEX "resource_progress_user_id_updated_at_idx" ON "resource_progress"("user_id", "updated_at" DESC);

ALTER TABLE "resource_progress" ADD CONSTRAINT "resource_progress_resource_id_fkey"
  FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "resource_progress" ADD CONSTRAINT "resource_progress_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731300000_phase15_payments
-- ============================================================
-- Phase 15: Stripe donations, resource purchases, and entitlements

CREATE TYPE "DonationFrequency" AS ENUM ('ONE_TIME', 'MONTHLY');
CREATE TYPE "DonationStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'FAILED', 'REFUNDED');
CREATE TYPE "PurchaseStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED');

CREATE TABLE "donations" (
    "id" UUID NOT NULL,
    "public_id" UUID NOT NULL,
    "user_id" UUID,
    "donor_reference" UUID NOT NULL,
    "frequency" "DonationFrequency" NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "DonationStatus" NOT NULL DEFAULT 'PENDING',
    "stripe_customer_id" TEXT,
    "stripe_checkout_session_id" TEXT,
    "stripe_payment_intent_id" TEXT,
    "stripe_subscription_id" TEXT,
    "idempotency_key" TEXT,
    "started_at" TIMESTAMP(3),
    "succeeded_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "refunded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "donations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "donations_amount_check" CHECK ("amount_minor" > 0)
);

CREATE UNIQUE INDEX "donations_public_id_key" ON "donations"("public_id");
CREATE UNIQUE INDEX "donations_stripe_checkout_session_id_key" ON "donations"("stripe_checkout_session_id");
CREATE UNIQUE INDEX "donations_stripe_payment_intent_id_key" ON "donations"("stripe_payment_intent_id");
CREATE UNIQUE INDEX "donations_stripe_subscription_id_key" ON "donations"("stripe_subscription_id");
CREATE INDEX "donations_status_created_at_idx" ON "donations"("status", "created_at");
CREATE INDEX "donations_user_id_created_at_idx" ON "donations"("user_id", "created_at");

ALTER TABLE "donations" ADD CONSTRAINT "donations_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "donation_payments" (
    "id" UUID NOT NULL,
    "donation_id" UUID NOT NULL,
    "stripe_invoice_id" TEXT,
    "stripe_payment_intent_id" TEXT,
    "amount_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" TEXT NOT NULL,
    "period_start" TIMESTAMP(3),
    "period_end" TIMESTAMP(3),
    "paid_at" TIMESTAMP(3),
    "refunded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "donation_payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "donation_payments_amount_check" CHECK ("amount_minor" > 0)
);

CREATE UNIQUE INDEX "donation_payments_stripe_invoice_id_key" ON "donation_payments"("stripe_invoice_id");
CREATE UNIQUE INDEX "donation_payments_stripe_payment_intent_id_key" ON "donation_payments"("stripe_payment_intent_id");
CREATE INDEX "donation_payments_donation_id_created_at_idx" ON "donation_payments"("donation_id", "created_at");

ALTER TABLE "donation_payments" ADD CONSTRAINT "donation_payments_donation_id_fkey"
  FOREIGN KEY ("donation_id") REFERENCES "donations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "resource_purchases" (
    "id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "user_id" UUID,
    "purchaser_reference" UUID NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "PurchaseStatus" NOT NULL DEFAULT 'PENDING',
    "stripe_checkout_session_id" TEXT,
    "stripe_payment_intent_id" TEXT,
    "price_snapshot" JSONB NOT NULL,
    "paid_at" TIMESTAMP(3),
    "refunded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resource_purchases_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "resource_purchases_amount_check" CHECK ("amount_minor" > 0)
);

CREATE UNIQUE INDEX "resource_purchases_stripe_checkout_session_id_key" ON "resource_purchases"("stripe_checkout_session_id");
CREATE UNIQUE INDEX "resource_purchases_stripe_payment_intent_id_key" ON "resource_purchases"("stripe_payment_intent_id");
CREATE INDEX "resource_purchases_user_id_status_created_at_idx" ON "resource_purchases"("user_id", "status", "created_at");
CREATE INDEX "resource_purchases_resource_id_status_idx" ON "resource_purchases"("resource_id", "status");

ALTER TABLE "resource_purchases" ADD CONSTRAINT "resource_purchases_resource_id_fkey"
  FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "resource_purchases" ADD CONSTRAINT "resource_purchases_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "resource_entitlements" (
    "id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "purchase_id" UUID NOT NULL,
    "granted_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "revocation_reason" TEXT,

    CONSTRAINT "resource_entitlements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "resource_entitlements_purchase_id_key" ON "resource_entitlements"("purchase_id");
CREATE UNIQUE INDEX "resource_entitlements_resource_id_user_id_key" ON "resource_entitlements"("resource_id", "user_id");

ALTER TABLE "resource_entitlements" ADD CONSTRAINT "resource_entitlements_resource_id_fkey"
  FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "resource_entitlements" ADD CONSTRAINT "resource_entitlements_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "resource_entitlements" ADD CONSTRAINT "resource_entitlements_purchase_id_fkey"
  FOREIGN KEY ("purchase_id") REFERENCES "resource_purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "stripe_events" (
    "id" UUID NOT NULL,
    "stripe_event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "api_version" TEXT,
    "object_id" TEXT,
    "livemode" BOOLEAN NOT NULL DEFAULT false,
    "payload" JSONB NOT NULL,
    "provider_created_at" TIMESTAMP(3) NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),
    "processing_attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error_code" TEXT,

    CONSTRAINT "stripe_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "stripe_events_stripe_event_id_key" ON "stripe_events"("stripe_event_id");
CREATE INDEX "stripe_events_processed_at_received_at_idx" ON "stripe_events"("processed_at", "received_at");

-- ============================================================
-- Migration: 20260731400000_phase16_blog
-- ============================================================
-- CreateEnum
CREATE TYPE "BlogStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "blog_posts" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "excerpt" TEXT NOT NULL,
    "body_rich" JSONB NOT NULL,
    "body_plain" TEXT NOT NULL,
    "hero_media_id" UUID,
    "status" "BlogStatus" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMP(3),
    "scheduled_at" TIMESTAMP(3),
    "created_by_user_id" UUID,
    "updated_by_user_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "blog_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blog_categories" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "blog_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blog_tags" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "blog_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blog_post_categories" (
    "blog_post_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,

    CONSTRAINT "blog_post_categories_pkey" PRIMARY KEY ("blog_post_id","category_id")
);

-- CreateTable
CREATE TABLE "blog_post_tags" (
    "blog_post_id" UUID NOT NULL,
    "tag_id" UUID NOT NULL,

    CONSTRAINT "blog_post_tags_pkey" PRIMARY KEY ("blog_post_id","tag_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "blog_posts_slug_key" ON "blog_posts"("slug");

-- CreateIndex
CREATE INDEX "blog_posts_status_published_at_idx" ON "blog_posts"("status", "published_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "blog_categories_slug_key" ON "blog_categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "blog_categories_name_key" ON "blog_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "blog_tags_slug_key" ON "blog_tags"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "blog_tags_name_key" ON "blog_tags"("name");

-- CreateIndex
CREATE INDEX "blog_post_categories_category_id_blog_post_id_idx" ON "blog_post_categories"("category_id", "blog_post_id");

-- CreateIndex
CREATE INDEX "blog_post_tags_tag_id_blog_post_id_idx" ON "blog_post_tags"("tag_id", "blog_post_id");

-- AddForeignKey
ALTER TABLE "blog_posts" ADD CONSTRAINT "blog_posts_hero_media_id_fkey" FOREIGN KEY ("hero_media_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blog_posts" ADD CONSTRAINT "blog_posts_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blog_posts" ADD CONSTRAINT "blog_posts_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blog_post_categories" ADD CONSTRAINT "blog_post_categories_blog_post_id_fkey" FOREIGN KEY ("blog_post_id") REFERENCES "blog_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blog_post_categories" ADD CONSTRAINT "blog_post_categories_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "blog_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blog_post_tags" ADD CONSTRAINT "blog_post_tags_blog_post_id_fkey" FOREIGN KEY ("blog_post_id") REFERENCES "blog_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blog_post_tags" ADD CONSTRAINT "blog_post_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "blog_tags"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731500000_phase17_analytics
-- ============================================================
-- CreateEnum
CREATE TYPE "AnalyticsExportStatus" AS ENUM ('PENDING', 'PROCESSING', 'READY', 'FAILED', 'EXPIRED');

-- CreateTable
CREATE TABLE "analytics_event_definitions" (
    "key" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "allowed_properties" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "analytics_event_definitions_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "analytics_event_dedup" (
    "id" UUID NOT NULL,
    "first_occurred_at" TIMESTAMP(3) NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analytics_event_dedup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics_events" (
    "id" UUID NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "event_key" TEXT NOT NULL,
    "event_version" INTEGER NOT NULL,
    "user_id" UUID,
    "anonymous_id_hash" BYTEA,
    "session_id_hash" BYTEA,
    "properties" JSONB NOT NULL DEFAULT '{}',
    "source" TEXT NOT NULL,
    "request_id" TEXT,

    CONSTRAINT "analytics_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics_daily_aggregates" (
    "metric_date" DATE NOT NULL,
    "metric_key" TEXT NOT NULL,
    "dimension_key" TEXT NOT NULL DEFAULT 'all',
    "dimension_value" TEXT NOT NULL DEFAULT 'all',
    "value_numeric" DECIMAL(20,4) NOT NULL,
    "computed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source_window_end" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "analytics_daily_aggregates_pkey" PRIMARY KEY ("metric_date","metric_key","dimension_key","dimension_value")
);

-- CreateTable
CREATE TABLE "analytics_exports" (
    "id" UUID NOT NULL,
    "requested_by_user_id" UUID,
    "report_type" TEXT NOT NULL,
    "filters" JSONB NOT NULL,
    "status" "AnalyticsExportStatus" NOT NULL DEFAULT 'PENDING',
    "object_key" TEXT,
    "expires_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "analytics_exports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "analytics_events_event_key_occurred_at_idx" ON "analytics_events"("event_key", "occurred_at");

-- CreateIndex
CREATE INDEX "analytics_events_user_id_occurred_at_idx" ON "analytics_events"("user_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "analytics_exports_object_key_key" ON "analytics_exports"("object_key");

-- CreateIndex
CREATE UNIQUE INDEX "analytics_exports_requested_by_user_id_idempotency_key_key" ON "analytics_exports"("requested_by_user_id", "idempotency_key");

-- AddForeignKey
ALTER TABLE "analytics_events" ADD CONSTRAINT "analytics_events_event_key_fkey" FOREIGN KEY ("event_key") REFERENCES "analytics_event_definitions"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analytics_events" ADD CONSTRAINT "analytics_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analytics_exports" ADD CONSTRAINT "analytics_exports_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================================
-- Migration: 20260731600000_phase18_migration
-- ============================================================
-- CreateEnum
CREATE TYPE "MigrationEntityType" AS ENUM ('USER', 'CIRCLE', 'POST', 'COMMENT', 'BLOG_POST', 'MEDIA');

-- CreateEnum
CREATE TYPE "MigrationMapStatus" AS ENUM ('PENDING', 'IMPORTED', 'SKIPPED', 'FAILED');

-- CreateEnum
CREATE TYPE "MigrationRunStatus" AS ENUM ('RUNNING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "migration_runs" (
    "id" UUID NOT NULL,
    "source_system" TEXT NOT NULL,
    "dry_run" BOOLEAN NOT NULL DEFAULT false,
    "status" "MigrationRunStatus" NOT NULL DEFAULT 'RUNNING',
    "counts" JSONB NOT NULL DEFAULT '{}',
    "error_code" TEXT,
    "started_by_user_id" UUID,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "migration_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "migration_source_maps" (
    "id" UUID NOT NULL,
    "run_id" UUID,
    "entity_type" "MigrationEntityType" NOT NULL,
    "source_system" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "target_id" UUID,
    "checksum" TEXT,
    "status" "MigrationMapStatus" NOT NULL DEFAULT 'PENDING',
    "error_code" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "migration_source_maps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legacy_redirects" (
    "id" UUID NOT NULL,
    "source_path" TEXT NOT NULL,
    "target_path" TEXT NOT NULL,
    "status_code" INTEGER NOT NULL DEFAULT 301,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "legacy_redirects_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "migration_runs_status_started_at_idx" ON "migration_runs"("status", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "migration_source_maps_source_system_entity_type_source_id_key" ON "migration_source_maps"("source_system", "entity_type", "source_id");

-- CreateIndex
CREATE INDEX "migration_source_maps_entity_type_status_idx" ON "migration_source_maps"("entity_type", "status");

-- CreateIndex
CREATE INDEX "migration_source_maps_run_id_idx" ON "migration_source_maps"("run_id");

-- CreateIndex
CREATE UNIQUE INDEX "legacy_redirects_source_path_key" ON "legacy_redirects"("source_path");

-- AddForeignKey
ALTER TABLE "migration_runs" ADD CONSTRAINT "migration_runs_started_by_user_id_fkey" FOREIGN KEY ("started_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "migration_source_maps" ADD CONSTRAINT "migration_source_maps_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "migration_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
