-- Stage 8: Production-Ready Product Files & Verification Metadata
BEGIN;

-- 1. Добавление поля is_demo в product_models_3d для явного разделения DEMO и REAL
ALTER TABLE "product_models_3d"
  ADD COLUMN IF NOT EXISTS "is_demo" BOOLEAN NOT NULL DEFAULT false;

-- 2. Добавление поля readiness_status в products для статуса производственной готовности
ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "readiness_status" VARCHAR(50) NOT NULL DEFAULT 'NO_FILES';

-- 3. Добавление метаданных валидации лекал в file_versions
ALTER TABLE "file_versions"
  ADD COLUMN IF NOT EXISTS "is_verified" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "pdf_page_count" INTEGER,
  ADD COLUMN IF NOT EXISTS "pdf_version" VARCHAR(20);

-- 4. Установка is_demo = true для существующего демонстрационного прототипа
UPDATE "product_models_3d"
  SET "is_demo" = true
  WHERE "model_url" = '/models/palto-cholpon-sample.glb'
     OR "title" ILIKE '%демо%'
     OR "title" ILIKE '%тест%';

COMMIT;
