-- Repair migration: the live "user" table carries four legacy og* columns
-- (ogProfileImageKey, ogProfileImageUpdatedAt, ogWishlistImageKey,
-- ogWishlistImageUpdatedAt) that no migration ever created and that
-- schema.prisma does not declare — dead drift from a pre-OgImageCache design.
-- They block `migrate dev`'s drift check. Idempotent: no-op where absent.

ALTER TABLE "user"
    DROP COLUMN IF EXISTS "ogProfileImageKey",
    DROP COLUMN IF EXISTS "ogProfileImageUpdatedAt",
    DROP COLUMN IF EXISTS "ogWishlistImageKey",
    DROP COLUMN IF EXISTS "ogWishlistImageUpdatedAt";
