-- CreateEnum
CREATE TYPE "ProfileSectionVisibility" AS ENUM ('INHERIT_PROFILE', 'PUBLIC', 'PRIVATE');

-- AlterTable: Extend user with profile, privacy, card-art avatar, username cooldown, and featured binder
ALTER TABLE "user"
    ADD COLUMN "usernameUpdatedAt" TIMESTAMP(3),
    ADD COLUMN "bio" TEXT,
    ADD COLUMN "socialHandles" JSONB,
    ADD COLUMN "isProfilePublic" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "wishlistVisibility" "ProfileSectionVisibility" NOT NULL DEFAULT 'INHERIT_PROFILE',
    ADD COLUMN "tradeListVisibility" "ProfileSectionVisibility" NOT NULL DEFAULT 'INHERIT_PROFILE',
    ADD COLUMN "portfolioVisibility" "ProfileSectionVisibility" NOT NULL DEFAULT 'INHERIT_PROFILE',
    ADD COLUMN "showPortfolioCostBasis" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "avatarCardId" TEXT,
    ADD COLUMN "avatarCrop" JSONB,
    ADD COLUMN "showcaseBinderId" TEXT;

-- AddConstraint: Keep bio non-blank when present and capped at 200 characters
ALTER TABLE "user"
    ADD CONSTRAINT "user_bio_check" CHECK (
        "bio" IS NULL OR (btrim("bio") <> '' AND char_length("bio") <= 200)
    );

-- CreateTable: ShowcaseCard (up to 4 pinned owned spotlight cards per user)
CREATE TABLE "ShowcaseCard" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    "slotIndex" INTEGER NOT NULL,
    "collectionEntryId" TEXT NOT NULL,

    CONSTRAINT "ShowcaseCard_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ShowcaseCard_slotIndex_check" CHECK ("slotIndex" >= 0 AND "slotIndex" <= 3)
);

-- CreateIndex: user
CREATE UNIQUE INDEX "user_username_lower_key" ON "user"(lower("username")) WHERE "username" IS NOT NULL;
CREATE INDEX "user_avatarCardId_idx" ON "user"("avatarCardId");
CREATE INDEX "user_showcaseBinderId_idx" ON "user"("showcaseBinderId");

-- CreateIndex: CollectionEntry fast lookup for For Trade / Sale tab
CREATE INDEX "CollectionEntry_userId_tradeStatus_idx" ON "CollectionEntry"("userId", "tradeStatus");

-- CreateIndex: ShowcaseCard
CREATE UNIQUE INDEX "ShowcaseCard_userId_slotIndex_key" ON "ShowcaseCard"("userId", "slotIndex");
CREATE UNIQUE INDEX "ShowcaseCard_userId_collectionEntryId_key" ON "ShowcaseCard"("userId", "collectionEntryId");
CREATE INDEX "ShowcaseCard_userId_idx" ON "ShowcaseCard"("userId");
CREATE INDEX "ShowcaseCard_userId_updatedAt_idx" ON "ShowcaseCard"("userId", "updatedAt");
CREATE INDEX "ShowcaseCard_collectionEntryId_idx" ON "ShowcaseCard"("collectionEntryId");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_avatarCardId_fkey" FOREIGN KEY ("avatarCardId") REFERENCES "Card"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "user" ADD CONSTRAINT "user_showcaseBinderId_fkey" FOREIGN KEY ("showcaseBinderId") REFERENCES "Binder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ShowcaseCard" ADD CONSTRAINT "ShowcaseCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShowcaseCard" ADD CONSTRAINT "ShowcaseCard_collectionEntryId_fkey" FOREIGN KEY ("collectionEntryId") REFERENCES "CollectionEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
