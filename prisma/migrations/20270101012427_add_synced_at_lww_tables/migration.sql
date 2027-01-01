-- AlterTable
ALTER TABLE "Binder" ADD COLUMN     "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "BinderEntry" ADD COLUMN     "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "ShowcaseCard" ADD COLUMN     "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "Binder_userId_syncedAt_idx" ON "Binder"("userId", "syncedAt");

-- CreateIndex
CREATE INDEX "BinderEntry_binderId_syncedAt_idx" ON "BinderEntry"("binderId", "syncedAt");

-- CreateIndex
CREATE INDEX "ShowcaseCard_userId_syncedAt_idx" ON "ShowcaseCard"("userId", "syncedAt");
