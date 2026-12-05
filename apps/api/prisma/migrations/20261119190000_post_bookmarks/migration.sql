-- CreateTable
CREATE TABLE IF NOT EXISTS "post_bookmarks" (
    "user_id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_bookmarks_pkey" PRIMARY KEY ("user_id","post_id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "post_bookmarks_user_id_created_at_idx" ON "post_bookmarks"("user_id", "created_at" DESC);

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'post_bookmarks_user_id_fkey'
  ) THEN
    ALTER TABLE "post_bookmarks"
      ADD CONSTRAINT "post_bookmarks_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'post_bookmarks_post_id_fkey'
  ) THEN
    ALTER TABLE "post_bookmarks"
      ADD CONSTRAINT "post_bookmarks_post_id_fkey"
      FOREIGN KEY ("post_id") REFERENCES "posts"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
