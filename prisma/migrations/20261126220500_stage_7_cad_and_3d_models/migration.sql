-- STAGE 7: CAD Technical Drawings & 3D Garment Models Migration
BEGIN;

-- 1. Таблица дополнительных технических чертежей изделия (вид спереди, сзади, сбоку, детали кроя)
CREATE TABLE IF NOT EXISTS "product_technical_drawings" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "product_id" UUID NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "image_url" VARCHAR(1000) NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "view_type" VARCHAR(50) NOT NULL DEFAULT 'FRONT',
  "description" TEXT,
  "display_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_tech_drawings_product_id" ON "product_technical_drawings"("product_id");

-- 2. Таблица 3D-моделей изделий (GLB/glTF от CLO3D / Style3D)
CREATE TABLE IF NOT EXISTS "product_models_3d" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "product_id" UUID NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "variant_id" UUID REFERENCES "product_variants"("id") ON DELETE SET NULL,
  "title" VARCHAR(255) NOT NULL,
  "description" TEXT,
  "s3_bucket" VARCHAR(100) NOT NULL,
  "s3_key" VARCHAR(500) NOT NULL,
  "model_url" VARCHAR(1000) NOT NULL,
  "poster_url" VARCHAR(1000),
  "file_size_bytes" BIGINT NOT NULL,
  "checksum_sha256" VARCHAR(64),
  "format" VARCHAR(20) NOT NULL DEFAULT 'GLB',
  "sample_size" VARCHAR(50),
  "color_name" VARCHAR(100),
  "is_published" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "display_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_models_3d_product_id" ON "product_models_3d"("product_id");
CREATE INDEX IF NOT EXISTS "idx_models_3d_variant_id" ON "product_models_3d"("variant_id");

COMMIT;
