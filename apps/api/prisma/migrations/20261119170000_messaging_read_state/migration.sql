-- Per-participant read cursor for unread counts
ALTER TABLE "conversation_participants" ADD COLUMN IF NOT EXISTS "last_read_at" TIMESTAMP(3);
