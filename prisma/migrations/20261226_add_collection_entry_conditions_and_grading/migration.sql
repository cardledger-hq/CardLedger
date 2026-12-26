-- CreateEnum
CREATE TYPE "CardCondition" AS ENUM ('nearMint', 'graded');

-- CreateEnum
CREATE TYPE "GradingCompany" AS ENUM ('PSA', 'BGS', 'CGC', 'SGC', 'TAG');

-- AlterTable: Add condition, grading, cert number, and custom market value fields
ALTER TABLE "CollectionEntry"
    ADD COLUMN "condition" "CardCondition" NOT NULL DEFAULT 'nearMint',
    ADD COLUMN "gradingCompany" "GradingCompany",
    ADD COLUMN "grade" TEXT,
    ADD COLUMN "certNumber" TEXT,
    ADD COLUMN "customMarketValue" DECIMAL(12, 6);

-- AddConstraint: Enforce valid raw vs. graded slab states and official per-grader scales
ALTER TABLE "CollectionEntry"
    ADD CONSTRAINT "CollectionEntry_condition_grading_check" CHECK (
        (
            "condition" = 'nearMint'
            AND "gradingCompany" IS NULL
            AND "grade" IS NULL
            AND "certNumber" IS NULL
            AND "customMarketValue" IS NULL
        )
        OR (
            "condition" = 'graded'
            AND "gradingCompany" IS NOT NULL
            AND "grade" IS NOT NULL
            AND ("certNumber" IS NULL OR btrim("certNumber") <> '')
            AND ("customMarketValue" IS NULL OR "customMarketValue" >= 0)
            AND (
                (
                    "gradingCompany" = 'PSA'
                    AND "grade" IN ('10', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', 'AUTH')
                )
                OR (
                    "gradingCompany" = 'BGS'
                    AND "grade" IN ('10-BL', '10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', 'AUTH')
                )
                OR (
                    "gradingCompany" = 'CGC'
                    AND "grade" IN ('10-P', '10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', 'AUTH')
                )
                OR (
                    "gradingCompany" = 'SGC'
                    AND "grade" IN ('10-P', '10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', 'AUTH')
                )
                OR (
                    "gradingCompany" = 'TAG'
                    AND "grade" IN ('10-P', '10', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1')
                )
            )
        )
    );
