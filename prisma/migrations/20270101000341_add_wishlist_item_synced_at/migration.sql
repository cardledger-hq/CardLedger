-- AlterTable
ALTER TABLE "WishlistItem" ADD COLUMN     "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "WishlistItem_userId_syncedAt_idx" ON "WishlistItem"("userId", "syncedAt");
