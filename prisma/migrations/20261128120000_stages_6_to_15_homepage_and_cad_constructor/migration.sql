-- ============================================================================
-- LEKALO ZHIIDE — STAGES 6 TO 15 RECONCILIATION (HomepageConfig + CAD Constructor)
-- Generated via prisma migrate diff against Stage 15.5 schema (commit a6a4125)
-- with password_reset_tokens preservation (zero destructive table drops).
-- ============================================================================

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('DRAFT', 'IN_PROGRESS', 'NEEDS_REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'CONSTRUCTOR';


-- DropForeignKey
ALTER TABLE "product_models_3d" DROP CONSTRAINT "product_models_3d_product_id_fkey";

-- DropForeignKey
ALTER TABLE "product_models_3d" DROP CONSTRAINT "product_models_3d_variant_id_fkey";

-- DropForeignKey
ALTER TABLE "product_technical_drawing_versions" DROP CONSTRAINT "product_technical_drawing_versions_drawing_id_fkey";

-- DropForeignKey
ALTER TABLE "product_technical_drawings" DROP CONSTRAINT "product_technical_drawings_product_id_fkey";

-- DropIndex
DROP INDEX "idx_models_3d_product_id";

-- DropIndex
DROP INDEX "idx_models_3d_variant_id";

-- DropIndex
DROP INDEX "idx_tech_drawings_product_id";

-- DropIndex
DROP INDEX "purchase_entitlements_order_item_id_key";

-- AlterTable
ALTER TABLE "product_models_3d" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "product_technical_drawing_versions" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "product_technical_drawings" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "bundle_price" DECIMAL(12,2),
ADD COLUMN     "discount_price" DECIMAL(12,2),
ADD COLUMN     "discount_until" TIMESTAMPTZ,
ADD COLUMN     "has_bundle_option" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "is_bestseller" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "is_new" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "is_popular" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "technical_drawing_url" VARCHAR(1000),
ADD COLUMN     "video_url" VARCHAR(1000);


-- CreateTable
CREATE TABLE "homepage_config" (
    "id" VARCHAR(50) NOT NULL,
    "data" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "homepage_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "garment_projects" (
    "id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(255) NOT NULL,
    "category" VARCHAR(100) NOT NULL,
    "construction_type" VARCHAR(100) NOT NULL,
    "status" "ProjectStatus" NOT NULL DEFAULT 'DRAFT',
    "base_size" VARCHAR(50) NOT NULL DEFAULT '44',
    "base_height" VARCHAR(50) NOT NULL DEFAULT '170-176',
    "units" VARCHAR(10) NOT NULL DEFAULT 'mm',
    "description" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "product_id" UUID,
    "author_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "garment_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pattern_pieces" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "piece_category" VARCHAR(50) NOT NULL DEFAULT 'FRONT',
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "is_symmetric" BOOLEAN NOT NULL DEFAULT false,
    "material_name" VARCHAR(100),
    "color_hex" VARCHAR(30),
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "geometry_json" JSONB NOT NULL,
    "area_mm2" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "perimeter_mm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pattern_pieces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pattern_templates" (
    "id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "category" VARCHAR(100) NOT NULL,
    "construction_type" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "thumbnail_url" VARCHAR(1000),
    "base_data_json" JSONB NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pattern_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seam_connections" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "piece_a_id" UUID NOT NULL,
    "segment_a_index" INTEGER NOT NULL,
    "range_a_start" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "range_a_end" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "piece_b_id" UUID NOT NULL,
    "segment_b_index" INTEGER NOT NULL,
    "range_b_start" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "range_b_end" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "direction" VARCHAR(20) NOT NULL DEFAULT 'SAME',
    "seam_type" VARCHAR(50) NOT NULL DEFAULT 'STANDARD',
    "length_mm" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "mismatch_mm" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "status" VARCHAR(30) NOT NULL DEFAULT 'VALID',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seam_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grading_rules" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "piece_id" UUID NOT NULL,
    "point_index" INTEGER NOT NULL DEFAULT 0,
    "point_id" VARCHAR(100),
    "base_size" VARCHAR(50) DEFAULT '44',
    "target_size" VARCHAR(50),
    "height_group" VARCHAR(50),
    "units" VARCHAR(20) NOT NULL DEFAULT 'mm',
    "delta_x_per_size" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "delta_y_per_size" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "delta_x_per_height" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "delta_y_per_height" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "rule_source" VARCHAR(255),
    "author" VARCHAR(150),
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" VARCHAR(30) NOT NULL DEFAULT 'DEMO',
    "description" VARCHAR(255),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "grading_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "graded_piece_revisions" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "piece_id" UUID NOT NULL,
    "size_code" VARCHAR(20) NOT NULL,
    "height_code" VARCHAR(30) NOT NULL,
    "geometry_json" JSONB NOT NULL,
    "area_mm2" DOUBLE PRECISION NOT NULL,
    "perimeter_mm" DOUBLE PRECISION NOT NULL,
    "is_self_intersect" BOOLEAN NOT NULL DEFAULT false,
    "is_closed_loop" BOOLEAN NOT NULL DEFAULT true,
    "validation_status" VARCHAR(30) NOT NULL DEFAULT 'VALID',
    "status" VARCHAR(30) NOT NULL DEFAULT 'DEMO',
    "rules_applied_count" INTEGER NOT NULL DEFAULT 0,
    "orphan_rules_count" INTEGER NOT NULL DEFAULT 0,
    "checksum_sha256" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "graded_piece_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "raw_pattern_assets" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "original_file_name" VARCHAR(255) NOT NULL,
    "format" VARCHAR(50) NOT NULL,
    "file_size_bytes" BIGINT NOT NULL,
    "checksum_sha256" VARCHAR(64) NOT NULL,
    "units" VARCHAR(20) NOT NULL DEFAULT 'mm',
    "scale" VARCHAR(20) NOT NULL DEFAULT '1:1',
    "piece_count" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "s3_bucket" VARCHAR(100),
    "s3_key" VARCHAR(500),
    "storage_url" VARCHAR(1000),
    "verification_status" VARCHAR(50) NOT NULL DEFAULT 'UNVERIFIED',
    "metadata_json" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "raw_pattern_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "physical_calibration_records" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "variant_id" UUID,
    "size_code" VARCHAR(20) NOT NULL,
    "height_code" VARCHAR(30) NOT NULL,
    "format_code" VARCHAR(30) NOT NULL,
    "square_width_mm" DOUBLE PRECISION NOT NULL DEFAULT 100.0,
    "square_height_mm" DOUBLE PRECISION NOT NULL DEFAULT 100.0,
    "measured_width_mm" DOUBLE PRECISION NOT NULL,
    "measured_height_mm" DOUBLE PRECISION NOT NULL,
    "max_deviation_mm" DOUBLE PRECISION NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "verified_by" VARCHAR(150) NOT NULL,
    "verified_at" TIMESTAMPTZ,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "physical_calibration_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fabric_materials" (
    "id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "composition" VARCHAR(255),
    "gsm" DOUBLE PRECISION NOT NULL DEFAULT 200.0,
    "thickness_mm" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "warp_stretch" DOUBLE PRECISION NOT NULL DEFAULT 500.0,
    "weft_stretch" DOUBLE PRECISION NOT NULL DEFAULT 400.0,
    "bending_rigidity" DOUBLE PRECISION NOT NULL DEFAULT 10.0,
    "shear_stiffness" DOUBLE PRECISION NOT NULL DEFAULT 100.0,
    "friction" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "color_hex" VARCHAR(30) NOT NULL DEFAULT '#B77D78',
    "texture_url" VARCHAR(1000),
    "is_system" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fabric_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avatar_profiles" (
    "id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "gender" VARCHAR(30) NOT NULL DEFAULT 'FEMALE',
    "height_mm" DOUBLE PRECISION NOT NULL DEFAULT 1720.0,
    "bust_mm" DOUBLE PRECISION NOT NULL DEFAULT 880.0,
    "waist_mm" DOUBLE PRECISION NOT NULL DEFAULT 680.0,
    "hips_mm" DOUBLE PRECISION NOT NULL DEFAULT 960.0,
    "shoulder_width_mm" DOUBLE PRECISION NOT NULL DEFAULT 380.0,
    "back_length_mm" DOUBLE PRECISION NOT NULL DEFAULT 410.0,
    "sleeve_length_mm" DOUBLE PRECISION NOT NULL DEFAULT 590.0,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "avatar_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_runs" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "status" VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "engine_type" VARCHAR(50) NOT NULL DEFAULT 'DEMO_HEURISTIC',
    "is_real_physics" BOOLEAN NOT NULL DEFAULT false,
    "mesh_sha256" VARCHAR(64),
    "settings_json" JSONB,
    "result_glb_key" VARCHAR(500),
    "result_glb_url" VARCHAR(1000),
    "strain_max_percent" DOUBLE PRECISION,
    "fit_status" VARCHAR(50),
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ,
    "cancelled_at" TIMESTAMPTZ,

    CONSTRAINT "simulation_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "constructor_audit_logs" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "user_id" UUID,
    "action" VARCHAR(100) NOT NULL,
    "details_json" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "constructor_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "garment_projects_slug_key" ON "garment_projects"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "graded_piece_revisions_piece_id_size_code_height_code_key" ON "graded_piece_revisions"("piece_id", "size_code", "height_code");

-- CreateIndex
CREATE UNIQUE INDEX "fabric_materials_name_key" ON "fabric_materials"("name");

-- CreateIndex
CREATE INDEX "purchase_entitlements_order_item_id_idx" ON "purchase_entitlements"("order_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_entitlements_user_id_variant_id_key" ON "purchase_entitlements"("user_id", "variant_id");

-- AddForeignKey
ALTER TABLE "product_technical_drawings" ADD CONSTRAINT "product_technical_drawings_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_technical_drawing_versions" ADD CONSTRAINT "product_technical_drawing_versions_drawing_id_fkey" FOREIGN KEY ("drawing_id") REFERENCES "product_technical_drawings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_models_3d" ADD CONSTRAINT "product_models_3d_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_models_3d" ADD CONSTRAINT "product_models_3d_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "garment_projects" ADD CONSTRAINT "garment_projects_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "garment_projects" ADD CONSTRAINT "garment_projects_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pattern_pieces" ADD CONSTRAINT "pattern_pieces_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "garment_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seam_connections" ADD CONSTRAINT "seam_connections_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "garment_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_rules" ADD CONSTRAINT "grading_rules_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "garment_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_rules" ADD CONSTRAINT "grading_rules_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "pattern_pieces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "graded_piece_revisions" ADD CONSTRAINT "graded_piece_revisions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "garment_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "graded_piece_revisions" ADD CONSTRAINT "graded_piece_revisions_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "pattern_pieces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "raw_pattern_assets" ADD CONSTRAINT "raw_pattern_assets_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "garment_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_calibration_records" ADD CONSTRAINT "physical_calibration_records_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "garment_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_runs" ADD CONSTRAINT "simulation_runs_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "garment_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "constructor_audit_logs" ADD CONSTRAINT "constructor_audit_logs_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "garment_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

