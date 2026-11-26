-- Stage 7.1: CAD Studio Annotations & Versioning
BEGIN;

ALTER TABLE "product_technical_drawings" 
  ADD COLUMN IF NOT EXISTS "annotations_json" JSONB,
  ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "status" VARCHAR(50) NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN IF NOT EXISTS "composite_image_url" VARCHAR(1000);

CREATE TABLE IF NOT EXISTS "product_technical_drawing_versions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "drawing_id" UUID NOT NULL REFERENCES "product_technical_drawings"("id") ON DELETE CASCADE,
  "version" INTEGER NOT NULL,
  "annotations_json" JSONB,
  "composite_image_url" VARCHAR(1000),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID
);

CREATE INDEX IF NOT EXISTS "idx_drawing_versions_drawing_id" ON "product_technical_drawing_versions"("drawing_id");
CREATE UNIQUE INDEX IF NOT EXISTS "idx_drawing_versions_drawing_version" ON "product_technical_drawing_versions"("drawing_id", "version");

COMMIT;
