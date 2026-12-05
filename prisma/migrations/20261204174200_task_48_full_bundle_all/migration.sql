-- TASK 48: Additive migration for Product-Level Full Bundle ALL (CartItem & OrderItem)
-- Backward-compatible: preserves 100% of existing cart_items, order_items, orders, and entitlements.
-- Zero destructive statements (no DROP COLUMN, no DROP TABLE, no TRUNCATE).

-- 1. cart_items: allow nullable product_variant_id for full-bundle items, add product_id and is_full_bundle
ALTER TABLE "cart_items"
  ALTER COLUMN "product_variant_id" DROP NOT NULL;

ALTER TABLE "cart_items"
  ADD COLUMN IF NOT EXISTS "product_id" UUID,
  ADD COLUMN IF NOT EXISTS "is_full_bundle" BOOLEAN NOT NULL DEFAULT false;

-- Backfill product_id on existing single-variant cart items (safe, idempotent)
UPDATE "cart_items" ci
SET "product_id" = pv."product_id"
FROM "product_variants" pv
WHERE ci."product_variant_id" = pv."id"
  AND ci."product_id" IS NULL;

-- Foreign key cart_items.product_id -> products.id (ON DELETE CASCADE)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cart_items_product_id_fkey'
  ) THEN
    ALTER TABLE "cart_items"
      ADD CONSTRAINT "cart_items_product_id_fkey"
      FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Integrity CHECK: either a regular variant item OR a full-bundle product item (no synthetic ProductVariant)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cart_items_bundle_integrity_check'
  ) THEN
    ALTER TABLE "cart_items"
      ADD CONSTRAINT "cart_items_bundle_integrity_check"
      CHECK (
        ("is_full_bundle" = false AND "product_variant_id" IS NOT NULL)
        OR
        ("is_full_bundle" = true AND "product_id" IS NOT NULL AND "product_variant_id" IS NULL)
      );
  END IF;
END $$;

-- Partial unique index: prevent duplicate full-bundle entries for the same product in the same cart
CREATE UNIQUE INDEX IF NOT EXISTS "cart_items_cart_product_full_bundle_key"
  ON "cart_items" ("cart_id", "product_id")
  WHERE "is_full_bundle" = true;

CREATE INDEX IF NOT EXISTS "cart_items_cart_id_product_id_is_full_bundle_idx"
  ON "cart_items" ("cart_id", "product_id", "is_full_bundle");

-- 2. order_items: allow nullable product_variant_id for full-bundle items, add product_id and is_full_bundle
ALTER TABLE "order_items"
  ALTER COLUMN "product_variant_id" DROP NOT NULL;

ALTER TABLE "order_items"
  ADD COLUMN IF NOT EXISTS "product_id" UUID,
  ADD COLUMN IF NOT EXISTS "is_full_bundle" BOOLEAN NOT NULL DEFAULT false;

-- Backfill product_id on existing historical order items (safe, idempotent)
UPDATE "order_items" oi
SET "product_id" = pv."product_id"
FROM "product_variants" pv
WHERE oi."product_variant_id" = pv."id"
  AND oi."product_id" IS NULL;

-- Foreign key order_items.product_id -> products.id (ON DELETE RESTRICT)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'order_items_product_id_fkey'
  ) THEN
    ALTER TABLE "order_items"
      ADD CONSTRAINT "order_items_product_id_fkey"
      FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- Integrity CHECK on order_items
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'order_items_bundle_integrity_check'
  ) THEN
    ALTER TABLE "order_items"
      ADD CONSTRAINT "order_items_bundle_integrity_check"
      CHECK (
        ("is_full_bundle" = false AND "product_variant_id" IS NOT NULL)
        OR
        ("is_full_bundle" = true AND "product_id" IS NOT NULL)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "order_items_product_id_is_full_bundle_idx"
  ON "order_items" ("product_id", "is_full_bundle");
