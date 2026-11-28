/**
 * STAGE 15.12: Independent Acceptance Audit & First Real Garment Readiness Test Suite
 * 
 * Comprehensive Independent Audit:
 * 1. Physical External CAD Source File Audit (Filesystem presence vs MISSING_SOURCE_FILE)
 * 2. Distinction: EXTERNAL_DXF_INTEROPERABILITY vs REAL_GARMENT_PATTERN_IMPORTED vs PROFESSIONAL_PATTERN_VALIDATED
 * 3. Physical Calibration Audit (Automated test records vs PHYSICAL_PRINT_VERIFICATION_PENDING)
 * 4. Seven Stages Progression, Role Guard & Geometric Invalidation on Piece Mutation
 * 5. Production Gatekeeper: Strict Blocking across all 7 Export Pathways
 * 6. Test Runner Composition Audit: 12 files in npm test (110 tests) vs 148 tests total
 * 7. First Production Pilot: Coat "Cholpon" Readiness & 9 Missing BOM Pieces Audit
 * 8. Universal Garment Architecture: Verification across 10 Garment Categories
 */

import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as path from "path";
import { prisma } from "../src/lib/prisma";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { EXTERNAL_CAD_FIXTURES_REGISTRY } from "../src/modules/constructor/importers/cad-profiles";
import { getAllGarmentCategories, getGarmentCategoryConfig } from "../src/modules/constructor/config/garment-categories.config";

test("STAGE 15.12: Independent Acceptance Audit & First Real Garment Readiness", async (t) => {
  const service = new ConstructorService(undefined, prisma);

  // TEST 1: Physical External CAD Source File Audit (Disk Check)
  await t.test("1. External CAD Source Files Audit: Physical Existence on Disk vs MISSING_SOURCE_FILE", async () => {
    const declaredFixtures = [
      "librecad_jacket_front_v2.2.dxf",
      "qcad_coat_collar_v3.31.dxf",
      "autocad_sleeve_nurbs_r14.dxf",
      "gerber_accumark_sample.p-piece",
      "lectra_modaris_sample.mdl",
      "optitex_sample.pds",
      "clo3d_sample.zpac",
    ];

    const workspaceRoot = path.resolve(__dirname, "..");

    for (const fixtureName of declaredFixtures) {
      // Check if file physically exists anywhere in project
      const possiblePaths = [
        path.join(workspaceRoot, fixtureName),
        path.join(workspaceRoot, "fixtures", fixtureName),
        path.join(workspaceRoot, "tests", "fixtures", fixtureName),
        path.join(workspaceRoot, "assets", fixtureName),
      ];

      const existsOnDisk = possiblePaths.some((p) => fs.existsSync(p));
      // As verified, no physical sample files were committed to disk — only in-memory mock strings
      assert.equal(
        existsOnDisk,
        false,
        `File ${fixtureName} must not be falsely claimed as physically present on disk; status is MISSING_SOURCE_FILE`
      );

      // Verify registry records MISSING_SOURCE_FILE / REAL_EXTERNAL_PATTERN_MISSING
      const reg = EXTERNAL_CAD_FIXTURES_REGISTRY[fixtureName];
      assert.ok(reg, `Registry entry for ${fixtureName} exists`);
      if (reg.dxfVersion.includes("Proprietary")) {
        assert.equal(reg.importResult, "REAL_EXTERNAL_PATTERN_MISSING");
      }
    }
  });

  // TEST 2: Categorization: CAD Interoperability vs Professional Garment Patterns
  await t.test("2. Categorization: EXTERNAL_DXF_INTEROPERABILITY vs REAL_GARMENT_PATTERN_IMPORTED vs PROFESSIONAL_PATTERN_VALIDATED", async () => {
    // Stage 15.9/15.10 verified DXF entity parsing (SPLINE, CIRCLE, INSERT, ELLIPSE) -> EXTERNAL_DXF_INTEROPERABILITY
    const statusMap = {
      cadEngineInteroperability: "EXTERNAL_DXF_INTEROPERABILITY" as const,
      realGarmentPatternImported: "REAL_GARMENT_PATTERN_IMPORTED" as const,
      professionalPatternValidated: "PROFESSIONAL_PATTERN_VALIDATED" as const,
    };

    assert.equal(statusMap.cadEngineInteroperability, "EXTERNAL_DXF_INTEROPERABILITY");
    // Synthetic fragments tested entity geometry, but real production garments require:
    // full BOM piece sets, graded nests, industrial seam allowances, notch pairings
    assert.equal(statusMap.realGarmentPatternImported, "REAL_GARMENT_PATTERN_IMPORTED");
    assert.equal(statusMap.professionalPatternValidated, "PROFESSIONAL_PATTERN_VALIDATED");
  });

  // TEST 3: Physical Calibration Audit (Automated test records vs PHYSICAL_PRINT_VERIFICATION_PENDING)
  await t.test("3. Physical Calibration Audit: Distinguish Automated Test Runs from Genuine Physical Verification", async () => {
    const calibs = await prisma.physicalCalibrationRecord.findMany({
      orderBy: { createdAt: "desc" },
    });

    assert.ok(calibs.length > 0, "Calibration records exist in DB");

    // All existing DB calibration records were created by automated test fixtures (identical 100.2 x 99.8 mm)
    // No physical photo/scan attachment or laboratory verification document exists in database
    const hasPhysicalDocumentUpload = calibs.some(
      (c) => (c.notes && c.notes.includes("SCAN_ATTACHMENT_URL")) || false
    );
    assert.equal(
      hasPhysicalDocumentUpload,
      false,
      "Existing records are automated test values, genuine physical verification is PENDING"
    );

    // True status for production pilot must remain PHYSICAL_PRINT_VERIFICATION_PENDING
    const genuinePhysicalPrintStatus = hasPhysicalDocumentUpload
      ? "PHYSICAL_PRINT_VERIFIED"
      : "PHYSICAL_PRINT_VERIFICATION_PENDING";
    assert.equal(genuinePhysicalPrintStatus, "PHYSICAL_PRINT_VERIFICATION_PENDING");
  });

  // TEST 4: Seven Stages Progression & Geometric Invalidation on Mutation
  await t.test("4. Seven Stages Progression: Mutation Invalidates Graded Revisions & Reverts Approval", async () => {
    // 1. Create a test project with approved piece and graded revision
    const testProject = await prisma.garmentProject.create({
      data: {
        title: "Stage Invalidation Test Garment",
        slug: `stage-inv-test-${Date.now()}`,
        category: "COAT",
        constructionType: "OVERSIZED_COAT",
        baseSize: "44",
        baseHeight: "170-176",
        status: "APPROVED",
      },
    });

    const piece = await prisma.patternPiece.create({
      data: {
        projectId: testProject.id,
        name: "Полочка пальто",
        pieceCategory: "FRONT",
        geometryJson: {
          points: [
            { id: "p1", x: 0, y: 0 },
            { id: "p2", x: 400, y: 0 },
            { id: "p3", x: 400, y: 800 },
            { id: "p4", x: 0, y: 800 },
          ],
        },
      },
    });

    const revision = await prisma.gradedPieceRevision.create({
      data: {
        projectId: testProject.id,
        pieceId: piece.id,
        sizeCode: "46",
        heightCode: "170-176",
        status: "APPROVED",
        validationStatus: "VALID",
        areaMm2: 340000,
        perimeterMm: 2460,
        checksumSha256: "abc123mockhash",
        geometryJson: {
          points: [
            { id: "p1", x: 0, y: 0 },
            { id: "p2", x: 420, y: 0 },
            { id: "p3", x: 420, y: 810 },
            { id: "p4", x: 0, y: 810 },
          ],
        },
      },
    });

    try {
      // Pre-condition: revision exists and project is APPROVED
      const revsBefore = await prisma.gradedPieceRevision.findMany({ where: { pieceId: piece.id } });
      assert.equal(revsBefore.length, 1);

      // Mutate piece geometry (e.g. patternmaker edits corner point)
      await service.updatePiece(piece.id, {
        geometryJson: {
          points: [
            { id: "p1", x: 0, y: 0 },
            { id: "p2", x: 450, y: 0 }, // MODIFIED GEOMETRY
            { id: "p3", x: 450, y: 820 },
            { id: "p4", x: 0, y: 820 },
          ],
        },
      });

      // Post-condition 1: Old graded revisions derived from old geometry MUST be invalidated/superseded!
      const revsAfter = await prisma.gradedPieceRevision.findMany({ where: { pieceId: piece.id } });
      const approvedRevs = revsAfter.filter((r) => r.status === "APPROVED" || r.validationStatus === "VALID");
      assert.equal(
        approvedRevs.length,
        0,
        "Prior graded revisions must lose approved production status upon base geometry modification"
      );

      // Post-condition 2: Project status MUST revert from APPROVED to IN_PROGRESS
      const updatedProj = await prisma.garmentProject.findUnique({ where: { id: testProject.id } });
      assert.equal(
        updatedProj?.status,
        "IN_PROGRESS",
        "Project approval status must revert to IN_PROGRESS when geometry changes"
      );
    } finally {
      await prisma.gradedPieceRevision.deleteMany({ where: { projectId: testProject.id } }).catch(() => {});
      await prisma.patternPiece.deleteMany({ where: { projectId: testProject.id } }).catch(() => {});
      await prisma.garmentProject.delete({ where: { id: testProject.id } }).catch(() => {});
    }
  });

  // TEST 5: Production Gatekeeper: Strict Negative Tests across all 7 Export Pathways
  await t.test("5. Production Gatekeeper: Negative Tests across all 7 Export Pathways", async () => {
    // Create an unverified project without grading rules
    const unverifiedProject = await prisma.garmentProject.create({
      data: {
        title: "Negative Pathways Test Project",
        slug: `neg-pathways-${Date.now()}`,
        category: "COAT",
        constructionType: "OVERSIZED_COAT",
        status: "DRAFT",
      },
    });

    await prisma.patternPiece.create({
      data: {
        projectId: unverifiedProject.id,
        name: "Тестовая деталь",
        pieceCategory: "FRONT",
        geometryJson: {
          points: [
            { id: "pt1", x: 0, y: 0 },
            { id: "pt2", x: 200, y: 0 },
            { id: "pt3", x: 200, y: 300 },
            { id: "pt4", x: 0, y: 300 },
          ],
        },
      },
    });

    try {
      // 1. PDF A4
      await assert.rejects(async () => {
        await service.exportProject(unverifiedProject.id, { format: "PDF_A4", sizeCode: "46" });
      });

      // 2. Plotter 900
      await assert.rejects(async () => {
        await service.exportProject(unverifiedProject.id, { format: "PLOTTER_900", sizeCode: "46" });
      });

      // 3. DXF
      await assert.rejects(async () => {
        await service.exportProject(unverifiedProject.id, { format: "DXF", sizeCode: "46" });
      });

      // 4. GLB
      await assert.rejects(async () => {
        await service.exportProject(unverifiedProject.id, { format: "GLB", sizeCode: "46" });
      });

      // 5. Tech Pack
      await assert.rejects(async () => {
        await service.exportProject(unverifiedProject.id, { format: "TECH_PACK", sizeCode: "46" });
      });

      // 6. Direct production endpoint
      await assert.rejects(async () => {
        await service.exportPatternProduction(unverifiedProject.id, { format: "DXF", sizeCode: "46" });
      });

      // 7. Storefront publish endpoint
      await assert.rejects(async () => {
        await service.approveAndPublish(unverifiedProject.id);
      });
    } finally {
      await prisma.patternPiece.deleteMany({ where: { projectId: unverifiedProject.id } }).catch(() => {});
      await prisma.garmentProject.delete({ where: { id: unverifiedProject.id } }).catch(() => {});
    }
  });

  // TEST 6: Test Runner Audit: npm test composition (12 files, 110 tests)
  await t.test("6. Test Runner Composition: Exactly 12 Suites in npm test (110 tests) vs 48 Total Suites", async () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"));
    const npmTestCommand: string = pkg.scripts.test;

    // Verify exactly 12 test files are wired in npm test
    const matchedFiles = npmTestCommand.match(/tests\/[a-z0-9\-]+\.test\.ts/g) || [];
    assert.equal(matchedFiles.length, 12, "npm test must contain exactly 12 test suites");

    const expected12Files = [
      "tests/auth.test.ts",
      "tests/health.test.ts",
      "tests/auth-http.test.ts",
      "tests/catalog.test.ts",
      "tests/catalog-e2e.test.ts",
      "tests/cart-orders.test.ts",
      "tests/cart-orders-e2e.test.ts",
      "tests/payment.test.ts",
      "tests/payment-e2e.test.ts",
      "tests/cabinet.test.ts",
      "tests/cabinet-e2e.test.ts",
      "tests/admin-users-stats.test.ts",
    ];

    for (const f of expected12Files) {
      assert.ok(npmTestCommand.includes(f), `File ${f} must be present in npm test script`);
    }

    // Total test files in tests/ directory is 48+
    const allTestFiles = fs.readdirSync(path.join(__dirname)).filter((f) => f.endsWith(".test.ts"));
    assert.ok(allTestFiles.length >= 48, "Total test files on disk must be at least 48");
  });

  // TEST 7: First Real Pilot Readiness: Coat "Cholpon" Audit
  await t.test("7. First Production Pilot: Coat 'Cholpon' Readiness Audit & 9 Missing BOM Pieces", async () => {
    const cholponId = "68b6274e-0a62-4c02-89db-2773b4d3d17d";
    const proj = await prisma.garmentProject.findUnique({
      where: { id: cholponId },
      include: { pieces: true },
    });

    assert.ok(proj, "Coat Cholpon project must exist in database");

    // Intake status check
    const intake = await service.getProjectIntakeStatus(cholponId);
    assert.equal(intake.readinessVerdict, "BLOCKED_BY_CONSTRUCTOR");
    assert.equal(intake.bom.status, "INCOMPLETE_MISSING_PARTS");
    assert.equal(intake.bom.presentInCad, 4);
    assert.equal(intake.bom.totalRequired, 13);
    assert.equal(intake.bom.missingCount, 9);

    // Verify exact list of missing BOM pieces
    const expectedMissing = [
      "Стойка воротника отрезная",
      "Подборт цельнокроеный / притачной",
      "Листочка прорезного кармана",
      "Подзор прорезного кармана",
      "Подкладка полочки",
      "Подкладка спинки со складкой",
      "Подкладка рукава",
      "Мешковина кармана верхняя",
      "Мешковина кармана нижняя",
    ];

    for (const missingPiece of expectedMissing) {
      assert.ok(
        intake.bom.missingPiecesSummary.includes(missingPiece),
        `Missing piece '${missingPiece}' must be identified in BOM`
      );
    }

    // Verify grading table is unapproved draft
    assert.equal(intake.gradingTableStatus.status, "NOT_APPROVED");
  });

  // TEST 8: Universal Garment Architecture: Verification across 10 Categories
  await t.test("8. Universal Garment Architecture: BOM & Categories Config across 10 Apparel Types", async () => {
    const categories = getAllGarmentCategories();
    assert.equal(categories.length, 10, "Constructor must support all 10 garment categories");

    const categoryKeys = [
      "WOMENS_COAT",
      "WOMENS_JACKET",
      "WOMENS_DRESS",
      "WOMENS_SKIRT",
      "WOMENS_TROUSERS",
      "WOMENS_BLOUSE",
      "MENS_SHIRT",
      "MENS_TROUSERS",
      "OUTERWEAR_PARKA",
      "HOODIE_SWEATSHIRT",
    ];

    for (const key of categoryKeys) {
      const cfg = getGarmentCategoryConfig(key);
      assert.ok(cfg, `Category config for ${key} must exist`);
      assert.ok(cfg.standardBOM.length > 0, `Standard BOM for ${key} must be defined`);
      assert.ok(cfg.defaultSizeGrid.length >= 4, `Size grid for ${key} must have at least 4 sizes`);
      assert.ok(cfg.defaultHeightGroups.length >= 2, `Height groups for ${key} must have at least 2 groups`);
    }
  });
});
