-- CreateTable: First-party per-user UTC daily activity rollup (no IP/UA/clickstream PII)
CREATE TABLE "UserActivityDay" (
    "userId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "didMutate" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "UserActivityDay_pkey" PRIMARY KEY ("userId", "day")
);

-- CreateIndex
CREATE INDEX "UserActivityDay_day_idx" ON "UserActivityDay"("day");
CREATE INDEX "UserActivityDay_lastSeenAt_idx" ON "UserActivityDay"("lastSeenAt");

-- AddForeignKey
ALTER TABLE "UserActivityDay"
    ADD CONSTRAINT "UserActivityDay_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "user"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Idempotent historical backfill from existing user, session, and domain timestamps.
-- Prisma stores DateTime columns in TIMESTAMP(3) (UTC wall clock), so ::date yields the UTC day.
INSERT INTO "UserActivityDay" ("userId", "day", "firstSeenAt", "lastSeenAt", "didMutate")
SELECT
    events."userId",
    events."ts"::date AS "day",
    MIN(events."ts") AS "firstSeenAt",
    MAX(events."ts") AS "lastSeenAt",
    BOOL_OR(events."didMutate") AS "didMutate"
FROM (
    SELECT "id" AS "userId", "createdAt" AS "ts", false AS "didMutate" FROM "user"
    UNION ALL
    SELECT "userId", "createdAt" AS "ts", false AS "didMutate" FROM "session"
    UNION ALL
    SELECT "userId", "updatedAt" AS "ts", false AS "didMutate" FROM "session"
    UNION ALL
    SELECT "userId", "createdAt" AS "ts", true AS "didMutate" FROM "CollectionEntry"
    UNION ALL
    SELECT "userId", "updatedAt" AS "ts", true AS "didMutate" FROM "CollectionEntry"
    UNION ALL
    SELECT "userId", "createdAt" AS "ts", true AS "didMutate" FROM "Binder"
    UNION ALL
    SELECT "userId", "updatedAt" AS "ts", true AS "didMutate" FROM "Binder"
    UNION ALL
    SELECT "userId", "createdAt" AS "ts", true AS "didMutate" FROM "WishlistItem"
    UNION ALL
    SELECT "userId", "updatedAt" AS "ts", true AS "didMutate" FROM "WishlistItem"
) AS events
INNER JOIN "user" u ON u."id" = events."userId"
WHERE events."ts" IS NOT NULL
GROUP BY events."userId", events."ts"::date
ON CONFLICT ("userId", "day") DO UPDATE
SET
    "firstSeenAt" = LEAST("UserActivityDay"."firstSeenAt", EXCLUDED."firstSeenAt"),
    "lastSeenAt" = GREATEST("UserActivityDay"."lastSeenAt", EXCLUDED."lastSeenAt"),
    "didMutate" = "UserActivityDay"."didMutate" OR EXCLUDED."didMutate";
