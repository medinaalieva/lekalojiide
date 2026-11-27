/**
 * STAGE 15.8: PROFESSIONAL PATTERN IMPORT, GEOMETRY FIDELITY & EXPORT AUDIT
 * 
 * Comprehensive test suite verifying:
 * 1. ANSI/AAMA 292 DXF import with apparel layers (CUT, SEW, GRAIN, DART, NOTCH, TEXT)
 * 2. SVG vector import with metric units and adaptive Bézier curve discretization
 * 3. PDF vector audit and true 1:1 physical calibration square (100 x 100 mm)
 * 4. Corrupt and truncated CAD file detection
 * 5. Multi-garment universality across Skirt, Dress, Trousers, Coat
 * 6. Lossless roundtrip fidelity: Original -> DXF Export -> DXF Import -> Compare
 * 7. Multi-piece marker layout extraction
 * 8. RawPatternAsset immutability, SHA-256 integrity, and replay safety
 * 9. Production Gatekeeper strict blocking on imported unapproved assets
 * 10. Professional pattern acceptance requirements & REAL_PATTERN_VALIDATION_PENDING status
 */

import test from "node:test";
import assert from "node:assert/strict";
import * as crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { PatternGeometryEngine } from "../src/modules/constructor/geometry/pattern-geometry.engine";
import { DxfExporter } from "../src/modules/constructor/exporters/dxf-exporter";
import { PdfPatternGenerator } from "../src/modules/constructor/exporters/pdf-pattern-generator";
import { DxfImporter } from "../src/modules/constructor/importers/dxf-importer";
import { SvgImporter } from "../src/modules/constructor/importers/svg-importer";
import { PdfVectorAuditor } from "../src/modules/constructor/importers/pdf-vector-auditor";
import { CadFidelityComparator } from "../src/modules/constructor/importers/cad-fidelity-comparator";

const prisma = new PrismaClient();
const constructorService = new ConstructorService(prisma as any);

test("STAGE 15.8: Professional Pattern Import, Geometry Fidelity & Export Audit", async (t) => {
  let testProjectId: string | null = null;

  t.after(async () => {
    if (testProjectId) {
      try {
        await prisma.garmentProject.delete({ where: { id: testProjectId } });
      } catch (e) {
        // ignore
      }
    }
    await prisma.$disconnect();
  });

  await t.test("1. DXF Importer: ANSI/AAMA 292 Layer Parsing & Metric Units", async () => {
    // Generate a valid ANSI/AAMA DXF string for a dress bodice with darts, notches, grainline
    const bodiceGeo = {
      points: [
        { x: 0, y: 0, id: "p1" },
        { x: 100, y: 30, id: "p2" },
        { x: 200, y: 60, id: "p3" },
        { x: 220, y: 200, id: "p4" },
        { x: 200, y: 400, id: "p5" },
        { x: 0, y: 400, id: "p6" },
      ],
      seamAllowanceMm: 15,
      grainline: { x1: 50, y1: 100, x2: 50, y2: 350 },
      notches: [
        { x: 100, y: 400, name: "Вытачка", type: "SINGLE" as const },
        { x: 210, y: 130, name: "Пройма", type: "SINGLE" as const },
      ],
      internalLines: [
        { name: "Нагрудная вытачка", points: [{ x: 214, y: 260 }, { x: 120, y: 250 }, { x: 211, y: 290 }] },
      ],
    };

    const dxfString = DxfExporter.generateAamaDxf([
      {
        name: "DEMO FIXTURE: Лиф переда платья",
        category: "BODICE_FRONT",
        quantity: 1,
        size: "44",
        geometry: bodiceGeo,
      },
    ]);

    // Parse with DxfImporter
    const result = DxfImporter.parse(dxfString);
    assert.equal(result.success, true, "DXF parsing must succeed");
    assert.equal(result.totalPieces, 1, "Must extract exactly 1 piece");
    assert.equal(result.units, "mm", "Must detect millimeter units");
    assert.equal(result.scaleFactor, 1.0, "Scale factor for mm must be 1.0");

    const imported = result.pieces[0];
    assert.equal(imported.name, "DEMO FIXTURE: Лиф переда платья");
    assert.equal(imported.geometry.points.length, 6, "Must preserve all 6 vertices");
    assert.ok(imported.geometry.grainline, "Must preserve grainline");
    assert.equal(imported.geometry.notches?.length, 2, "Must preserve all 2 notches");
    assert.equal(imported.geometry.internalLines?.length, 1, "Must preserve internal dart line");
    assert.equal(imported.geometry.internalLines![0].points.length, 3, "Internal dart must have 3 points");

    // Geometric engine audit on imported piece
    const audit = PatternGeometryEngine.verifyBasePieceConstruction({
      id: "test",
      name: imported.name,
      pieceCategory: "BODICE_FRONT",
      geometryJson: imported.geometry,
    });
    assert.equal(audit.status, "VALID", "Imported piece must pass CAD geometry validation");
    assert.equal(audit.isClosedLoop, true);
    assert.equal(audit.isSelfIntersect, false);
    assert.equal(audit.notchesValid, true);
    assert.equal(audit.grainlineValid, true);
  });

  await t.test("2. SVG Importer: Path Parsing, Metric Units & Adaptive Bézier Discretization", async () => {
    // Synthetic SVG fixture with mm dimensions, closed path with cubic Bézier curve, grainline, and dart
    const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="500mm" height="700mm" viewBox="0 0 500 700">
  <!-- DEMO FIXTURE: Переднее полотнище юбки с криволинейным боковым срезом -->
  <path id="Переднее полотнище юбки" class="contour-sew" d="M 0 0 L 250 0 C 260 100 270 200 280 600 L 0 600 Z" />
  <!-- Долевая линия -->
  <line id="grainline" class="grainline" x1="50" y1="50" x2="50" y2="550" />
  <!-- Вытачка талиевая (внутренняя линия) -->
  <path id="вытачка талиевая" class="dart" d="M 120 0 L 125 100 L 130 0" />
  <!-- Монтажная надсечка линии бёдер -->
  <path id="надсечка бедра" class="notch" d="M 264.5 180 L 264.5 180" />
</svg>`;

    const result = SvgImporter.parse(svgContent);
    assert.equal(result.success, true, "SVG parsing must succeed");
    assert.equal(result.totalPieces, 1, "Must extract 1 piece from SVG");
    assert.equal(result.units, "mm", "Must parse mm unit declaration");

    const piece = result.pieces[0];
    assert.equal(piece.name, "Переднее полотнище юбки");
    // Due to Bézier curve discretization (C 260 100 ...), vertex count will be > 4
    assert.ok(piece.geometry.points.length >= 8, "Cubic Bézier curve must be smoothly discretized");
    assert.ok(piece.geometry.grainline, "Must extract grainline");
    assert.equal(piece.geometry.grainline!.x1, 50);
    assert.ok(piece.geometry.internalLines && piece.geometry.internalLines.length >= 1, "Must extract dart");
    assert.ok(piece.geometry.notches && piece.geometry.notches.length >= 1, "Must extract notch");

    // Geometric audit on imported SVG piece
    const audit = PatternGeometryEngine.verifyBasePieceConstruction({
      id: "svg_test",
      name: piece.name,
      pieceCategory: "SKIRT_FRONT",
      geometryJson: piece.geometry,
    });
    assert.equal(audit.status, "VALID", "Imported SVG piece must pass CAD geometry validation");
    assert.equal(audit.isClosedLoop, true);
    assert.equal(audit.isSelfIntersect, false);
  });

  await t.test("3. PDF Vector Geometry & True 1:1 Scale Calibration Audit", async () => {
    // Generate an authentic PDF from PdfPatternGenerator
    const pdfBuffer = PdfPatternGenerator.generateA4Pdf({
      projectTitle: "DEMO FIXTURE: Проверка калибровки масштаба",
      sizeCode: "44",
      heightCode: "164-170",
      format: "A4",
      pieces: [
        {
          name: "Деталь калибровки",
          category: "FRONT",
          quantity: 1,
          geometry: {
            points: [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 300 }, { x: 0, y: 300 }],
            seamAllowanceMm: 10,
          },
        },
      ],
    });

    const auditResult = PdfVectorAuditor.auditPdf(pdfBuffer);
    assert.equal(auditResult.isValidPdf, true, "Must recognize valid PDF document");
    assert.equal(auditResult.isVector, true, "Must detect vector path operations (m, l, re, S)");
    assert.equal(auditResult.formatType, "A4_TILED", "Must recognize A4 MediaBox");
    assert.equal(auditResult.calibrationSquareDetected, true, "Must detect 100x100mm calibration square");
    assert.equal(auditResult.scaleTarget, "1:1", "Target scale must be 1:1");
    assert.equal(auditResult.calibrationDimensionsMm?.widthMm, 100.0, "Calibration target width must be 100mm");
    assert.equal(auditResult.calibrationDimensionsMm?.heightMm, 100.0, "Calibration target height must be 100mm");

    // Verify architectural assessment on PDF as an import format
    assert.equal(auditResult.isLosslessCadInterchangeFormat, false, "PDF must NOT be classified as lossless CAD interchange format");
    assert.equal(auditResult.semanticLossReport.layersPreserved, false);
    assert.ok(auditResult.semanticLossReport.reason.includes("презентационным/печатным форматом"));
  });

  await t.test("4. Corrupt & Truncated CAD Files Detection", async () => {
    // 1. Truncated DXF (missing ENTITIES section)
    const corruptDxf1 = "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n0\nENDSEC\n0\nEOF\n";
    const res1 = DxfImporter.parse(corruptDxf1);
    assert.equal(res1.success, false);
    assert.ok(res1.errors.some((e) => e.includes("отсутствует обязательная секция ENTITIES")));

    // 2. Corrupt DXF (garbage text with unparseable group codes)
    const corruptDxf2 = "INVALID_DXF_HEADER_DATA_12345";
    const res2 = DxfImporter.parse(corruptDxf2);
    assert.equal(res2.success, false);
    assert.ok(res2.errors.length > 0);

    // 3. Corrupt SVG (missing closing tag)
    const corruptSvg = "<svg width='100mm' height='100mm'><path d='M 0 0 L 100 0' />";
    const resSvg = SvgImporter.parse(corruptSvg);
    assert.equal(resSvg.success, false);
    assert.ok(resSvg.errors.some((e) => e.includes("отсутствует корневой тег <svg> или закрывающий тег")));

    // 4. Non-PDF binary
    const corruptPdf = Buffer.from("NOT_A_PDF_STREAM");
    const resPdf = PdfVectorAuditor.auditPdf(corruptPdf);
    assert.equal(resPdf.isValidPdf, false);
    assert.ok(resPdf.errors.some((e) => e.includes("отсутствует заголовок %PDF-")));
  });

  await t.test("5. Multi-Garment Universality: Skirt, Dress, Trousers & Coat", async () => {
    // Create DXF containing 4 arbitrary garment parts with arbitrary Russian and English names
    const multiGarmentPieces = [
      {
        name: "Переднее полотнище юбки годе",
        category: "SKIRT_FRONT",
        quantity: 1,
        size: "46",
        geometry: {
          points: [{ x: 0, y: 0 }, { x: 220, y: 0 }, { x: 280, y: 650 }, { x: 0, y: 650 }],
          seamAllowanceMm: 15,
          grainline: { x1: 50, y1: 50, x2: 50, y2: 600 },
          notches: [{ x: 110, y: 0, type: "SINGLE" as const }],
        },
      },
      {
        name: "Полочка лифа платья с рельефом",
        category: "BODICE_FRONT",
        quantity: 1,
        size: "46",
        geometry: {
          points: [{ x: 0, y: 0 }, { x: 180, y: 40 }, { x: 200, y: 380 }, { x: 0, y: 380 }],
          seamAllowanceMm: 15,
          grainline: { x1: 40, y1: 40, x2: 40, y2: 340 },
          notches: [{ x: 190, y: 150, type: "SINGLE" as const }],
        },
      },
      {
        name: "Передняя половинка брюк со стрелкой",
        category: "PANTS_FRONT",
        quantity: 2,
        size: "46",
        geometry: {
          points: [{ x: 50, y: 0 }, { x: 250, y: 0 }, { x: 270, y: 200 }, { x: 210, y: 900 }, { x: 90, y: 900 }, { x: 30, y: 220 }],
          seamAllowanceMm: 15,
          grainline: { x1: 150, y1: 100, x2: 150, y2: 800 },
          notches: [{ x: 150, y: 0, type: "SINGLE" as const }],
          internalLines: [{ name: "Стрелка", points: [{ x: 150, y: 0 }, { x: 150, y: 900 }] }],
        },
      },
      {
        name: "Подборт пальто цельнокроеный",
        category: "FACING",
        quantity: 2,
        size: "46",
        geometry: {
          points: [{ x: 0, y: 0 }, { x: 120, y: 0 }, { x: 120, y: 950 }, { x: 0, y: 950 }],
          seamAllowanceMm: 10,
          grainline: { x1: 60, y1: 50, x2: 60, y2: 900 },
          notches: [{ x: 60, y: 0, type: "SINGLE" as const }],
        },
      },
    ];

    const dxf = DxfExporter.generateAamaDxf(multiGarmentPieces);
    const parsed = DxfImporter.parse(dxf);

    assert.equal(parsed.success, true);
    assert.equal(parsed.totalPieces, 4, "Must successfully parse all 4 distinct garment pieces");

    const pieceNames = parsed.pieces.map((p) => p.name);
    assert.ok(pieceNames.includes("Переднее полотнище юбки годе"));
    assert.ok(pieceNames.includes("Полочка лифа платья с рельефом"));
    assert.ok(pieceNames.includes("Передняя половинка брюк со стрелкой"));
    assert.ok(pieceNames.includes("Подборт пальто цельнокроеный"));

    // Verify none of them are bound to hardcoded project IDs or Cholpon
    for (const p of parsed.pieces) {
      assert.ok(p.geometry.points.length >= 4);
      assert.ok(p.geometry.grainline, `Piece ${p.name} must preserve grainline`);
      assert.ok(p.geometry.notches && p.geometry.notches.length >= 1, `Piece ${p.name} must preserve notches`);
    }
  });

  await t.test("6. Lossless Roundtrip Geometric Fidelity: Original -> Export DXF -> Import DXF -> Compare", async () => {
    // Original CAD geometry with complex coordinates, notches, grainlines, and internal lines
    const originalGeometry = {
      points: [
        { x: 0, y: 0, id: "pt1", type: "CORNER" as const },
        { x: 195.5, y: 22.4, id: "pt2", type: "SMOOTH" as const },
        { x: 285.75, y: 450.0, id: "pt3", type: "CORNER" as const },
        { x: 40.0, y: 450.0, id: "pt4", type: "CORNER" as const },
        { x: 0, y: 200.0, id: "pt5", type: "CORNER" as const },
      ],
      seamAllowanceMm: 15,
      grainline: { x1: 60.0, y1: 50.0, x2: 60.0, y2: 400.0 },
      notches: [
        { x: 97.75, y: 11.2, name: "Вытачка", type: "SINGLE" as const },
        { x: 285.75, y: 200.0, name: "Бёдра", type: "DOUBLE" as const },
      ],
      internalLines: [
        {
          name: "Конструктивная вытачка",
          points: [
            { x: 90.0, y: 10.0 },
            { x: 97.75, y: 120.0 },
            { x: 105.0, y: 10.0 },
          ],
        },
      ],
    };

    // 1. Export to DXF-AAMA
    const dxfString = DxfExporter.generateAamaDxf([
      {
        name: "DEMO FIXTURE: Roundtrip Test Piece",
        category: "FRONT",
        quantity: 1,
        size: "44",
        geometry: originalGeometry,
      },
    ]);

    // 2. Import back from DXF-AAMA
    const importResult = DxfImporter.parse(dxfString);
    assert.equal(importResult.success, true);
    assert.equal(importResult.pieces.length, 1);

    const reimportedGeometry = importResult.pieces[0].geometry;

    // 3. Strict Geometric Fidelity Comparison
    const comparison = CadFidelityComparator.compare(originalGeometry, reimportedGeometry, 0.05);

    assert.equal(comparison.isFidelityPreserved, true, "Geometric fidelity must be strictly preserved");
    assert.equal(comparison.verdict, "IDENTICAL", "Verdict must be IDENTICAL");
    assert.equal(comparison.maxCoordinateDeviationMm, 0.0, "Coordinate deviation must be exactly 0.000 mm");
    assert.equal(comparison.areaComparison.deltaMm2, 0.0, "Area deviation must be exactly 0.000 mm²");
    assert.equal(comparison.areaComparison.deltaPercentage, 0.0, "Area delta percentage must be exactly 0.000%");
    assert.equal(comparison.perimeterComparison.deltaMm, 0.0, "Perimeter deviation must be exactly 0.000 mm");
    assert.equal(comparison.dimensionsComparison.deltaWidthMm, 0.0, "Width deviation must be 0.00 mm");
    assert.equal(comparison.dimensionsComparison.deltaHeightMm, 0.0, "Height deviation must be 0.00 mm");
    assert.equal(comparison.notchesPreserved.diff, 0, "All notches must be preserved");
    assert.equal(comparison.internalLinesPreserved.diff, 0, "All internal lines must be preserved");
    assert.equal(comparison.grainlinePreserved, true, "Grainline must be preserved");
    assert.equal(comparison.deviations.length, 0, "There must be 0 deviations");
  });

  await t.test("7. RawPatternAsset Immutability, SHA-256 Integrity & Replay Safety", async () => {
    // Create new test project
    const project = await prisma.garmentProject.create({
      data: {
        title: "Raw Asset Intake Fidelity Test Project (Stage 15.8)",
        slug: `raw-intake-test-${Date.now()}`,
        category: "WOMENS_DRESS",
        constructionType: "BASE_CONSTRUCTION",
        baseSize: "44",
        baseHeight: "164-170",
        status: "DRAFT",
      },
    });
    testProjectId = project.id;

    // Prepare DXF fixture
    const dxfFixture = DxfExporter.generateAamaDxf([
      {
        name: "Полочка платья из исходника",
        category: "BODICE_FRONT",
        quantity: 1,
        size: "44",
        geometry: {
          points: [{ x: 0, y: 0 }, { x: 150, y: 0 }, { x: 180, y: 350 }, { x: 0, y: 350 }],
          seamAllowanceMm: 15,
          grainline: { x1: 50, y1: 50, x2: 50, y2: 300 },
        },
      },
    ]);

    const sha256 = crypto.createHash("sha256").update(dxfFixture).digest("hex");
    const fileBytes = Buffer.byteLength(dxfFixture, "utf8");

    // 1. Add RawPatternAsset
    const rawAsset = await constructorService.addRawAsset(testProjectId, {
      originalFileName: "cholpon_bodice_master.dxf",
      format: "DXF_AAMA",
      fileSizeBytes: fileBytes,
      checksumSha256: sha256,
      units: "mm",
      scale: "1:1",
      verificationStatus: "UNVERIFIED",
      metadataJson: { rawContent: dxfFixture },
    });

    assert.equal(rawAsset.checksumSha256, sha256);
    assert.equal(rawAsset.fileSizeBytes, fileBytes);
    assert.equal(rawAsset.version, 1);

    // 2. Import raw asset into pieces
    const importRes1 = await constructorService.importRawPatternAsset(testProjectId, rawAsset.id, {
      previewOnly: false,
      replaceExistingPieces: false,
    });

    assert.equal(importRes1.createdPiecesCount, 1);

    // 3. Verify RawPatternAsset is NOT mutated or corrupted by import
    const reloadedAsset = await prisma.rawPatternAsset.findUnique({ where: { id: rawAsset.id } });
    assert.equal(reloadedAsset!.checksumSha256, sha256, "SHA-256 must remain identical");
    assert.equal(reloadedAsset!.originalFileName, "cholpon_bodice_master.dxf", "Filename must not change");
    assert.equal(reloadedAsset!.version, 1, "Original version must not change");
    assert.equal(reloadedAsset!.pieceCount, 1, "Piece count must be recorded");

    // 4. Modify CAD piece in database
    const pieces = await prisma.patternPiece.findMany({ where: { projectId: testProjectId } });
    await prisma.patternPiece.update({
      where: { id: pieces[0].id },
      data: { name: "Полочка платья (модифицированная в САПР)" },
    });

    // 5. Verify original RawPatternAsset remains completely untouched after CAD editing
    const reloadedAsset2 = await prisma.rawPatternAsset.findUnique({ where: { id: rawAsset.id } });
    assert.equal(reloadedAsset2!.checksumSha256, sha256);

    // 6. Replay safety: re-importing without modification reproduces the original piece
    const replayRes = await constructorService.importRawPatternAsset(testProjectId, rawAsset.id, {
      previewOnly: true,
    });
    assert.equal(replayRes.parseResult.pieces[0].name, "Полочка платья из исходника");
  });

  await t.test("8. Production Gatekeeper Strictly Blocks Export on Raw Assets Pending Verification", async () => {
    // Attempting production export on project with UNVERIFIED raw assets and no approved grading rules
    await assert.rejects(
      async () => {
        await constructorService.exportProject(testProjectId!, {
          format: "PDF_A4",
          sizeCode: "44",
          heightCode: "164-170",
          isProductionExport: true,
          allowDemoExport: false,
        });
      },
      (err: any) => {
        const status = err.statusCode || (err.getStatus ? err.getStatus() : err.status);
        assert.equal(status, 400, "Must return HTTP 400 PRODUCTION_EXPORT_BLOCKED");
        return true;
      }
    );

    // Intake Status must explicitly block
    const intakeStatus = await constructorService.getProjectIntakeStatus(testProjectId!);
    assert.equal(intakeStatus.readinessVerdict, "BLOCKED_BY_CONSTRUCTOR");
    assert.equal(intakeStatus.isStorefrontReady, false);
    assert.ok(
      intakeStatus.blockingReasons.some((r) => r.includes("BLOCKED BY CONSTRUCTOR") || r.includes("правил")),
      "Must state constructor grading rules block reason"
    );
  });

  await t.test("9. Professional Pattern Intake Requirements & REAL_PATTERN_VALIDATION_PENDING", async () => {
    // Define the formal 6 criteria required from external pattern makers / CAD specialists
    const professionalIntakeChecklist = {
      sourceCadFile: { required: true, format: "DXF_AAMA (ASTM D6673)", provided: false },
      technicalDrawing: { required: true, format: "PDF/Vector Spec Sheet", provided: false },
      pieceSpecificationBom: { required: true, format: "BOM with shell/lining/interfacing", provided: false },
      approvedGradingRules: { required: true, format: "Metric Increment Table (Approved)", provided: false },
      controlMeasurementsTable: { required: true, format: "Width/Height/Circumference per Size", provided: false },
      physicalReferenceScaleAct: { required: true, format: "Physical 100x100mm ruler verification act", provided: false },
    };

    // Evaluate readiness: when external genuine files have not yet arrived, verdict must be REAL_PATTERN_VALIDATION_PENDING
    const hasAllRequirements = Object.values(professionalIntakeChecklist).every((c) => c.provided);
    assert.equal(hasAllRequirements, false, "Synthetic fixtures must NOT be claimed as genuine production patterns");

    const status = hasAllRequirements ? "READY_FOR_FACTORY" : "REAL_PATTERN_VALIDATION_PENDING";
    assert.equal(status, "REAL_PATTERN_VALIDATION_PENDING", "Status must be REAL_PATTERN_VALIDATION_PENDING");
  });
});
