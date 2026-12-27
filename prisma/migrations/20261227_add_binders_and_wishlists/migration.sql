-- CreateEnum
CREATE TYPE "TradeStatus" AS ENUM ('NONE', 'FOR_TRADE', 'FOR_SALE', 'FOR_TRADE_OR_SALE');

-- CreateEnum
CREATE TYPE "BinderVisibility" AS ENUM ('PRIVATE', 'PUBLIC');

-- CreateEnum
CREATE TYPE "WishlistIntent" AS ENUM ('NONE', 'WANT_TO_BUY', 'WANT_TO_TRADE', 'WTB_OR_WTT');

-- AlterTable: Add trade status, optional asking price (USD), and trade note to CollectionEntry
ALTER TABLE "CollectionEntry"
    ADD COLUMN "tradeStatus" "TradeStatus" NOT NULL DEFAULT 'NONE',
    ADD COLUMN "askingPrice" DECIMAL(12, 6),
    ADD COLUMN "tradeNote" TEXT;

-- AddConstraint: Enforce non-negative asking price (only when marked for trade/sale) and non-blank trade note
ALTER TABLE "CollectionEntry"
    ADD CONSTRAINT "CollectionEntry_trade_check" CHECK (
        ("askingPrice" IS NULL OR ("askingPrice" >= 0 AND "tradeStatus" <> 'NONE'))
        AND ("tradeNote" IS NULL OR btrim("tradeNote") <> '')
    );

-- CreateTable: Binder
CREATE TABLE "Binder" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "visibility" "BinderVisibility" NOT NULL DEFAULT 'PRIVATE',
    "cols" INTEGER NOT NULL DEFAULT 3,
    "rows" INTEGER NOT NULL DEFAULT 3,
    "hidePrices" BOOLEAN NOT NULL DEFAULT false,
    "color" TEXT,
    "coverCardId" TEXT,
    "coverCrop" JSONB,

    CONSTRAINT "Binder_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Binder_dimensions_check" CHECK (
        ("cols" = 2 AND "rows" = 2)
        OR ("cols" = 3 AND "rows" = 3)
        OR ("cols" = 4 AND "rows" = 3)
    ),
    CONSTRAINT "Binder_name_slug_check" CHECK (
        btrim("name") <> ''
        AND btrim("slug") <> ''
        AND lower("slug") <> 'wishlist'
    )
);

-- CreateTable: BinderEntry
CREATE TABLE "BinderEntry" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    "binderId" TEXT NOT NULL,
    "slotIndex" INTEGER NOT NULL,
    "collectionEntryId" TEXT,
    "cardId" TEXT,
    "desiredVariant" "CardVariant",
    "desiredCondition" "CardCondition",
    "desiredGradingCompany" "GradingCompany",
    "desiredGrade" TEXT,
    "note" TEXT,

    CONSTRAINT "BinderEntry_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "BinderEntry_slotIndex_check" CHECK ("slotIndex" >= 0),
    CONSTRAINT "BinderEntry_note_check" CHECK ("note" IS NULL OR btrim("note") <> ''),
    CONSTRAINT "BinderEntry_slot_kind_check" CHECK (
        (
            "collectionEntryId" IS NOT NULL
            AND "cardId" IS NULL
            AND "desiredVariant" IS NULL
            AND "desiredCondition" IS NULL
            AND "desiredGradingCompany" IS NULL
            AND "desiredGrade" IS NULL
        )
        OR (
            "collectionEntryId" IS NULL
            AND "cardId" IS NOT NULL
            AND (
                (
                    ("desiredCondition" IS NULL OR "desiredCondition" = 'nearMint')
                    AND "desiredGradingCompany" IS NULL
                    AND "desiredGrade" IS NULL
                )
                OR (
                    "desiredCondition" = 'graded'
                    AND (
                        ("desiredGradingCompany" IS NULL AND "desiredGrade" IS NULL)
                        OR (
                            "desiredGradingCompany" IS NOT NULL
                            AND (
                                "desiredGrade" IS NULL
                                OR (
                                    "desiredGradingCompany" = 'PSA'
                                    AND "desiredGrade" IN ('10', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', 'AUTH')
                                )
                                OR (
                                    "desiredGradingCompany" = 'BGS'
                                    AND "desiredGrade" IN ('10-BL', '10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', 'AUTH')
                                )
                                OR (
                                    "desiredGradingCompany" = 'CGC'
                                    AND "desiredGrade" IN ('10-P', '10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', 'AUTH')
                                )
                                OR (
                                    "desiredGradingCompany" = 'SGC'
                                    AND "desiredGrade" IN ('10-P', '10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', 'AUTH')
                                )
                                OR (
                                    "desiredGradingCompany" = 'TAG'
                                    AND "desiredGrade" IN ('10-P', '10', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1')
                                )
                            )
                        )
                    )
                )
            )
        )
    )
);

-- CreateTable: WishlistItem
CREATE TABLE "WishlistItem" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    "userId" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "desiredVariant" "CardVariant",
    "desiredCondition" "CardCondition",
    "desiredGradingCompany" "GradingCompany",
    "desiredGrade" TEXT,
    "intent" "WishlistIntent" NOT NULL DEFAULT 'NONE',
    "note" TEXT,
    "targetPrice" DECIMAL(12, 6),
    "notifyEmail" BOOLEAN NOT NULL DEFAULT false,
    "lastNotifiedAt" TIMESTAMP(3),

    CONSTRAINT "WishlistItem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WishlistItem_targetPrice_check" CHECK ("targetPrice" IS NULL OR "targetPrice" >= 0),
    CONSTRAINT "WishlistItem_note_check" CHECK ("note" IS NULL OR btrim("note") <> ''),
    CONSTRAINT "WishlistItem_desired_grading_check" CHECK (
        (
            ("desiredCondition" IS NULL OR "desiredCondition" = 'nearMint')
            AND "desiredGradingCompany" IS NULL
            AND "desiredGrade" IS NULL
        )
        OR (
            "desiredCondition" = 'graded'
            AND (
                ("desiredGradingCompany" IS NULL AND "desiredGrade" IS NULL)
                OR (
                    "desiredGradingCompany" IS NOT NULL
                    AND (
                        "desiredGrade" IS NULL
                        OR (
                            "desiredGradingCompany" = 'PSA'
                            AND "desiredGrade" IN ('10', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', 'AUTH')
                        )
                        OR (
                            "desiredGradingCompany" = 'BGS'
                            AND "desiredGrade" IN ('10-BL', '10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', 'AUTH')
                        )
                        OR (
                            "desiredGradingCompany" = 'CGC'
                            AND "desiredGrade" IN ('10-P', '10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', 'AUTH')
                        )
                        OR (
                            "desiredGradingCompany" = 'SGC'
                            AND "desiredGrade" IN ('10-P', '10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', 'AUTH')
                        )
                        OR (
                            "desiredGradingCompany" = 'TAG'
                            AND "desiredGrade" IN ('10-P', '10', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1')
                        )
                    )
                )
            )
        )
    )
);

-- CreateIndex: Binder
CREATE INDEX "Binder_userId_idx" ON "Binder"("userId");
CREATE INDEX "Binder_userId_updatedAt_idx" ON "Binder"("userId", "updatedAt");
CREATE INDEX "Binder_coverCardId_idx" ON "Binder"("coverCardId");
CREATE UNIQUE INDEX "Binder_userId_slug_active_key" ON "Binder"("userId", "slug") WHERE "deletedAt" IS NULL;

-- CreateIndex: BinderEntry
CREATE INDEX "BinderEntry_binderId_idx" ON "BinderEntry"("binderId");
CREATE INDEX "BinderEntry_binderId_updatedAt_idx" ON "BinderEntry"("binderId", "updatedAt");
CREATE INDEX "BinderEntry_collectionEntryId_idx" ON "BinderEntry"("collectionEntryId");
CREATE INDEX "BinderEntry_cardId_idx" ON "BinderEntry"("cardId");
CREATE UNIQUE INDEX "BinderEntry_binderId_slotIndex_active_key" ON "BinderEntry"("binderId", "slotIndex") WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX "BinderEntry_binderId_collectionEntryId_active_key" ON "BinderEntry"("binderId", "collectionEntryId") WHERE "deletedAt" IS NULL AND "collectionEntryId" IS NOT NULL;

-- CreateIndex: WishlistItem
CREATE INDEX "WishlistItem_userId_idx" ON "WishlistItem"("userId");
CREATE INDEX "WishlistItem_userId_cardId_idx" ON "WishlistItem"("userId", "cardId");
CREATE INDEX "WishlistItem_userId_updatedAt_idx" ON "WishlistItem"("userId", "updatedAt");
CREATE INDEX "WishlistItem_cardId_idx" ON "WishlistItem"("cardId");

-- AddForeignKey
ALTER TABLE "Binder" ADD CONSTRAINT "Binder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Binder" ADD CONSTRAINT "Binder_coverCardId_fkey" FOREIGN KEY ("coverCardId") REFERENCES "Card"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BinderEntry" ADD CONSTRAINT "BinderEntry_binderId_fkey" FOREIGN KEY ("binderId") REFERENCES "Binder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BinderEntry" ADD CONSTRAINT "BinderEntry_collectionEntryId_fkey" FOREIGN KEY ("collectionEntryId") REFERENCES "CollectionEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BinderEntry" ADD CONSTRAINT "BinderEntry_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card"("id") ON DELETE CASCADE ON UPDATE CASCADE;
