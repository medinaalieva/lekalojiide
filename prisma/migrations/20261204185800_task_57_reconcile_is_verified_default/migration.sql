-- ============================================================================
-- LEKALO ZHIIDE — TASK 57: RECONCILE is_verified DEFAULT & MEASUREMENT ID DEFAULTS
-- Non-destructive: does NOT modify any existing rows in file_versions or measurement tables.
-- Ensures new FileVersion records default to is_verified = false (Purchase Guard safety)
-- and aligns measurement_profiles / measurement_profile_history id defaults with schema.prisma.
-- ============================================================================

ALTER TABLE "file_versions" ALTER COLUMN "is_verified" SET DEFAULT false;
ALTER TABLE "measurement_profiles" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "measurement_profile_history" ALTER COLUMN "id" DROP DEFAULT;
