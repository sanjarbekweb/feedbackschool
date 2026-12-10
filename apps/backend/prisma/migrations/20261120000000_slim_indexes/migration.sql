-- Drop indexes fully covered by composite indexes (faster writes, less disk).
DROP INDEX IF EXISTS "conversations_status_idx";
DROP INDEX IF EXISTS "conversations_studentId_idx";
DROP INDEX IF EXISTS "conversations_lastMessageAt_idx";
DROP INDEX IF EXISTS "conversations_category_idx";
DROP INDEX IF EXISTS "messages_conversationId_idx";
DROP INDEX IF EXISTS "messages_createdAt_idx";

-- Calendar / date filters and "newest" sorting range-scan createdAt.
CREATE INDEX IF NOT EXISTS "conversations_recipientRoleId_createdAt_idx" ON "conversations"("recipientRoleId", "createdAt");
CREATE INDEX IF NOT EXISTS "conversations_createdAt_idx" ON "conversations"("createdAt");

-- Lets the housekeeping job find dead notification jobs cheaply.
CREATE INDEX IF NOT EXISTS "notification_jobs_attempts_idx" ON "notification_jobs"("attempts");

-- One-off cleanup of rows that were never going to be read again.
DELETE FROM "bot_sessions" WHERE "expiresAt" < NOW();
DELETE FROM "notification_jobs" WHERE "attempts" >= 12;
