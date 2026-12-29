-- CreateTable: Dedicated R2-cached OG image lookup table (decoupled from User/Binder)
CREATE TABLE "OgImageCache" (
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "imageKey" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OgImageCache_pkey" PRIMARY KEY ("entityType", "entityId")
);

-- CreateIndex
CREATE INDEX "OgImageCache_updatedAt_idx" ON "OgImageCache"("updatedAt");
