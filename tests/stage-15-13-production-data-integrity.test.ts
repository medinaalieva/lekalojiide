/**
 * LEKALOZHIYDE — STAGE 15.13 TEST SUITE
 * PRODUCTION DATA INTEGRITY & REAL GARMENT INTAKE READINESS
 *
 * 1. CAD Revision History Preservation (No hard deletions on base mutation, SUPERSEDED status, SHA-256)
 * 2. Revision Restoration (restorePieceRevision from geometryJson.revisionHistory)
 * 3. Safe Archival on Piece Deletion (Full snapshot preserved in ConstructorAuditLog)
 * 4. Multi-Level Production Status Decoupling (Piece, Revision, Full Project BOM)
 * 5. Physical Calibration Provenance Separation (AUTOMATED_TEST vs PHYSICALLY_VERIFIED)
 * 6. Master BOM for Coat "Cholpon" (13 Pieces: 4 present, 9 missing; segregated counters)
 * 7. Structured 6-Step Pattern Intake Flow (Original CAD, Tech sketch, BOM, Grading, Measurements, Physical PDF)
 * 8. Universality Across 10 Garment Categories (Single admin, single CAD constructor UI)
 */

import test from "node:test";
import assert from "node:assert/strict";
import * as crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { getGarmentCategoryConfig, getAllGarmentCategories } from "../src/modules/constructor/config/garment-categories.config";

const prisma = new PrismaClient();
const service = new ConstructorService(prisma as any);

const CHOLPON_PROJECT_ID = "68b6274e-0a62-4c02-89db-2773b4d3d17d";

test("STAGE 15.13: Production Data Integrity & Real Garment Intake Readiness", async (t) => {
  // TEST 1: CAD Revision History Preservation
  await t.test("1. CAD Revision History Preservation: Never hard delete revisions on geometry mutation", async () => {
    const testProject = await prisma.garmentProject.create({
      data: {
        title: "Revision History Preservation Test Garment",
        slug: `rev-hist-test-${Date.now()}`,
        category: "COAT",
        constructionType: "OVERSIZED_COAT",
        baseSize: "44",
        baseHeight: "170-176",
        status: "APPROVED",
        version: 1,
      },
    });

    const initialPoints = [
      { id: "p1", x: 0, y: 0 },
      { id: "p2", x: 300, y: 0 },
      { id: "p3", x: 300, y: 600 },
      { id: "p4", x: 0, y: 600 },
    ];

    const piece = await prisma.patternPiece.create({
      data: {
        projectId: testProject.id,
        name: "Передняя деталь ревизии",
        pieceCategory: "FRONT",
        geometryJson: {
          points: initialPoints,
          seamAllowanceMm: 15,
          notches: [{ x: 150, y: 0, name: "Вытачка" }],
        },
        areaMm2: 180000,
        perimeterMm: 1800,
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
        areaMm2: 200000,
        perimeterMm: 1900,
        checksumSha256: "test_sha256_mock_v1",
        geometryJson: {
          points: [
            { id: "p1", x: 0, y: 0 },
            { id: "p2", x: 320, y: 0 },
            { id: "p3", x: 320, y: 620 },
            { id: "p4", x: 0, y: 620 },
          ],
        },
      },
    });

    try {
      // 1. Mutate base piece geometry (simulating CAD patternmaker moving a corner point)
      const mutatedPoints = [
        { id: "p1", x: 0, y: 0 },
        { id: "p2", x: 350, y: 0 }, // +50 mm width mutation
        { id: "p3", x: 350, y: 630 },
        { id: "p4", x: 0, y: 630 },
      ];

      const updatedPiece = await service.updatePiece(
        piece.id,
        {
          geometryJson: {
            points: mutatedPoints,
            seamAllowanceMm: 15,
          },
          changeReason: "CORRECT_CHEST_LINE",
        },
        "test-user-uuid"
      );

      // Verify piece geometry updated
      assert.equal((updatedPiece.geometryJson as any).points.length, 4);

      // Verify revision history is recorded in geometryJson.revisionHistory
      const history = (updatedPiece.geometryJson as any).revisionHistory;
      assert.ok(Array.isArray(history), "Revision history must be an array");
      assert.equal(history.length, 1, "Must contain exactly 1 historical revision snapshot");
      assert.equal(history[0].revisionIndex, 1);
      assert.equal(history[0].changeReason, "CORRECT_CHEST_LINE");
      assert.equal(history[0].modifiedByUserId, "test-user-uuid");
      assert.ok(history[0].checksumSha256, "Prior SHA-256 must be preserved");
      assert.equal(history[0].points.length, 4);
      assert.equal(history[0].points[1].x, 300, "Historical snapshot must hold old X=300");

      // Verify prior GradedPieceRevision was NOT deleted, but superseded
      const revsAfter = await prisma.gradedPieceRevision.findMany({ where: { pieceId: piece.id } });
      assert.equal(revsAfter.length, 1, "Graded revision must NOT be deleted");
      assert.equal(revsAfter[0].status, "SUPERSEDED", "Status must be set to SUPERSEDED");
      assert.equal(
        revsAfter[0].validationStatus,
        "SUPERSEDED_BY_MUTATION",
        "Validation status must be marked superseded"
      );
      assert.equal(
        (revsAfter[0].geometryJson as any).invalidationReason,
        "BASE_GEOMETRY_MUTATED",
        "Invalidation reason must be recorded"
      );

      // Verify project approval was revoked
      const updatedProject = await prisma.garmentProject.findUnique({ where: { id: testProject.id } });
      assert.equal(updatedProject?.status, "IN_PROGRESS", "Project approval must revert to IN_PROGRESS");
      assert.equal(updatedProject?.version, 2, "Project version must increment");
    } finally {
      await prisma.gradedPieceRevision.deleteMany({ where: { projectId: testProject.id } }).catch(() => {});
      await prisma.patternPiece.deleteMany({ where: { projectId: testProject.id } }).catch(() => {});
      await prisma.garmentProject.delete({ where: { id: testProject.id } }).catch(() => {});
    }
  });

  // TEST 2: Revision Restoration
  await t.test("2. Revision Restoration: restorePieceRevision restores previous geometry from history", async () => {
    const testProject = await prisma.garmentProject.create({
      data: {
        title: "Revision Restoration Garment",
        slug: `restore-test-${Date.now()}`,
        category: "COAT",
        constructionType: "OVERSIZED_COAT",
        baseSize: "44",
        baseHeight: "170-176",
        status: "DRAFT",
      },
    });

    const initialPoints = [
      { id: "p1", x: 0, y: 0 },
      { id: "p2", x: 100, y: 0 },
      { id: "p3", x: 100, y: 100 },
      { id: "p4", x: 0, y: 100 },
    ];

    const piece = await prisma.patternPiece.create({
      data: {
        projectId: testProject.id,
        name: "Деталь для отката",
        pieceCategory: "FRONT",
        geometryJson: {
          points: initialPoints,
          seamAllowanceMm: 10,
        },
      },
    });

    try {
      // 1. Mutate geometry to revision 2
      await service.updatePiece(piece.id, {
        geometryJson: {
          points: [
            { id: "p1", x: 0, y: 0 },
            { id: "p2", x: 250, y: 0 },
            { id: "p3", x: 250, y: 250 },
            { id: "p4", x: 0, y: 250 },
          ],
        },
        changeReason: "MUTATION_STEP_1",
      });

      // 2. Restore revision 1
      const restored = await service.restorePieceRevision(piece.id, 1, "lead-patternmaker");
      assert.ok(restored, "Restoration must return updated piece");
      const currentPts = (restored.geometryJson as any).points;
      assert.equal(currentPts[1].x, 100, "X-coordinate must be restored to 100 mm");

      // Verify history now holds 2 entries (initial mutation + restoration record)
      const history = (restored.geometryJson as any).revisionHistory;
      assert.equal(history.length, 2);
      assert.ok(history[1].changeReason.includes("RESTORED_FROM_REVISION_1"));
    } finally {
      await prisma.gradedPieceRevision.deleteMany({ where: { projectId: testProject.id } }).catch(() => {});
      await prisma.patternPiece.deleteMany({ where: { projectId: testProject.id } }).catch(() => {});
      await prisma.garmentProject.delete({ where: { id: testProject.id } }).catch(() => {});
    }
  });

  // TEST 3: Safe Archival on Piece Deletion
  await t.test("3. Safe Archival on Piece Deletion: Full snapshot preserved in ConstructorAuditLog", async () => {
    const testProject = await prisma.garmentProject.create({
      data: {
        title: "Piece Archival Test Garment",
        slug: `archive-test-${Date.now()}`,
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
        name: "Деталь для архивации",
        pieceCategory: "COLLAR",
        geometryJson: {
          points: [
            { id: "c1", x: 0, y: 0 },
            { id: "c2", x: 200, y: 0 },
            { id: "c3", x: 200, y: 80 },
            { id: "c4", x: 0, y: 80 },
          ],
        },
      },
    });

    await prisma.gradedPieceRevision.create({
      data: {
        projectId: testProject.id,
        pieceId: piece.id,
        sizeCode: "46",
        heightCode: "170-176",
        status: "DEMO",
        validationStatus: "VALID",
        areaMm2: 16000,
        perimeterMm: 560,
        checksumSha256: "collar_rev_sha256",
        geometryJson: { points: [] },
      },
    });

    try {
      // Delete piece via service
      const delResult = await service.deletePiece(piece.id, "auditor-uuid");
      assert.equal(delResult.success, true);
      assert.equal(delResult.archived, true);

      // Verify piece deleted from active table
      const pieceAfter = await prisma.patternPiece.findUnique({ where: { id: piece.id } });
      assert.equal(pieceAfter, null);

      // Verify full archival log exists in ConstructorAuditLog
      const auditLog = await prisma.constructorAuditLog.findFirst({
        where: {
          projectId: testProject.id,
          action: "ARCHIVE_PIECE_DELETED",
        },
      });

      assert.ok(auditLog, "ARCHIVE_PIECE_DELETED audit record must exist");
      const details = auditLog!.detailsJson as any;
      assert.equal(details.pieceId, piece.id);
      assert.equal(details.pieceName, "Деталь для архивации");
      assert.equal(details.revisionsSnapshot.length, 1);
      assert.equal(details.revisionsSnapshot[0].status, "ARCHIVED_PIECE");
      assert.equal(details.revisionsSnapshot[0].checksumSha256, "collar_rev_sha256");
    } finally {
      await prisma.constructorAuditLog.deleteMany({ where: { projectId: testProject.id } }).catch(() => {});
      await prisma.garmentProject.delete({ where: { id: testProject.id } }).catch(() => {});
    }
  });

  // TEST 4: Multi-Level Production Status Decoupling
  await t.test("4. Multi-Level Production Status Decoupling: Piece, Revision, and Full Garment BOM", async () => {
    const intake = await service.getProjectIntakeStatus(CHOLPON_PROJECT_ID);

    // Level A: Status of individual pieces
    const frontPiece = intake.bom.items.find((p: any) => p.pieceCategory === "FRONT");
    assert.ok(frontPiece, "Front piece must exist in Cholpon BOM");
    assert.equal(frontPiece.cadSourceStatus, "PRESENT");
    assert.equal(frontPiece.geometryStatus, "VALID");
    assert.equal(frontPiece.hasBaseGeometry, true);

    const liningPiece = intake.bom.items.find((p: any) => p.name === "Подкладка полочки");
    assert.ok(liningPiece, "Lining piece must exist in specification");
    assert.equal(liningPiece.cadSourceStatus, "MISSING");
    assert.equal(liningPiece.geometryStatus, "MISSING_SOURCE");
    assert.equal(liningPiece.currentRevision, "NONE");
    assert.ok(liningPiece.blockingReason.includes("ОТСУТСТВУЕТ В ИСХОДНИКАХ"));

    // Level B: Status of individual revisions
    assert.ok(frontPiece.currentRevision, "Piece must indicate current revision status");

    // Level C: Garment set status (BOM Completeness & Project Gatekeeper)
    assert.equal(intake.bom.status, "INCOMPLETE_MISSING_PARTS");
    assert.equal(intake.readinessVerdict, "BLOCKED_BY_CONSTRUCTOR");
    assert.equal(intake.isStorefrontReady, false);
    assert.notEqual(intake.acceptanceStage, "PRODUCTION_READY");
  });

  // TEST 5: Physical Calibration Provenance Separation
  await t.test("5. Physical Calibration Provenance Separation: Distinguish AUTOMATED_TEST vs PHYSICALLY_VERIFIED", async () => {
    // 1. Check all 12 existing DB records are tagged AUTOMATED_TEST
    const existingCalibs = await prisma.physicalCalibrationRecord.findMany();
    assert.ok(existingCalibs.length >= 12, "At least 12 calibration records exist in DB");
    for (const c of existingCalibs) {
      assert.ok(
        c.notes?.includes("RECORD_TYPE: AUTOMATED_TEST") || c.notes?.includes("AUTOMATED_TEST"),
        `Existing record ${c.id} must be tagged as AUTOMATED_TEST`
      );
    }

    // 2. Evaluate stage with only AUTOMATED_TEST: Must NEVER satisfy PHYSICAL_PRINT_VERIFIED
    const stageCheck1 = ConstructorService.evaluatePatternAcceptanceStage({
      pieces: [{ name: "P1", areaMm2: 1000 }],
      rawAssets: [{ format: "DXF", fileSizeBytes: 1000, metadataJson: { authoringApp: "LibreCAD" } }],
      construction: { invalidCount: 0, warningCount: 0, validCount: 1 },
      calibrations: [
        {
          status: "CONFIRMED",
          maxDeviationMm: 0.2,
          notes: "[RECORD_TYPE: AUTOMATED_TEST] Automated test suite run",
        },
      ],
      rules: [{ status: "APPROVED" }],
      bom: { status: "COMPLETE", presentInCad: 1, totalRequired: 1 },
    });

    assert.equal(
      stageCheck1.stageProgress.PHYSICAL_PRINT_VERIFIED.passed,
      false,
      "AUTOMATED_TEST calibrations must NOT satisfy PHYSICAL_PRINT_VERIFIED"
    );
    assert.equal(stageCheck1.stageProgress.PHYSICAL_PRINT_VERIFIED.status, "BLOCKED");

    // 3. Evaluate stage with PHYSICALLY_VERIFIED genuine ruler measurement: Must pass!
    const stageCheck2 = ConstructorService.evaluatePatternAcceptanceStage({
      pieces: [{ name: "P1", areaMm2: 1000 }],
      rawAssets: [{ format: "DXF", fileSizeBytes: 1000, metadataJson: { authoringApp: "LibreCAD" } }],
      construction: { invalidCount: 0, warningCount: 0, validCount: 1 },
      calibrations: [
        {
          status: "CONFIRMED",
          maxDeviationMm: 0.2,
          notes: "[RECORD_TYPE: PHYSICALLY_VERIFIED] Поверка металлической линейкой ГОСТ 427-75 100.2 × 99.9 мм",
        },
      ],
      rules: [{ status: "APPROVED" }],
      bom: { status: "COMPLETE", presentInCad: 1, totalRequired: 1 },
    });

    assert.equal(
      stageCheck2.stageProgress.PHYSICAL_PRINT_VERIFIED.passed,
      true,
      "PHYSICALLY_VERIFIED record must satisfy PHYSICAL_PRINT_VERIFIED"
    );
  });

  // TEST 6: Master BOM for Coat "Cholpon" (13 Pieces) with Segregated Counters
  await t.test("6. Master BOM for Coat 'Cholpon': 13 pieces, 4 present, 9 missing, segregated counters", async () => {
    const bom = await service.getPatternPieceBOM(CHOLPON_PROJECT_ID);

    assert.equal(bom.totalRequired, 13, "Total required pieces for Coat Cholpon must be 13");
    assert.equal(bom.presentInCad, 4, "Present pieces in CAD must be 4");
    assert.equal(bom.missingCount, 9, "Missing pieces must be 9");
    assert.equal(bom.status, "INCOMPLETE_MISSING_PARTS");

    // Segregated counters
    assert.equal(bom.missingPiecesCount, 9, "Missing pieces counter must be 9");
    assert.ok(Array.isArray(bom.missingPiecesSummary), "missingPiecesSummary must be an array");
    assert.equal(bom.missingPiecesSummary.length, 9);

    assert.ok(bom.missingMaterialsCount > 0, "Missing materials counter must be > 0");
    assert.ok(bom.missingDocumentsCount > 0, "Missing documents counter must be > 0");

    // Verify 9 missing pieces list exactly matches Stage 15.12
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

    for (const exp of expectedMissing) {
      assert.ok(
        bom.missingPiecesSummary.some((m: string) => m.toLowerCase().includes(exp.toLowerCase())),
        `Missing list must include «${exp}»`
      );
    }

    // Verify item-level granular status fields exist on every piece
    for (const item of bom.items) {
      assert.ok(item.cadSourceStatus, "cadSourceStatus must be defined");
      assert.ok(item.geometryStatus, "geometryStatus must be defined");
      assert.ok(item.seamAllowanceStatus, "seamAllowanceStatus must be defined");
      assert.ok(item.notchesStatus, "notchesStatus must be defined");
      assert.ok(item.gradingStatus, "gradingStatus must be defined");
      assert.ok(item.currentRevision, "currentRevision must be defined");
    }
  });

  // TEST 7: 6-Step Pattern Intake Flow API
  await t.test("7. Structured 6-Step Pattern Intake Flow API: getPatternIntakeChecklist", async () => {
    const intakeChecklist = await service.getPatternIntakeChecklist(CHOLPON_PROJECT_ID);

    assert.equal(intakeChecklist.totalSteps, 6, "Must contain exactly 6 intake steps");
    assert.equal(intakeChecklist.checklist.length, 6);

    const stepKeys = intakeChecklist.checklist.map((c) => c.stepKey);
    assert.deepEqual(stepKeys, [
      "ORIGINAL_CAD_FILE",
      "TECHNICAL_SKETCH",
      "PIECE_SPECIFICATION_BOM",
      "GRADING_RULES_TABLE",
      "CONTROL_MEASUREMENTS",
      "PHYSICAL_PDF_CALIBRATION",
    ]);

    // Check that missing documents report status: MISSING without fake files
    const missingSteps = intakeChecklist.checklist.filter((c) => c.status === "MISSING");
    assert.ok(missingSteps.length > 0, "Must contain missing steps for Coat Cholpon");

    // Any present step must include SHA-256 and metadata
    for (const step of intakeChecklist.checklist) {
      if (step.status === "PRESENT" && step.document) {
        assert.ok(step.document.checksumSha256, `Step ${step.stepKey} must provide SHA-256`);
        assert.ok(step.document.type, `Step ${step.stepKey} must provide type`);
        assert.ok(step.document.projectId, `Step ${step.stepKey} must link to projectId`);
      }
    }
  });

  // TEST 8: Universality Across 10 Garment Categories
  await t.test("8. Universality: Architecture is shared across all 10 garment categories without duplication", async () => {
    const categories = getAllGarmentCategories();
    assert.equal(categories.length, 10, "Registry must contain 10 universal categories");

    const categoryCodes = categories.map((c) => c.category);
    assert.ok(categoryCodes.includes("WOMENS_COAT"));
    assert.ok(categoryCodes.includes("WOMENS_DRESS"));
    assert.ok(categoryCodes.includes("WOMENS_SKIRT"));
    assert.ok(categoryCodes.includes("WOMENS_PANTS"));
    assert.ok(categoryCodes.includes("BLOUSE_SHIRT"));
    assert.ok(categoryCodes.includes("BLAZER_JACKET"));
    assert.ok(categoryCodes.includes("VEST"));
    assert.ok(categoryCodes.includes("JUMPSUIT"));
    assert.ok(categoryCodes.includes("SUIT_SET"));
    assert.ok(categoryCodes.includes("KIDS_WEAR"));

    // Verify sole administrator
    const adminUser = await prisma.user.findFirst({ where: { role: "ADMIN" } });
    assert.ok(adminUser, "Admin user must exist");
    assert.equal(adminUser!.email, "admin@lekalojiide.com", "Sole admin must be admin@lekalojiide.com");

    const totalAdmins = await prisma.user.count({ where: { role: "ADMIN" } });
    assert.equal(totalAdmins, 1, "There must be exactly ONE administrator in the system");
  });
});
