-- AlterTable: Add R2-cached OG image keys & timestamps for public profiles, wishlists, and binders
ALTER TABLE "user"
    ADD COLUMN "ogProfileImageKey" TEXT,
    ADD COLUMN "ogProfileImageUpdatedAt" TIMESTAMP(3),
    ADD COLUMN "ogWishlistImageKey" TEXT,
    ADD COLUMN "ogWishlistImageUpdatedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Binder"
    ADD COLUMN "ogImageKey" TEXT,
    ADD COLUMN "ogImageUpdatedAt" TIMESTAMP(3);
