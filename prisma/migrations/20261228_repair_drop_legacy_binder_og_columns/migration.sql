-- Repair migration: the live "Binder" table carries legacy og* columns
-- (ogImageKey, ogImageUpdatedAt) that no migration ever created and that
-- schema.prisma does not declare — dead drift from the pre-OgImageCache
-- design (see 20261229_og_image_keys: "decoupled from User/Binder").
-- Companion to 20261228_repair_drop_legacy_user_og_columns.
-- Idempotent: no-op where absent.

ALTER TABLE "Binder"
    DROP COLUMN IF EXISTS "ogImageKey",
    DROP COLUMN IF EXISTS "ogImageUpdatedAt";
