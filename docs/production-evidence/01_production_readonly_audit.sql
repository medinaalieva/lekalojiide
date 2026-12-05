-- ============================================================================
-- LEKALO ZHIIDE — PRODUCTION POSTGRESQL READ-ONLY EVIDENCE AUDIT SCRIPT
-- File: docs/production-evidence/01_production_readonly_audit.sql
--
-- IMPORTANT / INSTRUCTIONS FOR PRODUCTION INFRASTRUCTURE OWNER:
-- 1. Intended EXCLUSIVELY for the Production PostgreSQL owner using a READ-ONLY role.
-- 2. Contains ONLY SELECT queries against system catalogs and information_schema.
--    ZERO INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, TRUNCATE, GRANT, REVOKE, or migrations.
-- 3. Wrapped in `BEGIN READ ONLY` + `SET LOCAL statement_timeout = '10s'` + final `ROLLBACK`.
-- 4. STOP IMMEDIATELY if connection fails, database name is NOT Production, or permissions
--    are insufficient (record NOT VERIFIED — do NOT elevate privileges).
-- 5. NEVER share connection strings, passwords, or personal user data (emails/names) in chat.
-- ============================================================================

BEGIN READ ONLY;
SET LOCAL statement_timeout = '10s';

-- [CHECK 1] PostgreSQL Server & Session Identity
SELECT
  'CHECK_1_PG_IDENTITY' AS check_id,
  version() AS pg_version,
  current_setting('server_version_num') AS server_version_num,
  current_database() AS db_name,
  current_user AS db_user,
  current_schema() AS db_schema;

-- [CHECK 2] Check if _prisma_migrations table exists (do NOT create if absent)
SELECT
  'CHECK_2_PRISMA_TABLE_EXISTS' AS check_id,
  EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = '_prisma_migrations'
  ) AS has_prisma_migrations_table;

-- [CHECK 3] Prisma Migration History (run only if CHECK_2 returned true; safe empty if absent)
-- Note: If _prisma_migrations does not exist, skip this query and mark NOT VERIFIED / ABSENT.
SELECT
  'CHECK_3_PRISMA_HISTORY' AS check_id,
  migration_name,
  checksum,
  started_at,
  finished_at,
  rolled_back_at,
  applied_steps_count,
  CASE
    WHEN rolled_back_at IS NOT NULL THEN 'ROLLED_BACK'
    WHEN finished_at IS NULL THEN 'FAILED_OR_INCOMPLETE'
    ELSE 'APPLIED'
  END AS migration_state
FROM _prisma_migrations
ORDER BY started_at ASC;

-- [CHECK 4] Summary counts of failed / incomplete / applied migrations
SELECT
  'CHECK_4_PRISMA_SUMMARY' AS check_id,
  COUNT(*) AS total_rows,
  COUNT(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) AS applied_count,
  COUNT(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL) AS failed_or_incomplete_count,
  COUNT(*) FILTER (WHERE rolled_back_at IS NOT NULL) AS rolled_back_count
FROM _prisma_migrations;

-- [CHECK 5] Expected 43 public tables inventory
WITH expected_tables(table_name) AS (
  VALUES
    ('_prisma_migrations'),
    ('audit_logs'),
    ('avatar_profiles'),
    ('cart_items'),
    ('carts'),
    ('categories'),
    ('constructor_audit_logs'),
    ('digital_files'),
    ('download_logs'),
    ('fabric_materials'),
    ('file_versions'),
    ('formats'),
    ('garment_projects'),
    ('graded_piece_revisions'),
    ('grading_rules'),
    ('heights'),
    ('homepage_config'),
    ('measurement_profile_history'),
    ('measurement_profiles'),
    ('order_items'),
    ('orders'),
    ('password_reset_tokens'),
    ('pattern_pieces'),
    ('pattern_templates'),
    ('payment_webhook_events'),
    ('payments'),
    ('physical_calibration_records'),
    ('product_images'),
    ('product_instructions'),
    ('product_models_3d'),
    ('product_technical_drawing_versions'),
    ('product_technical_drawings'),
    ('product_variants'),
    ('products'),
    ('purchase_entitlements'),
    ('raw_pattern_assets'),
    ('refund_items'),
    ('refunds'),
    ('seam_connections'),
    ('simulation_runs'),
    ('sizes'),
    ('user_sessions'),
    ('users')
)
SELECT
  'CHECK_5_TABLES_MATRIX' AS check_id,
  e.table_name,
  CASE WHEN t.tablename IS NOT NULL THEN 'EXISTS' ELSE 'MISSING' END AS status
FROM expected_tables e
LEFT JOIN pg_tables t
  ON t.schemaname = 'public' AND t.tablename = e.table_name
ORDER BY e.table_name;

-- [CHECK 6] Key columns audit: Bundle ALL, Stage 5-8, Stage 19, FileVersion.is_verified
SELECT
  'CHECK_6_KEY_COLUMNS' AS check_id,
  table_name,
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name = 'cart_items' AND column_name IN ('product_variant_id', 'product_id', 'is_full_bundle'))
    OR (table_name = 'order_items' AND column_name IN ('product_variant_id', 'product_id', 'is_full_bundle'))
    OR (table_name = 'file_versions' AND column_name IN ('is_verified', 'pdf_page_count', 'pdf_version'))
    OR (table_name = 'products' AND column_name IN ('readiness_status', 'discount_from', 'bundle_price', 'has_bundle_option'))
    OR (table_name = 'heights' AND column_name IN ('min_height', 'max_height', 'is_active'))
    OR (table_name = 'formats' AND column_name IN ('max_print_width', 'is_active'))
    OR (table_name = 'product_models_3d' AND column_name IN ('is_demo', 'is_published'))
    OR (table_name = 'garment_projects' AND column_name IN ('measurement_profile_id'))
  )
ORDER BY table_name, column_name;

-- [CHECK 7] Foreign keys & CHECK constraints on Bundle ALL and core tables
SELECT
  'CHECK_7_CONSTRAINTS' AS check_id,
  conrelid::regclass::text AS table_name,
  conname AS constraint_name,
  contype AS constraint_type
FROM pg_constraint
WHERE conrelid::regclass::text IN (
  'cart_items',
  'order_items',
  'file_versions',
  'purchase_entitlements',
  'password_reset_tokens',
  'measurement_profiles',
  'measurement_profile_history',
  'garment_projects'
)
ORDER BY table_name, conname;

-- [CHECK 8] Indexes on cart_items, order_items, purchase_entitlements (including TASK 48 partial unique index)
SELECT
  'CHECK_8_INDEXES' AS check_id,
  tablename AS table_name,
  indexname AS index_name,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('cart_items', 'order_items', 'purchase_entitlements', 'password_reset_tokens')
ORDER BY tablename, indexname;

-- [CHECK 9] PostgreSQL Extensions & gen_random_uuid() availability
SELECT
  'CHECK_9_EXTENSIONS' AS check_id,
  extname,
  extversion
FROM pg_extension
ORDER BY extname;

SELECT
  'CHECK_10_UUID_FUNC' AS check_id,
  EXISTS (
    SELECT 1 FROM pg_proc WHERE proname = 'gen_random_uuid'
  ) AS has_gen_random_uuid;

ROLLBACK;
