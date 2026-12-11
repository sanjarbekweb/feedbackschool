-- Additive: members of the teachers' Telegram group, remembered so the bot need not ask Telegram each time.
CREATE TABLE "group_members" (
    "telegramId" TEXT NOT NULL,
    "name" TEXT,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "group_members_pkey" PRIMARY KEY ("telegramId")
);

CREATE INDEX "group_members_isAdmin_idx" ON "group_members"("isAdmin");
