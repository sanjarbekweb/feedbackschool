-- Students are no longer anonymous to staff (owner decision 2026-12-10): the bot asks name + class once.
-- Additive and nullable, so the previous release keeps running during deploy.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "fullName" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "className" TEXT;
