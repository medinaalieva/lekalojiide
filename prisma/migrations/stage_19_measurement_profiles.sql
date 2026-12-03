-- STAGE 19: Unified Individual Measurement Profile System
-- Non-destructive, additive-only migration (safe for existing data, zero dropped columns)

DO $$ BEGIN
  CREATE TYPE "MeasurementUnit" AS ENUM ('MM', 'CM');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "BodyType" AS ENUM (
    'STANDARD',
    'HOURGLASS',
    'PEAR',
    'APPLE',
    'RECTANGLE',
    'INVERTED_TRIANGLE',
    'ATHLETIC',
    'CUSTOM'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "measurement_profiles" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "gender" VARCHAR(20) NOT NULL DEFAULT 'FEMALE',
  "unit" "MeasurementUnit" NOT NULL DEFAULT 'MM',
  "measured_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "body_type" "BodyType" NOT NULL DEFAULT 'STANDARD',
  "body_features" JSONB,
  "measurements_json" JSONB NOT NULL,
  "comments" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "is_default" BOOLEAN NOT NULL DEFAULT FALSE,
  "is_archived" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT "measurement_profiles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "measurement_profiles_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "measurement_profiles_user_id_is_archived_idx"
  ON "measurement_profiles"("user_id", "is_archived");

CREATE TABLE IF NOT EXISTS "measurement_profile_history" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "profile_id" UUID NOT NULL,
  "version" INTEGER NOT NULL,
  "unit" "MeasurementUnit" NOT NULL,
  "measured_at" TIMESTAMPTZ NOT NULL,
  "body_type" "BodyType" NOT NULL,
  "body_features" JSONB,
  "measurements_json" JSONB NOT NULL,
  "comments" TEXT,
  "changed_by_user_id" UUID,
  "change_reason" VARCHAR(255),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT "measurement_profile_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "measurement_profile_history_profile_id_fkey"
    FOREIGN KEY ("profile_id") REFERENCES "measurement_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "measurement_profile_history_profile_id_version_idx"
  ON "measurement_profile_history"("profile_id", "version");

ALTER TABLE "garment_projects"
  ADD COLUMN IF NOT EXISTS "measurement_profile_id" UUID;

DO $$ BEGIN
  ALTER TABLE "garment_projects"
    ADD CONSTRAINT "garment_projects_measurement_profile_id_fkey"
    FOREIGN KEY ("measurement_profile_id") REFERENCES "measurement_profiles"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
