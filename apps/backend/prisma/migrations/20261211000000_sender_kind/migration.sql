-- Parents and teachers write through the same bot as students (owner, 2026-12-11).
-- "kind" says who the person is; "childName" is the parent's child (the child's class goes in "className").
-- Additive and nullable, so the previous release keeps running during deploy.
DO $$ BEGIN
  CREATE TYPE "PersonKind" AS ENUM ('STUDENT', 'PARENT', 'TEACHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "kind" "PersonKind";
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "childName" TEXT;

-- Everyone who already gave a name and class before this change wrote as a student.
UPDATE "users" SET "kind" = 'STUDENT'
WHERE "kind" IS NULL AND "role" = 'STUDENT' AND "fullName" IS NOT NULL AND "className" IS NOT NULL;
