-- AlterTable
ALTER TABLE "content_reports" ADD COLUMN IF NOT EXISTS "reviewed_by_user_id" UUID;
ALTER TABLE "content_reports" ADD COLUMN IF NOT EXISTS "reviewed_at" TIMESTAMP(3);
ALTER TABLE "content_reports" ADD COLUMN IF NOT EXISTS "resolution_note" TEXT;

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'content_reports_reviewed_by_user_id_fkey'
  ) THEN
    ALTER TABLE "content_reports"
      ADD CONSTRAINT "content_reports_reviewed_by_user_id_fkey"
      FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
