-- The unified bot uses messages."readAt" on STAFF messages as "delivered to the student".
-- Replies sent before this release were already notified, so mark them delivered once;
-- otherwise the next reply in an old conversation would re-send them. Data-only, idempotent.
UPDATE "messages" SET "readAt" = "createdAt" WHERE "senderType" = 'STAFF' AND "readAt" IS NULL;
