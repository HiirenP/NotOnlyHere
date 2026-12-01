-- Design feedback: founding members, onboarding, referrals, member content reports

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_founding_member" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "onboarding_completed_at" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "referral_attributions" (
    "id" UUID NOT NULL,
    "referrer_user_id" UUID NOT NULL,
    "referee_user_id" UUID NOT NULL,
    "referral_code" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referral_attributions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "referral_attributions_referee_user_id_key" ON "referral_attributions"("referee_user_id");
CREATE INDEX IF NOT EXISTS "referral_attributions_referrer_user_id_created_at_idx" ON "referral_attributions"("referrer_user_id", "created_at");
CREATE INDEX IF NOT EXISTS "referral_attributions_referral_code_idx" ON "referral_attributions"("referral_code");

DO $$ BEGIN
  ALTER TABLE "referral_attributions" ADD CONSTRAINT "referral_attributions_referrer_user_id_fkey" FOREIGN KEY ("referrer_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "referral_attributions" ADD CONSTRAINT "referral_attributions_referee_user_id_fkey" FOREIGN KEY ("referee_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "content_reports" (
    "id" UUID NOT NULL,
    "reporter_user_id" UUID NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_reports_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "content_reports_status_created_at_idx" ON "content_reports"("status", "created_at");
CREATE INDEX IF NOT EXISTS "content_reports_target_type_target_id_idx" ON "content_reports"("target_type", "target_id");
CREATE INDEX IF NOT EXISTS "content_reports_reporter_user_id_idx" ON "content_reports"("reporter_user_id");

DO $$ BEGIN
  ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_reporter_user_id_fkey" FOREIGN KEY ("reporter_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
