-- Repair migration: CollectionEntry gained trade-status / soft-delete / audit
-- columns (tradeStatus, askingPrice, tradeNote, deletedAt, updatedAt) through
-- live schema drift — the feature shipped without a committed migration. The
-- live databases have the columns, but the migration history cannot reproduce
-- them: fresh replay (Prisma shadow DB for `migrate dev`, or `migrate deploy`
-- onto an empty database) fails in 20261229_add_user_activity_day's backfill,
-- which selects "CollectionEntry"."updatedAt".
--
-- Idempotent (IF NOT EXISTS) because every existing database already has
-- these columns: there, this is a no-op recorded as applied.

ALTER TABLE "CollectionEntry"
    ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "tradeStatus" "TradeStatus" NOT NULL DEFAULT 'NONE',
    ADD COLUMN IF NOT EXISTS "askingPrice" DECIMAL(12, 6),
    ADD COLUMN IF NOT EXISTS "tradeNote" TEXT;

CREATE INDEX IF NOT EXISTS "CollectionEntry_userId_tradeStatus_idx" ON "CollectionEntry"("userId", "tradeStatus");
CREATE INDEX IF NOT EXISTS "CollectionEntry_updatedAt_idx" ON "CollectionEntry"("updatedAt");
