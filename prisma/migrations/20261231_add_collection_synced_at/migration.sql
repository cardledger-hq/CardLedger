-- Adds a dedicated delta-sync cursor to CollectionEntry.
--
-- `updatedAt` is frozen for curation/private edits (highlight rank, cert, cost
-- basis, custom slab value) because it doubles as the public listing-recency
-- signal ("Updated 3d ago"). `pullChanges` used to filter on `updatedAt`, so
-- those edits never propagated to other devices. `syncedAt` auto-advances on
-- every write and becomes the sync cursor instead. (A3)

-- AlterTable
ALTER TABLE "CollectionEntry" ADD COLUMN "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Backfill from updatedAt so existing client sync cursors stay valid.
-- (Pre-existing frozen edits remain lost for incremental pulls; clients
-- recover them on the next full initialize.)
UPDATE "CollectionEntry" SET "syncedAt" = "updatedAt";

-- CreateIndex
CREATE INDEX "CollectionEntry_userId_syncedAt_idx" ON "CollectionEntry"("userId", "syncedAt");
