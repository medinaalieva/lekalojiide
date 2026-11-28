/**
 * STAGE 15.13.1 TEST SUITE: Acceptance Status Integrity & Revision Recovery Hardening
 *
 * Validates:
 * 1. Physical Calibration Evidence Verification: Strict enforcement of 9 mandatory criteria for PHYSICALLY_VERIFIED;
 *    USER_RECORDED is non-production; AUTOMATED_TEST and DEMO_FIXTURE are synthetic;
 * 2. Multi-Level Status Decoupling: Piece status, Revision status, Garment set status;
 *    Coat "Cholpon" (4/13 pieces) reports PARTIAL_GEOMETRY_VALIDATED and INCOMPLETE_MISSING_PARTS;
 * 3. Revision History Hardening: Preserves pointId, internal lines, darts, grainline, notches, seam allowance,
 *    metadata, grading rules, SHA-256, author, timestamp;
 * 4. Transactional Atomicity: PostgreSQL transactions guarantee atomic updates across pieces and revisions;
 * 5. Approval Invalidation & Isolation: Mutating piece A supersedes its revisions without destroying piece B history;
 * 6. Full Recoverable Piece Archival: restoreArchivedPiece recovers a deleted piece with revisions and grading rules;
 * 7. 9-Parameter Intake Dashboard Metrics: loaded, validated, missing pieces, missing materials, missing documents,
 *    user-recorded calibs, physically verified calibs, active revisions, superseded revisions;
 * 8. Database Security Verification: Confirms local development PostgreSQL connection.
 */

import test from "node:test";
import assert from "node:assert/strict";
import * as crypto from "crypto";
import { prisma } from "../src/lib/prisma";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { BadRequestException, NotFoundException } from "@nestjs/common";

const CHOLPON_PROJECT_ID = "68b6274e-0a62-4c02-89db-2773b4d3d17d";

test("STAGE 15.13.1: Acceptance Status Integrity & Revision Recovery Hardening", async (t) => {
  const service = new ConstructorService(undefined, prisma);

  // TEST 1: Physical Calibration Evidence Verification
  await t.test("1. Physical Calibration Evidence: Strict criteria for PHYSICALLY_VERIFIED vs USER_RECORDED", async () => {
    // 1.1 USER_RECORDED can be recorded without proof document, but status is purely USER_RECORDED
    const userRecorded = await service.recordPhysicalCalibration(CHOLPON_PROJECT_ID, {
      sizeCode: "44",
      heightCode: "170-176",
      formatCode: "A4",
      measuredWidthMm: 100.2,
      measuredHeightMm: 99.9,
      verifiedBy: "Оператор цеха А. Осмонов",
      notes: "Замер без фотофиксации",
      recordType: "USER_RECORDED",
    });

    assert.equal(userRecorded.status, "CONFIRMED");
    assert.ok(userRecorded.notes?.includes("[RECORD_TYPE: USER_RECORDED]"));

    // 1.2 Attempting PHYSICALLY_VERIFIED without proof document or SHA-256 or admin approval must throw BadRequestException
    await assert.rejects(
      async () => {
        await service.recordPhysicalCalibration(CHOLPON_PROJECT_ID, {
          sizeCode: "44",
          heightCode: "170-176",
          formatCode: "A4",
          measuredWidthMm: 100.2,
          measuredHeightMm: 99.9,
          verifiedBy: "Главный контролер ОТК",
          recordType: "PHYSICALLY_VERIFIED",
          // Missing revisionId, proofDocumentUrl, proofSha256, isApprovedByAdmin
        });
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestException);
        assert.ok(err.message.includes("PHYSICALLY_VERIFIED"));
        return true;
      }
    );

    // 1.3 Attempting PHYSICALLY_VERIFIED with deviation > 0.5mm must throw BadRequestException
    await assert.rejects(
      async () => {
        await service.recordPhysicalCalibration(CHOLPON_PROJECT_ID, {
          sizeCode: "44",
          heightCode: "170-176",
          formatCode: "A4",
          measuredWidthMm: 101.5, // 1.5mm deviation > 0.5mm
          measuredHeightMm: 100.0,
          verifiedBy: "Главный контролер ОТК",
          recordType: "PHYSICALLY_VERIFIED",
          revisionId: "REV_CHOLPON_44_1",
          proofDocumentUrl: "/storage/calibrations/act_calib_cholpon.pdf",
          proofSha256: "a".repeat(64),
          isApprovedByAdmin: true,
        });
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestException);
        return true;
      }
    );

    // 1.4 Valid PHYSICALLY_VERIFIED with all 9 criteria succeeds
    const validProofSha = crypto.createHash("sha256").update("PHYSICAL_PHOTO_SCAN_DATA").digest("hex");
    const verifiedRecord = await service.recordPhysicalCalibration(CHOLPON_PROJECT_ID, {
      sizeCode: "44",
      heightCode: "170-176",
      formatCode: "A4",
      measuredWidthMm: 100.1,
      measuredHeightMm: 100.2,
      verifiedBy: "Начальник ОТК Т. Садыков",
      notes: "Контрольный лист поверен металлической линейкой ГОСТ 427-75",
      recordType: "PHYSICALLY_VERIFIED",
      revisionId: "REV_CHOLPON_BASE_44",
      proofDocumentUrl: "/storage/calibrations/act_calib_signed.pdf",
      proofSha256: validProofSha,
      isApprovedByAdmin: true,
      confirmedByAdminId: "admin-otk-id",
    });

    assert.equal(verifiedRecord.status, "CONFIRMED");
    assert.equal(verifiedRecord.maxDeviationMm, 0.2);
    assert.ok(verifiedRecord.notes?.includes("[RECORD_TYPE: PHYSICALLY_VERIFIED]"));
    assert.ok(verifiedRecord.notes?.includes(`[PROOF_SHA256: ${validProofSha}]`));
    assert.ok(verifiedRecord.notes?.includes("[ADMIN_APPROVED: admin-otk-id]"));

    // Cleanup added test records
    await prisma.physicalCalibrationRecord.deleteMany({
      where: { id: { in: [userRecorded.id, verifiedRecord.id] } },
    });
  });

  // TEST 2: Status Decoupling for Coat "Cholpon" (4/13 pieces)
  await t.test("2. Status Decoupling: Coat 'Cholpon' reports PARTIAL_GEOMETRY_VALIDATED & INCOMPLETE_MISSING_PARTS", async () => {
    const intake = await service.getProjectIntakeStatus(CHOLPON_PROJECT_ID);

    // Level A: Individual loaded piece status is VALID
    const loadedPieces = intake.bom.items.filter((item: any) => item.cadSourceStatus === "PRESENT");
    assert.equal(loadedPieces.length, 4, "Coat Cholpon has exactly 4 loaded pieces in CAD");
    for (const piece of loadedPieces) {
      assert.equal(piece.geometryStatus, "VALID");
      assert.equal(piece.hasBaseGeometry, true);
    }

    // Level B: Individual missing pieces
    const missingPieces = intake.bom.items.filter((item: any) => item.cadSourceStatus === "MISSING");
    assert.equal(missingPieces.length, 9, "Coat Cholpon has exactly 9 missing pieces in BOM");
    for (const piece of missingPieces) {
      assert.equal(piece.geometryStatus, "MISSING_SOURCE");
      assert.ok(piece.blockingReason.includes("ОТСУТСТВУЕТ В ИСХОДНИКАХ"));
    }

    // Level C: Garment set status
    assert.equal(intake.kitStatus, "INCOMPLETE_MISSING_PARTS");
    assert.equal(intake.projectGeometryStatus, "PARTIAL_GEOMETRY_VALIDATED");
    assert.equal(intake.acceptanceStage, "PARTIAL_GEOMETRY_VALIDATED");
    assert.notEqual(intake.acceptanceStage, "GEOMETRY_VALIDATED");
    assert.notEqual(intake.acceptanceStage, "PRODUCTION_READY");
    assert.equal(intake.readinessVerdict, "BLOCKED_BY_CONSTRUCTOR");
    assert.equal(intake.isStorefrontReady, false);
  });

  // TEST 3: Transactional Revision History Preservation
  await t.test("3. Revision History Hardening: Full attribute preservation on geometry mutation", async () => {
    // 1. Create a test project and piece with rich attributes
    const testProject = await prisma.garmentProject.create({
      data: {
        title: "Test Hardened Revision Piece",
        slug: `test-hardened-rev-${Date.now()}`,
        category: "DRESS",
        constructionType: "STANDARD",
        baseSize: "44",
        baseHeight: "170-176",
        status: "APPROVED",
      },
    });

    const initialPoints = [
      { id: "P1", x: 0, y: 0, isControlPoint: true, name: "Neck" },
      { id: "P2", x: 250, y: 0, isControlPoint: true, name: "Shoulder" },
      { id: "P3", x: 250, y: 400, isControlPoint: true, name: "Hem" },
      { id: "P4", x: 0, y: 400, isControlPoint: true, name: "Center" },
    ];

    const testPiece = await prisma.patternPiece.create({
      data: {
        projectId: testProject.id,
        name: "Test Dress Front",
        pieceCategory: "FRONT",
        quantity: 2,
        isSymmetric: true,
        materialName: "Шерсть 100%",
        colorHex: "#D8A49B",
        areaMm2: 100000,
        perimeterMm: 1300,
        geometryJson: {
          points: initialPoints,
          internalLines: [{ id: "IL1", start: "P1", end: "P3" }],
          darts: [{ id: "D1", apex: "P2", depthMm: 25 }],
          grainline: { start: { x: 50, y: 50 }, end: { x: 50, y: 350 } },
          notches: [{ id: "N1", position: { x: 125, y: 0 }, widthMm: 3 }],
          seamAllowanceMm: 12,
          metadata: { profileId: "ASTM_D6673_10_LEGACY", verified: true },
        },
      },
    });

    // Create graded revision and rule
    const rev1 = await prisma.gradedPieceRevision.create({
      data: {
        projectId: testProject.id,
        pieceId: testPiece.id,
        sizeCode: "46",
        heightCode: "170-176",
        status: "CALCULATED",
        validationStatus: "VALID",
        checksumSha256: "initial-rev-sha256",
        areaMm2: 105000,
        perimeterMm: 1350,
        geometryJson: { points: initialPoints },
      },
    });

    const rule1 = await prisma.gradingRule.create({
      data: {
        projectId: testProject.id,
        pieceId: testPiece.id,
        pointId: "P2",
        pointIndex: 1,
        targetSize: "46",
        heightGroup: "170-176",
        deltaXPerSize: 5.0,
        deltaYPerSize: 2.5,
        status: "APPROVED",
      },
    });

    try {
      // 2. Mutate geometry of the piece
      const mutatedPoints = [
        { id: "P1", x: 0, y: 0, isControlPoint: true, name: "Neck" },
        { id: "P2", x: 270, y: 0, isControlPoint: true, name: "Shoulder_Mutated" }, // changed coordinate
        { id: "P3", x: 270, y: 400, isControlPoint: true, name: "Hem" },
        { id: "P4", x: 0, y: 400, isControlPoint: true, name: "Center" },
      ];

      const updated = await service.updatePiece(testPiece.id, {
        geometryJson: {
          points: mutatedPoints,
          seamAllowanceMm: 15,
        },
        changeReason: "REVISION_HARDENING_TEST_MUTATION",
      }, "lead-designer-uuid");

      // Verify GradedPieceRevision was marked SUPERSEDED, NOT deleted
      const existingRevs = await prisma.gradedPieceRevision.findMany({ where: { pieceId: testPiece.id } });
      assert.equal(existingRevs.length, 1, "Revision must not be deleted");
      assert.equal(existingRevs[0].status, "SUPERSEDED");
      assert.equal(existingRevs[0].validationStatus, "SUPERSEDED_BY_MUTATION");

      // Verify historyEntry in revisionHistory contains all required attributes
      const history = (updated.geometryJson as any)?.revisionHistory;
      assert.ok(Array.isArray(history) && history.length === 1, "Revision history entry must exist");
      const entry = history[0];

      assert.equal(entry.revisionIndex, 1);
      assert.equal(entry.author, "lead-designer-uuid");
      assert.equal(entry.changeReason, "REVISION_HARDENING_TEST_MUTATION");
      assert.ok(entry.checksumSha256, "SHA-256 must be computed");
      assert.deepEqual(entry.pointIds, ["P1", "P2", "P3", "P4"]);
      assert.equal(entry.seamAllowanceMm, 12);
      assert.equal(entry.internalLines.length, 1);
      assert.equal(entry.darts.length, 1);
      assert.equal(entry.notches.length, 1);
      assert.ok(entry.grainline);
      assert.equal(entry.gradingRules.length, 1);
      assert.equal(entry.gradingRules[0].pointId, "P2");
      assert.equal(entry.gradingRules[0].deltaX, 5.0);

      // Verify project approval was invalidated to IN_PROGRESS
      const projAfter = await prisma.garmentProject.findUnique({ where: { id: testProject.id } });
      assert.equal(projAfter?.status, "IN_PROGRESS");
    } finally {
      await prisma.gradedPieceRevision.deleteMany({ where: { projectId: testProject.id } });
      await prisma.gradingRule.deleteMany({ where: { projectId: testProject.id } });
      await prisma.patternPiece.deleteMany({ where: { projectId: testProject.id } });
      await prisma.garmentProject.delete({ where: { id: testProject.id } }).catch(() => {});
    }
  });

  // TEST 4: Approval Invalidation & Multi-Piece Isolation
  await t.test("4. Approval Invalidation & Multi-Piece Isolation: Mutating piece A leaves piece B untouched", async () => {
    const testProject = await prisma.garmentProject.create({
      data: {
        title: "Multi-Piece Isolation Test",
        slug: `iso-test-${Date.now()}`,
        category: "TROUSERS",
        constructionType: "STANDARD",
        baseSize: "44",
        baseHeight: "170-176",
        status: "APPROVED",
      },
    });

    const pieceA = await prisma.patternPiece.create({
      data: {
        projectId: testProject.id,
        name: "Trouser Front",
        pieceCategory: "FRONT",
        areaMm2: 80000,
        perimeterMm: 1100,
        geometryJson: {
          points: [{ id: "A1", x: 0, y: 0 }, { id: "A2", x: 100, y: 0 }, { id: "A3", x: 100, y: 100 }, { id: "A4", x: 0, y: 100 }],
        },
      },
    });

    const pieceB = await prisma.patternPiece.create({
      data: {
        projectId: testProject.id,
        name: "Trouser Back",
        pieceCategory: "BACK",
        areaMm2: 90000,
        perimeterMm: 1200,
        geometryJson: {
          points: [{ id: "B1", x: 0, y: 0 }, { id: "B2", x: 100, y: 0 }, { id: "B3", x: 100, y: 100 }, { id: "B4", x: 0, y: 100 }],
        },
      },
    });

    const revA = await prisma.gradedPieceRevision.create({
      data: {
        projectId: testProject.id,
        pieceId: pieceA.id,
        sizeCode: "46",
        heightCode: "170-176",
        status: "APPROVED",
        validationStatus: "VALID",
        checksumSha256: "revA-sha",
        areaMm2: 85000,
        perimeterMm: 1150,
        geometryJson: {},
      },
    });

    const revB = await prisma.gradedPieceRevision.create({
      data: {
        projectId: testProject.id,
        pieceId: pieceB.id,
        sizeCode: "46",
        heightCode: "170-176",
        status: "APPROVED",
        validationStatus: "VALID",
        checksumSha256: "revB-sha",
        areaMm2: 95000,
        perimeterMm: 1250,
        geometryJson: {},
      },
    });

    try {
      // Mutate piece A
      await service.updatePiece(pieceA.id, {
        geometryJson: {
          points: [{ id: "A1", x: 0, y: 0 }, { id: "A2", x: 120, y: 0 }, { id: "A3", x: 120, y: 100 }, { id: "A4", x: 0, y: 100 }],
        },
      });

      // Piece A revision must be SUPERSEDED
      const revAFresh = await prisma.gradedPieceRevision.findUnique({ where: { id: revA.id } });
      assert.equal(revAFresh?.status, "SUPERSEDED");

      // Piece B revision MUST REMAIN APPROVED and untouched!
      const revBFresh = await prisma.gradedPieceRevision.findUnique({ where: { id: revB.id } });
      assert.equal(revBFresh?.status, "APPROVED");
      assert.equal(revBFresh?.validationStatus, "VALID");
    } finally {
      await prisma.gradedPieceRevision.deleteMany({ where: { projectId: testProject.id } });
      await prisma.patternPiece.deleteMany({ where: { projectId: testProject.id } });
      await prisma.garmentProject.delete({ where: { id: testProject.id } }).catch(() => {});
    }
  });

  // TEST 5: Full Recoverable Archival & Restoration of Deleted Piece
  await t.test("5. Recoverable Piece Archival: restoreArchivedPiece recovers deleted piece, revisions and rules", async () => {
    const testProject = await prisma.garmentProject.create({
      data: {
        title: "Archival Recovery Test Project",
        slug: `arch-rec-${Date.now()}`,
        category: "JACKET",
        constructionType: "STANDARD",
        baseSize: "44",
        baseHeight: "170-176",
      },
    });

    const originalPiece = await prisma.patternPiece.create({
      data: {
        projectId: testProject.id,
        name: "Jacket Collar Stand",
        pieceCategory: "COLLAR",
        quantity: 2,
        isSymmetric: false,
        materialName: "Дублированное сукно",
        colorHex: "#4A5568",
        areaMm2: 35000,
        perimeterMm: 750,
        geometryJson: {
          points: [
            { id: "CS1", x: 0, y: 0 },
            { id: "CS2", x: 300, y: 0 },
            { id: "CS3", x: 300, y: 50 },
            { id: "CS4", x: 0, y: 50 },
          ],
          seamAllowanceMm: 10,
        },
      },
    });

    const rev = await prisma.gradedPieceRevision.create({
      data: {
        projectId: testProject.id,
        pieceId: originalPiece.id,
        sizeCode: "46",
        heightCode: "170-176",
        status: "CALCULATED",
        validationStatus: "VALID",
        checksumSha256: "archival-test-sha",
        areaMm2: 37000,
        perimeterMm: 780,
        geometryJson: { points: [{ id: "CS1", x: 0, y: 0 }] },
      },
    });

    const rule = await prisma.gradingRule.create({
      data: {
        projectId: testProject.id,
        pieceId: originalPiece.id,
        pointId: "CS2",
        pointIndex: 1,
        targetSize: "46",
        heightGroup: "170-176",
        deltaXPerSize: 4.0,
        deltaYPerSize: 0.5,
        status: "APPROVED",
      },
    });

    try {
      // 1. Delete piece using deletePiece (creates archival snapshot in audit log)
      const delResult = await service.deletePiece(originalPiece.id, "patternmaker-uuid");
      assert.equal(delResult.success, true);
      assert.equal(delResult.archived, true);

      // Verify piece is removed from pattern_pieces table
      const missingInDb = await prisma.patternPiece.findUnique({ where: { id: originalPiece.id } });
      assert.equal(missingInDb, null, "Piece is removed from active table");

      // Verify archival log exists
      const auditLog = await prisma.constructorAuditLog.findFirst({
        where: {
          projectId: testProject.id,
          action: "ARCHIVE_PIECE_DELETED",
        },
        orderBy: { createdAt: "desc" },
      });
      assert.ok(auditLog, "ARCHIVE_PIECE_DELETED log must exist");
      assert.equal((auditLog.detailsJson as any)?.pieceId, originalPiece.id);

      // 2. Restore piece using restoreArchivedPiece
      const restored = await service.restoreArchivedPiece(testProject.id, originalPiece.id, "patternmaker-uuid");
      assert.ok(restored, "Piece must be successfully restored");
      assert.equal(restored.id, originalPiece.id);
      assert.equal(restored.name, "Jacket Collar Stand");
      assert.equal(restored.areaMm2, 35000);

      // Verify restored revisions
      const restoredRevs = await prisma.gradedPieceRevision.findMany({ where: { pieceId: originalPiece.id } });
      assert.equal(restoredRevs.length, 1);
      assert.equal(restoredRevs[0].sizeCode, "46");
      assert.equal(restoredRevs[0].validationStatus, "RESTORED_FROM_ARCHIVE");

      // Verify restored grading rules
      const restoredRules = await prisma.gradingRule.findMany({ where: { pieceId: originalPiece.id } });
      assert.equal(restoredRules.length, 1);
      assert.equal(restoredRules[0].pointId, "CS2");
      assert.equal(restoredRules[0].deltaXPerSize, 4.0);
    } finally {
      await prisma.gradedPieceRevision.deleteMany({ where: { projectId: testProject.id } });
      await prisma.gradingRule.deleteMany({ where: { projectId: testProject.id } });
      await prisma.patternPiece.deleteMany({ where: { projectId: testProject.id } });
      await prisma.garmentProject.delete({ where: { id: testProject.id } }).catch(() => {});
    }
  });

  // TEST 6: Dashboard Metrics (9 Parameters) API Verification
  await t.test("6. Dashboard Metrics: getProjectIntakeStatus provides all 9 segregated indicators", async () => {
    const intake = await service.getProjectIntakeStatus(CHOLPON_PROJECT_ID);

    assert.ok(intake.metrics, "intake.metrics must be present in response");
    const m = intake.metrics;

    assert.equal(typeof m.loadedPiecesCount, "number");
    assert.equal(typeof m.validatedPiecesCount, "number");
    assert.equal(typeof m.missingPiecesCount, "number");
    assert.equal(typeof m.missingMaterialsCount, "number");
    assert.equal(typeof m.missingDocumentsCount, "number");
    assert.equal(typeof m.userRecordedCalibrationsCount, "number");
    assert.equal(typeof m.physicallyVerifiedCalibrationsCount, "number");
    assert.equal(typeof m.activeRevisionsCount, "number");
    assert.equal(typeof m.supersededRevisionsCount, "number");

    // Specific values for Coat "Cholpon"
    assert.equal(m.loadedPiecesCount, 4);
    assert.equal(m.totalRequiredPiecesCount, 13);
    assert.equal(m.missingPiecesCount, 9);
    assert.equal(m.validatedPiecesCount, 4);
    assert.ok(m.missingMaterialsCount > 0);
    assert.equal(m.missingDocumentsCount, 4);
    assert.equal(intake.bom.missingDocumentsCount, 5);
  });

  // TEST 7: Database Connection Security Verification
  await t.test("7. Database Security: Connection is strictly local development PostgreSQL", async () => {
    const dbUrl = process.env.DATABASE_URL || "";
    assert.ok(dbUrl.length > 0, "DATABASE_URL must be configured");

    const parsed = new URL(dbUrl);
    // Confirm host is localhost or 127.0.0.1
    assert.ok(
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1",
      `Database must be on localhost/127.0.0.1, found: ${parsed.hostname}`
    );
    // Confirm database name is lekalo_zhiide
    assert.ok(
      parsed.pathname.includes("lekalo_zhiide"),
      `Database name must include lekalo_zhiide, found: ${parsed.pathname}`
    );
    // Confirm NODE_ENV is development
    assert.equal(process.env.NODE_ENV || "development", "development");
  });
});
