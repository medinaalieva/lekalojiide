import { describe, it } from "node:test";
import * as assert from "node:assert";
import * as crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { PatternGeometryEngine } from "../src/modules/constructor/geometry/pattern-geometry.engine";

describe("STAGE 15.5: Real Pattern Intake & Production Readiness Tests", () => {
  const prisma = new PrismaClient();
  const service = new ConstructorService(prisma as any);
  const CHOLPON_PROJECT_ID = "68b6274e-0a62-4c02-89db-2773b4d3d17d";

  it("1. Asset Intake Audit: Cholpon Coat in DB has NO_FILES, 0 active pattern versions, and 1 DEMO 3D model", async () => {
    const product = await prisma.product.findFirst({
      where: { slug: "palto-oversayz-cholpon" },
      include: {
        variants: {
          include: {
            digitalFiles: {
              where: { isActive: true },
              include: { versions: true },
            },
          },
        },
        models3d: true,
        technicalDrawings: true,
      },
    });

    assert.ok(product, "Product Cholpon must exist in DB");
    assert.strictEqual(product.readinessStatus, "NO_FILES");
    assert.strictEqual(product.variants.length, 16, "Must have exactly 16 variants");

    // All 16 variants must have 0 active files with versions (customer delivery guard)
    let activeFilesCount = 0;
    for (const v of product.variants) {
      const active = v.digitalFiles.filter((df) => df.versions.length > 0);
      activeFilesCount += active.length;
    }
    assert.strictEqual(activeFilesCount, 0, "No customer-facing pattern files released");

    // 3D model must be demo
    assert.ok(product.models3d.length > 0);
    assert.strictEqual(product.models3d[0].isDemo, true, "3D model must be marked as DEMO");
  });

  it("2. Complete Pattern Pieces BOM: Specification verifies 13 required parts (4 in CAD, 9 missing)", async () => {
    const bom = await service.getPatternPieceBOM(CHOLPON_PROJECT_ID);

    assert.strictEqual(bom.projectId, CHOLPON_PROJECT_ID);
    assert.strictEqual(bom.totalRequired, 13, "Master industrial BOM must require 13 parts");
    assert.strictEqual(bom.presentInCad, 4, "Only 4 template pieces present in CAD");
    assert.strictEqual(bom.missingCount, 9, "9 pieces must be missing");
    assert.strictEqual(bom.completenessPercentage, 31);
    assert.strictEqual(bom.status, "INCOMPLETE_MISSING_PARTS");

    // Check specific pieces
    const front = bom.items.find((p) => p.pieceCategory === "FRONT");
    assert.ok(front);
    assert.strictEqual(front.hasBaseGeometry, true);
    assert.strictEqual(front.checkStatus, "IN_PROGRESS_TEMPLATE");

    const facing = bom.items.find((p) => p.name.includes("Подборт"));
    assert.ok(facing);
    assert.strictEqual(facing.hasBaseGeometry, false);
    assert.strictEqual(facing.checkStatus, "MISSING_SOURCE");

    const liningFront = bom.items.find((p) => p.name.includes("Подкладка полочки"));
    assert.ok(liningFront);
    assert.strictEqual(liningFront.materialType, "LINING");
    assert.strictEqual(liningFront.checkStatus, "MISSING_SOURCE");
  });

  it("3. Raw CAD Assets Tracking: Registers vector file metadata immutably", async () => {
    const sampleFileBuffer = Buffer.from("0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nEOF");
    const sha256 = crypto.createHash("sha256").update(sampleFileBuffer).digest("hex");

    const asset = await service.addRawAsset(CHOLPON_PROJECT_ID, {
      originalFileName: "cholpon_master_layout_v1.dxf",
      format: "DXF_AAMA",
      fileSizeBytes: sampleFileBuffer.length,
      checksumSha256: sha256,
      units: "mm",
      scale: "1:1",
      pieceCount: 4,
      version: 1,
      verificationStatus: "PENDING_REVIEW",
      allowDuplicate: true,
      metadataJson: {
        rawContent: sampleFileBuffer.toString("utf-8"),
        layers: ["CUT", "SEW", "GRAIN", "NOTCH"],
        author: "Chief Pattern Maker",
      },
    });

    assert.ok(asset.id);
    assert.strictEqual(asset.originalFileName, "cholpon_master_layout_v1.dxf");
    assert.strictEqual(asset.format, "DXF_AAMA");
    assert.strictEqual(asset.scale, "1:1");
    assert.strictEqual(asset.units, "mm");
    assert.strictEqual(asset.checksumSha256, sha256);

    const list = await service.listRawAssets(CHOLPON_PROJECT_ID);
    assert.ok(list.length > 0);
    assert.ok(list.some((a) => a.id === asset.id));
  });

  it("4. Base Construction Geometry Verification: Detects closed loop, notches edge contact, and grainlines", async () => {
    const construction = await service.getBaseConstructionVerification(CHOLPON_PROJECT_ID);

    assert.strictEqual(construction.totalPieces, 4);
    assert.strictEqual(construction.invalidCount, 0, "All 4 template pieces must be geometrically valid polygons");

    for (const p of construction.pieces) {
      assert.strictEqual(p.isClosedLoop, true, `Piece ${p.name} must form a closed loop`);
      assert.strictEqual(p.isSelfIntersect, false, `Piece ${p.name} must not self-intersect`);
      assert.strictEqual(p.hasSeamAllowance, true, `Piece ${p.name} must have seam allowance`);
      assert.ok(p.dimensions.areaMm2 > 0);
      assert.ok(p.dimensions.perimeterMm > 0);
    }
  });

  it("5. Geometric Anomaly Detection: PatternGeometryEngine flags open polygons and out-of-boundary grainlines", () => {
    // Piece with open contour (less than 3 vertices cannot form a closed loop)
    const openPiece = {
      id: "test-open",
      name: "Тестовая разомкнутая деталь",
      geometryJson: {
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ],
        seamAllowanceMm: 10,
      },
    };
    const resOpen = PatternGeometryEngine.verifyBasePieceConstruction(openPiece);
    assert.strictEqual(resOpen.isClosedLoop, false);
    assert.strictEqual(resOpen.status, "INVALID");
    assert.ok(resOpen.errors.some((e) => e.includes("разомкнут")));

    // Piece with grainline extending outside the polygon
    const outGrainlinePiece = {
      id: "test-grain",
      name: "Деталь с выходящей долевой",
      geometryJson: {
        points: [
          { x: 0, y: 0 },
          { x: 200, y: 0 },
          { x: 200, y: 200 },
          { x: 0, y: 200 },
          { x: 0, y: 0 },
        ],
        seamAllowanceMm: 10,
        grainline: { x1: 50, y1: 50, x2: 300, y2: 50 }, // x2 = 300 is outside polygon (width 200)
      },
    };
    const resGrain = PatternGeometryEngine.verifyBasePieceConstruction(outGrainlinePiece);
    assert.strictEqual(resGrain.grainlineValid, false);
    assert.strictEqual(resGrain.status, "INVALID");
    assert.ok(resGrain.errors.some((e) => e.includes("выходят за пределы")));
  });

  it("6. Grading Table Intake: Unapproved grading table sets NOT_APPROVED and keeps export blocked", async () => {
    const pieces = await prisma.patternPiece.findMany({ where: { projectId: CHOLPON_PROJECT_ID } });
    assert.ok(pieces.length > 0);

    const importResult = await service.importGradingRulesTable(CHOLPON_PROJECT_ID, {
      baseSize: "44",
      ruleSource: "ГОСТ 17522-72 (Предварительный черновик)",
      author: "Инженер-конструктор (без электронной подписи)",
      approvalStatus: "NOT_APPROVED",
      rules: [
        {
          pieceId: pieces[0].id,
          pointIndex: 0,
          pointId: "P0",
          targetSize: "46",
          heightGroup: "170-176",
          deltaX: 10.0,
          deltaY: 5.0,
          units: "mm",
          approvalStatus: "NOT_APPROVED",
        },
      ],
    });

    assert.strictEqual(importResult.rulesCount, 1);
    assert.strictEqual(importResult.approvalStatus, "NOT_APPROVED");

    // Production export attempt MUST still be rejected with HTTP 400
    await assert.rejects(
      async () => {
        await service.exportProject(CHOLPON_PROJECT_ID, {
          format: "PDF_A4",
          sizeCode: "46",
          heightCode: "170-176",
          isProductionExport: true,
        });
      },
      (err: any) => {
        const statusCode = err.statusCode || (err.getStatus ? err.getStatus() : err.status);
        assert.strictEqual(statusCode, 400);
        assert.ok(err.message.includes("PRODUCTION_EXPORT_BLOCKED"));
        return true;
      }
    );
  });

  it("7. Production 16-Variant Matrix: Accurately reports BLOCKED_BY_CONSTRUCTOR for all 16 variants", async () => {
    const matrix = await service.getProductionVariantMatrix(CHOLPON_PROJECT_ID);

    assert.strictEqual(matrix.totalVariants, 16);
    assert.strictEqual(matrix.readyCount, 0, "No variant should be ready before real intake & physical test");
    assert.strictEqual(matrix.blockedCount, 16);
    assert.strictEqual(matrix.overallStatus, "BLOCKED_BY_CONSTRUCTOR");

    // Every single variant must have exportPermission = BLOCKED_BY_CONSTRUCTOR
    for (const v of matrix.variants) {
      assert.strictEqual(v.exportPermission, "BLOCKED_BY_CONSTRUCTOR");
      assert.ok(v.blockReasons.length > 0);
    }
  });

  it("8. Physical PDF Ruler Calibration: Accurately validates 100 x 100 mm square tolerance (<= 0.5 mm)", async () => {
    // 1. Successful calibration within 0.5 mm tolerance
    const passRecord = await service.recordPhysicalCalibration(CHOLPON_PROJECT_ID, {
      sizeCode: "44",
      heightCode: "170-176",
      formatCode: "A4",
      measuredWidthMm: 100.2,
      measuredHeightMm: 99.8,
      verifiedBy: "Старший закройщик А. Осмонова",
      notes: "Лазерная печать без масштабирования. Отклонение 0.2 мм в пределах нормы.",
    });

    assert.strictEqual(passRecord.status, "CONFIRMED");
    assert.strictEqual(passRecord.maxDeviationMm, 0.2);
    assert.strictEqual(passRecord.verifiedBy, "Старший закройщик А. Осмонова");

    // 2. Failed calibration exceeding 0.5 mm tolerance (e.g. Fit to Page scaling error)
    const failRecord = await service.recordPhysicalCalibration(CHOLPON_PROJECT_ID, {
      sizeCode: "46",
      heightCode: "170-176",
      formatCode: "A4",
      measuredWidthMm: 94.0, // Scaled down to ~94% due to printer margins
      measuredHeightMm: 94.0,
      verifiedBy: "Старший закройщик А. Осмонова",
      notes: "Брак печати: включено масштабирование 'Fit to Printable Area'. Перепечатать 100%.",
    });

    assert.strictEqual(failRecord.status, "FAILED");
    assert.strictEqual(failRecord.maxDeviationMm, 6.0);

    const logs = await service.listCalibrationRecords(CHOLPON_PROJECT_ID);
    assert.ok(logs.some((l) => l.id === passRecord.id));
    assert.ok(logs.some((l) => l.id === failRecord.id));
  });

  it("9. Unified Intake Status API: Consolidates BOM, geometry, matrix, calibration, and BLOCKED verdict", async () => {
    const intake = await service.getProjectIntakeStatus(CHOLPON_PROJECT_ID);

    assert.strictEqual(intake.projectId, CHOLPON_PROJECT_ID);
    assert.strictEqual(intake.readinessVerdict, "BLOCKED_BY_CONSTRUCTOR");
    assert.strictEqual(intake.isStorefrontReady, false);
    assert.ok(intake.blockingReasons.length >= 2);

    assert.strictEqual(intake.bom.totalRequired, 13);
    assert.strictEqual(intake.bom.presentInCad, 4);
    assert.strictEqual(intake.matrix.totalVariants, 16);
    assert.strictEqual(intake.matrix.blockedCount, 16);
    assert.strictEqual(intake.construction.totalPieces, 4);
  });
});
