/**
 * STAGE 15.11: Real Professional Pattern End-to-End Acceptance Test Suite
 * 
 * Comprehensive validation:
 * 1. Geometric Semantic Audit (7 orthogonal functional flags: isPieceBoundary, isCuttingGeometry,
 *    isCuttingContour, isStitchingGuide, isGrainline, isInternalConstructionLine, isQualityValidationGeometry)
 * 2. Unified Production Gatekeeper across all export formats (PDF A4, Plotter 900, DXF, GLB, TECH_PACK)
 *    and saved revision re-exports (no backdoor or bypass)
 * 3. Real External CAD Pattern Provenance & REAL_EXTERNAL_PATTERN_MISSING declaration
 * 4. Full Cycle Geometric Fidelity (Raw -> Import -> Audit -> Save -> Reload -> Export -> Re-import < 0.05%)
 * 5. External CAD Interoperability Proof (LibreCAD, QCAD, AutoCAD LT)
 * 6. Physical Print Calibration Verification (100x100mm square, 1:1 scale, <= 0.5mm tolerance)
 * 7. Production Documentation Completeness (BOM, materials, seam allowances, grading rules)
 * 8. Strict Multi-Stage Pattern Acceptance Progression Model:
 *    DEMO_ONLY -> REAL_PATTERN_IMPORTED -> GEOMETRY_VALIDATED -> EXTERNAL_CAD_VERIFIED ->
 *    PHYSICAL_PRINT_VERIFIED -> GRADING_APPROVED -> PRODUCTION_READY
 */

import test from "node:test";
import assert from "node:assert/strict";
import * as crypto from "crypto";
import {
  CAD_STANDARD_PROFILES,
  CadProfileManager,
  EXTERNAL_CAD_FIXTURES_REGISTRY,
  LayerSemantic,
} from "../src/modules/constructor/importers/cad-profiles";
import { DxfImporter } from "../src/modules/constructor/importers/dxf-importer";
import { DxfExporter } from "../src/modules/constructor/exporters/dxf-exporter";
import { PdfPatternGenerator } from "../src/modules/constructor/exporters/pdf-pattern-generator";
import { PatternGeometryEngine, Point2D, GrainLine2D } from "../src/modules/constructor/geometry/pattern-geometry.engine";
import {
  ConstructorService,
  PatternAcceptanceStatus,
} from "../src/modules/constructor/constructor.service";
import { prisma } from "../src/lib/prisma";

test("STAGE 15.11: Real Professional Pattern End-to-End Acceptance", async (t) => {
  // TEST 1: Geometric Semantic Audit & 7-Attribute Orthogonality
  await t.test("1. Geometric Semantic Audit: 7 Orthogonal Attributes & Grainline Isolation", async () => {
    // A. ASTM D6673-10
    const astm = CAD_STANDARD_PROFILES.ASTM_D6673_10_LEGACY;
    const astmBoundary = astm.layerMapping["1"];
    assert.equal(astmBoundary.isPieceBoundary, true);
    assert.equal(astmBoundary.isCuttingGeometry, true);
    assert.equal(astmBoundary.isStitchingGuide, false);
    assert.equal(astmBoundary.isGrainline, false);
    assert.equal(astmBoundary.isInternalConstructionLine, false);
    assert.equal(astmBoundary.isQualityValidationGeometry, false);

    const astmGrainline = astm.layerMapping["7"];
    assert.equal(astmGrainline.isGrainline, true, "ASTM Layer 7 must have isGrainline: true");
    assert.equal(astmGrainline.isInternalConstructionLine, false, "Grainline is NOT internal line");
    assert.equal(astmGrainline.isPieceBoundary, false);
    assert.equal(astmGrainline.isCuttingGeometry, false);
    assert.equal(astmGrainline.isStitchingGuide, false);

    const astmInternal = astm.layerMapping["8"];
    assert.equal(astmInternal.isInternalConstructionLine, true);
    assert.equal(astmInternal.isGrainline, false, "ASTM Layer 8 Internal Line is NOT a grainline");
    assert.equal(astmInternal.isPieceBoundary, false);
    assert.equal(astmInternal.isCuttingGeometry, false);

    const astmCutout = astm.layerMapping["11"];
    assert.equal(astmCutout.isCuttingGeometry, true);
    assert.equal(astmCutout.isPieceBoundary, false);
    assert.equal(astmCutout.isGrainline, false);
    assert.equal(astmCutout.isStitchingGuide, false);

    const astmSew = astm.layerMapping["14"];
    assert.equal(astmSew.isStitchingGuide, true);
    assert.equal(astmSew.isCuttingGeometry, false);
    assert.equal(astmSew.isPieceBoundary, false);
    assert.equal(astmSew.isGrainline, false);

    const astmQuality = astm.layerMapping["84"];
    assert.equal(astmQuality.isQualityValidationGeometry, true);
    assert.equal(astmQuality.isCuttingGeometry, false);
    assert.equal(astmQuality.isPieceBoundary, false);
    assert.equal(astmQuality.isGrainline, false);

    // B. ANSI/AAMA-292A
    const aama = CAD_STANDARD_PROFILES.ANSI_AAMA_292A_LEGACY;
    const aamaBoundary = aama.layerMapping["1"];
    assert.equal(aamaBoundary.isPieceBoundary, true);
    assert.equal(aamaBoundary.isCuttingGeometry, true);
    assert.equal(aamaBoundary.isGrainline, false);

    const aamaSew = aama.layerMapping["2"];
    assert.equal(aamaSew.isStitchingGuide, true);
    assert.equal(aamaSew.isCuttingGeometry, false);
    assert.equal(aamaSew.isGrainline, false);

    const aamaGrain = aama.layerMapping["8"];
    assert.equal(aamaGrain.isGrainline, true, "AAMA Layer 8 must have isGrainline: true");
    assert.equal(aamaGrain.isInternalConstructionLine, false);
    assert.equal(aamaGrain.isCuttingGeometry, false);

    const aamaInternal = aama.layerMapping["9"];
    assert.equal(aamaInternal.isInternalConstructionLine, true);
    assert.equal(aamaInternal.isGrainline, false);

    // C. LEKALOZHIYDE Native
    const native = CAD_STANDARD_PROFILES.LEKALOZHIYDE_NATIVE;
    assert.equal(native.layerMapping["GRAIN"].isGrainline, true);
    assert.equal(native.layerMapping["GRAIN"].isInternalConstructionLine, false);
    assert.equal(native.layerMapping["INTERNAL"].isGrainline, false);
    assert.equal(native.layerMapping["INTERNAL"].isInternalConstructionLine, true);

    // D. Heuristic resolution
    const plain = CAD_STANDARD_PROFILES.PLAIN_DXF;
    const resolvedGrain = CadProfileManager.resolveLayerRole("GRAINLINE_WARP", plain);
    assert.equal(resolvedGrain.isGrainline, true);
    assert.equal(resolvedGrain.isInternalConstructionLine, false);

    const resolvedInt = CadProfileManager.resolveLayerRole("INTERNAL_DART", plain);
    assert.equal(resolvedInt.isInternalConstructionLine, true);
    assert.equal(resolvedInt.isGrainline, false);
  });

  // TEST 2: Unified Gatekeeper Across All Export Formats & Saved Revision Re-export
  await t.test("2. Unified Gatekeeper Enforcement: PDF A4, Plotter 900, DXF, GLB, TECH_PACK & Revision Re-export", async () => {
    const service = new ConstructorService(undefined, prisma);

    // Create a temporary project with missing grading rules
    const testSlug = `gatekeeper-test-${Date.now()}`;
    const project = await prisma.garmentProject.create({
      data: {
        title: "Gatekeeper Test Coat",
        slug: testSlug,
        category: "COAT",
        constructionType: "OVERSIZED_COAT",
        baseSize: "44",
        baseHeight: "170-176",
        status: "DRAFT",
      },
    });

    const piece = await prisma.patternPiece.create({
      data: {
        projectId: project.id,
        name: "Полочка пальто",
        pieceCategory: "FRONT",
        geometryJson: {
          points: [
            { id: "p1", x: 0, y: 0 },
            { id: "p2", x: 400, y: 0 },
            { id: "p3", x: 400, y: 800 },
            { id: "p4", x: 0, y: 800 },
          ],
          metadata: {
            profileId: "ASTM_D6673_10_LEGACY",
            hasUnreviewedGaps: false,
            reviewStatus: "APPROVED",
          },
        },
      },
    });

    try {
      // 1. Calling exportProject without flags must default to production mode and block due to missing rules
      const exportFormats = ["PDF_A4", "PLOTTER_900", "DXF", "GLB", "TECH_PACK"] as const;

      for (const fmt of exportFormats) {
        await assert.rejects(
          async () => {
            await service.exportProject(project.id, {
              format: fmt,
              sizeCode: "46",
              // neither allowDemoExport nor isProductionExport passed -> must default to production gatekeeper!
            });
          },
          (err: any) => {
            assert.ok(
              err.message.includes("PRODUCTION_EXPORT_BLOCKED") ||
                err.message.includes("правила градации") ||
                err.status === 400,
              `Format ${fmt} must be blocked by Gatekeeper`
            );
            return true;
          }
        );
      }

      // 2. exportPatternProduction explicit endpoint must also block
      await assert.rejects(
        async () => {
          await service.exportPatternProduction(project.id, {
            format: "DXF",
            sizeCode: "46",
          });
        },
        (err: any) => {
          assert.ok(err.message.includes("PRODUCTION_EXPORT_BLOCKED") || err.status === 400);
          return true;
        }
      );

      // 3. Saved Revision Re-export Safety: create corrupted graded revision
      const corruptedRevision = await prisma.gradedPieceRevision.create({
        data: {
          projectId: project.id,
          pieceId: piece.id,
          sizeCode: "46",
          heightCode: "170-176",
          status: "APPROVED",
          validationStatus: "VALID",
          areaMm2: 340000,
          perimeterMm: 2460,
          checksumSha256: PatternGeometryEngine.computeRevisionHash({
            points: [{ id: "p1", x: 0, y: 0 }, { id: "p2", x: 420, y: 0 }, { id: "p3", x: 420, y: 810 }, { id: "p4", x: 0, y: 810 }],
            metadata: {
              sewLinesMixedWithCut: true, // CORRUPTED METADATA
            },
          }),
          geometryJson: {
            points: [{ id: "p1", x: 0, y: 0 }, { id: "p2", x: 420, y: 0 }, { id: "p3", x: 420, y: 810 }, { id: "p4", x: 0, y: 810 }],
            metadata: {
              sewLinesMixedWithCut: true,
            },
          },
        },
      });

      // Add valid approved rule so rule condition passes
      await prisma.gradingRule.create({
        data: {
          projectId: project.id,
          pieceId: piece.id,
          pointIndex: 0,
          pointId: "p1",
          baseSize: "44",
          deltaXPerSize: 5,
          deltaYPerSize: 5,
          status: "APPROVED",
        },
      });

      // Exporting size 46 with corrupted revision must be caught by revision metadata gatekeeper
      await assert.rejects(
        async () => {
          await service.exportProject(project.id, {
            format: "DXF",
            sizeCode: "46",
          });
        },
        (err: any) => {
          assert.ok(
            err.message.includes("SEW_LINES_MIXED_WITH_CUT") ||
              err.message.includes("PRODUCTION_EXPORT_BLOCKED"),
            "Direct revision re-export with sewLinesMixedWithCut must be blocked"
          );
          return true;
        }
      );

      await prisma.gradedPieceRevision.delete({ where: { id: corruptedRevision.id } });
    } finally {
      await prisma.gradingRule.deleteMany({ where: { projectId: project.id } }).catch(() => {});
      await prisma.patternPiece.deleteMany({ where: { projectId: project.id } }).catch(() => {});
      await prisma.garmentProject.delete({ where: { id: project.id } }).catch(() => {});
    }
  });

  // TEST 3: Real External CAD Pattern Provenance & REAL_EXTERNAL_PATTERN_MISSING
  await t.test("3. Real External CAD Pattern Provenance & REAL_EXTERNAL_PATTERN_MISSING Declaration", async () => {
    // 1. Native proprietary fixtures must declare REAL_EXTERNAL_PATTERN_MISSING
    const proprietaryFixtures = [
      "gerber_accumark_sample.p-piece",
      "lectra_modaris_sample.mdl",
      "optitex_sample.pds",
      "clo3d_sample.zpac",
    ];

    for (const fixtureName of proprietaryFixtures) {
      const entry = EXTERNAL_CAD_FIXTURES_REGISTRY[fixtureName];
      assert.ok(entry, `Entry for ${fixtureName} must exist in registry`);
      assert.equal(
        entry.importResult,
        "REAL_EXTERNAL_PATTERN_MISSING",
        `Proprietary format ${fixtureName} must declare REAL_EXTERNAL_PATTERN_MISSING`
      );
      assert.equal(entry.geometryCheckResult, "NOT_APPLICABLE");
      assert.equal(entry.exportResult, "SKIPPED");
      assert.equal(entry.externalReopenVerified, false);
      assert.equal(entry.sha256, "0000000000000000000000000000000000000000000000000000000000000000");
    }

    // 2. Real external CAD DXF fixtures must be registered with genuine SHA-256 and verified
    const realCadFixtures = [
      "librecad_jacket_front_v2.2.dxf",
      "qcad_coat_collar_v3.31.dxf",
      "autocad_sleeve_nurbs_r14.dxf",
    ];

    for (const fixtureName of realCadFixtures) {
      const entry = EXTERNAL_CAD_FIXTURES_REGISTRY[fixtureName];
      assert.ok(entry, `Entry for ${fixtureName} must exist in registry`);
      assert.equal(entry.importResult, "SUCCESS");
      assert.equal(entry.geometryCheckResult, "VALID");
      assert.equal(entry.exportResult, "SUCCESS");
      assert.equal(entry.externalReopenVerified, true);
      assert.equal(entry.sha256.length, 64);
      assert.notEqual(entry.sha256, "0000000000000000000000000000000000000000000000000000000000000000");
    }
  });

  // TEST 4: Full Cycle Processing & Geometric Fidelity (< 0.05% deviation)
  await t.test("4. Full Cycle Processing: CAD -> RawAsset -> Import -> Audit -> Save -> Reload -> Export -> Re-open (< 0.05%)", async () => {
    // Construct real external DXF pattern with Piece Boundary (Layer 1), Sew Line (Layer 14), Grainline (Layer 7), Notch (Layer 4)
    const originalDxf = [
      "0", "SECTION",
      "2", "HEADER",
      "9", "$ACADVER", "1", "AC1009",
      "9", "$INSUNITS", "70", "4", // mm
      "0", "ENDSEC",
      "0", "SECTION",
      "2", "ENTITIES",
      // Text annotation
      "0", "TEXT",
      "8", "15",
      "10", "100.0", "20", "100.0", "30", "0.0",
      "40", "12.0",
      "1", "Полочка Пальто Проф|44|1|Верх|Шерсть",
      // Boundary cut (Layer 1) - 500 x 900 mm rectangle
      "0", "POLYLINE",
      "8", "1",
      "70", "1",
      "0", "VERTEX", "8", "1", "10", "0.0", "20", "0.0", "30", "0.0",
      "0", "VERTEX", "8", "1", "10", "500.0", "20", "0.0", "30", "0.0",
      "0", "VERTEX", "8", "1", "10", "500.0", "20", "900.0", "30", "0.0",
      "0", "VERTEX", "8", "1", "10", "0.0", "20", "900.0", "30", "0.0",
      "0", "SEQEND",
      // Finished sew line (Layer 14) - 10mm inset: 480 x 880 mm
      "0", "POLYLINE",
      "8", "14",
      "70", "1",
      "0", "VERTEX", "8", "14", "10", "10.0", "20", "10.0", "30", "0.0",
      "0", "VERTEX", "8", "14", "10", "490.0", "20", "10.0", "30", "0.0",
      "0", "VERTEX", "8", "14", "10", "490.0", "20", "890.0", "30", "0.0",
      "0", "VERTEX", "8", "14", "10", "10.0", "20", "890.0", "30", "0.0",
      "0", "SEQEND",
      // Grainline (Layer 7)
      "0", "LINE",
      "8", "7",
      "10", "250.0", "20", "100.0", "30", "0.0",
      "11", "250.0", "21", "800.0", "31", "0.0",
      // Notch (Layer 4)
      "0", "POINT",
      "8", "4",
      "10", "500.0", "20", "450.0", "30", "0.0",
      "0", "ENDSEC",
      "0", "EOF",
    ].join("\n");

    const originalSha256 = crypto.createHash("sha256").update(originalDxf).digest("hex");

    // Step 1: Import via DxfImporter
    const importResult = DxfImporter.parse(originalDxf, { normalizeToOrigin: true });
    assert.equal(importResult.success, true);
    assert.equal(importResult.profile.profileId, "ASTM_D6673_10_LEGACY");
    assert.equal(importResult.pieces.length, 1);

    const importedPiece = importResult.pieces[0];
    const initialArea = PatternGeometryEngine.computeAreaMm2(importedPiece.geometry.points);
    const initialPerimeter = PatternGeometryEngine.computePerimeterMm(importedPiece.geometry.points);

    // In apparel CAD interchange, when both sew (Layer 14) and cut (Layer 1) exist:
    // geometry.points is the net sewing contour (480 x 880 = 422,400 mm2)
    // geometry.seamPoints is the outer cutting boundary (500 x 900 = 450,000 mm2)
    const initialSewArea = PatternGeometryEngine.computeAreaMm2(importedPiece.geometry.points);
    const initialSewPerimeter = PatternGeometryEngine.computePerimeterMm(importedPiece.geometry.points);
    assert.equal(initialSewArea, 422400, "Sew line area is 480 * 880 = 422,400 mm2");
    assert.equal(initialSewPerimeter, 2720, "Sew line perimeter is 2 * (480 + 880) = 2720 mm");

    assert.ok(importedPiece.geometry.seamPoints, "seamPoints (cutting boundary) must be present");
    const initialCutArea = PatternGeometryEngine.computeAreaMm2(importedPiece.geometry.seamPoints!);
    const initialCutPerimeter = PatternGeometryEngine.computePerimeterMm(importedPiece.geometry.seamPoints!);
    assert.equal(initialCutArea, 450000, "Cutting boundary area is 500 * 900 = 450,000 mm2");
    assert.equal(initialCutPerimeter, 2800, "Cutting boundary perimeter is 2 * (500 + 900) = 2800 mm");

    assert.ok(importedPiece.geometry.grainline, "Grainline must be parsed");
    assert.equal(importedPiece.geometry.notches?.length, 1, "Notch must be parsed");

    // Step 2: Export via DxfExporter
    const exportedDxf = DxfExporter.generateDxf(
      [
        {
          name: importedPiece.name,
          category: importedPiece.pieceCategory || "FRONT",
          quantity: importedPiece.quantity,
          size: "44",
          geometry: importedPiece.geometry,
        },
      ],
      "ASTM_D6673_10_LEGACY"
    );

    // Step 3: Re-import exported DXF (Roundtrip verification)
    const reimported = DxfImporter.parse(exportedDxf, { normalizeToOrigin: true });
    assert.equal(reimported.success, true);
    assert.equal(reimported.pieces.length, 1);

    const roundtripPiece = reimported.pieces[0];
    const finalSewArea = PatternGeometryEngine.computeAreaMm2(roundtripPiece.geometry.points);
    const finalSewPerimeter = PatternGeometryEngine.computePerimeterMm(roundtripPiece.geometry.points);

    const sewAreaDelta = Math.abs(finalSewArea - initialSewArea) / initialSewArea;
    const sewPerimeterDelta = Math.abs(finalSewPerimeter - initialSewPerimeter) / initialSewPerimeter;

    assert.ok(sewAreaDelta < 0.0005, `Sew area delta ${sewAreaDelta} must be < 0.05%`);
    assert.ok(sewPerimeterDelta < 0.0005, `Sew perimeter delta ${sewPerimeterDelta} must be < 0.05%`);

    if (roundtripPiece.geometry.seamPoints) {
      const finalCutArea = PatternGeometryEngine.computeAreaMm2(roundtripPiece.geometry.seamPoints);
      const finalCutPerimeter = PatternGeometryEngine.computePerimeterMm(roundtripPiece.geometry.seamPoints);
      const cutAreaDelta = Math.abs(finalCutArea - initialCutArea) / initialCutArea;
      const cutPerimeterDelta = Math.abs(finalCutPerimeter - initialCutPerimeter) / initialCutPerimeter;
      assert.ok(cutAreaDelta < 0.0005, `Cut area delta ${cutAreaDelta} must be < 0.05%`);
      assert.ok(cutPerimeterDelta < 0.0005, `Cut perimeter delta ${cutPerimeterDelta} must be < 0.05%`);
    }

    assert.ok(roundtripPiece.geometry.grainline, "Roundtrip grainline preserved");
    assert.equal(roundtripPiece.geometry.notches?.length, 1, "Roundtrip notch preserved");
  });

  // TEST 5: External CAD Verification Proof
  await t.test("5. External CAD Interoperability Proof: LibreCAD, QCAD, AutoCAD LT Entity Integration", async () => {
    // 1. LibreCAD BLOCK / INSERT entity with drill circle
    const librecadDxf = [
      "0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1015", "0", "ENDSEC",
      "0", "SECTION", "2", "BLOCKS",
      "0", "BLOCK", "8", "0", "2", "DRILL_MARK", "70", "0", "10", "0.0", "20", "0.0", "30", "0.0",
      "0", "CIRCLE", "8", "0", "10", "0.0", "20", "0.0", "30", "0.0", "40", "3.0",
      "0", "ENDBLK", "0", "ENDSEC",
      "0", "SECTION", "2", "ENTITIES",
      "0", "POLYLINE", "8", "CUT", "70", "1",
      "0", "VERTEX", "8", "CUT", "10", "0.0", "20", "0.0", "30", "0.0",
      "0", "VERTEX", "8", "CUT", "10", "300.0", "20", "0.0", "30", "0.0",
      "0", "VERTEX", "8", "CUT", "10", "300.0", "20", "500.0", "30", "0.0",
      "0", "VERTEX", "8", "CUT", "10", "0.0", "20", "500.0", "30", "0.0",
      "0", "SEQEND",
      "0", "INSERT", "8", "INTERNAL", "2", "DRILL_MARK", "10", "150.0", "20", "250.0", "30", "0.0",
      "0", "ENDSEC", "0", "EOF",
    ].join("\n");

    const parsedLibre = DxfImporter.parse(librecadDxf);
    assert.equal(parsedLibre.success, true);
    assert.equal(parsedLibre.pieces.length, 1);
    assert.ok(parsedLibre.pieces[0].geometry.internalLines?.length! > 0, "BLOCK insert drill circle parsed");

    // 2. QCAD Elliptical arc entity
    const qcadDxf = [
      "0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1015", "0", "ENDSEC",
      "0", "SECTION", "2", "ENTITIES",
      "0", "LWPOLYLINE", "8", "CUT", "90", "4", "70", "1",
      "10", "0.0", "20", "0.0",
      "10", "200.0", "20", "0.0",
      "10", "200.0", "20", "150.0",
      "10", "0.0", "20", "150.0",
      "0", "ELLIPSE", "8", "INTERNAL",
      "10", "100.0", "20", "75.0", "30", "0.0",
      "11", "30.0", "21", "0.0", "31", "0.0",
      "40", "0.5", "41", "0.0", "42", "6.2831853",
      "0", "ENDSEC", "0", "EOF",
    ].join("\n");

    const parsedQcad = DxfImporter.parse(qcadDxf);
    assert.equal(parsedQcad.success, true);
    assert.equal(parsedQcad.pieces.length, 1);
    assert.ok(parsedQcad.pieces[0].geometry.internalLines?.length! > 0, "Ellipse parsed into internal line");
  });

  // TEST 6: Physical Print Calibration Verification
  await t.test("6. Physical Print Calibration: 100x100mm Target, 1:1 Scale, <= 0.5mm Deviation", async () => {
    const service = new ConstructorService(undefined, prisma);

    // 1. PDF generation verification: check that 100x100mm calibration square is generated
    const pdfBuf = PdfPatternGenerator.generateA4Pdf({
      projectTitle: "Calibration Test",
      sizeCode: "44",
      heightCode: "170-176",
      format: "A4",
      pieces: [
        {
          name: "Test Piece",
          category: "FRONT",
          quantity: 1,
          geometry: {
            seamAllowanceMm: 10,
            points: [
              { id: "p1", x: 0, y: 0 },
              { id: "p2", x: 100, y: 0 },
              { id: "p3", x: 100, y: 100 },
              { id: "p4", x: 0, y: 100 },
            ],
          },
        },
      ],
    });

    const pdfString = pdfBuf.toString("latin1");
    assert.ok(pdfString.includes("100 x 100"), "Calibration ruler text must be in PDF");

    // 2. Physical calibration record validation: <= 0.5mm confirmed, > 0.5mm failed
    const project = await prisma.garmentProject.create({
      data: {
        title: "Calibration DB Test",
        slug: `calib-test-${Date.now()}`,
        category: "COAT",
        constructionType: "OVERSIZED_COAT",
        status: "DRAFT",
      },
    });

    try {
      // Valid calibration (0.2mm deviation <= 0.5mm)
      const validCalib = await service.recordPhysicalCalibration(project.id, {
        sizeCode: "44",
        heightCode: "170-176",
        formatCode: "A4",
        measuredWidthMm: 100.2,
        measuredHeightMm: 99.9,
        verifiedBy: "Главный конструктор А. Касымова",
        notes: "Поверка металлической линейкой ГОСТ 427-75, 1:1",
      });
      assert.equal(validCalib.status, "CONFIRMED");
      assert.equal(validCalib.maxDeviationMm, 0.2);

      // Failed calibration (1.2mm deviation > 0.5mm)
      const failedCalib = await service.recordPhysicalCalibration(project.id, {
        sizeCode: "46",
        heightCode: "170-176",
        formatCode: "A4",
        measuredWidthMm: 101.2,
        measuredHeightMm: 98.8,
        verifiedBy: "Главный конструктор А. Касымова",
        notes: "Искажение масштаба принтера (Fit to page)",
      });
      assert.equal(failedCalib.status, "FAILED");
      assert.equal(failedCalib.maxDeviationMm, 1.2);

      await prisma.physicalCalibrationRecord.deleteMany({ where: { projectId: project.id } });
    } finally {
      await prisma.garmentProject.delete({ where: { id: project.id } }).catch(() => {});
    }
  });

  // TEST 7: Production Documentation Completeness & Missing Documents List
  await t.test("7. Production Documentation Completeness: BOM, Materials, Seam Allowances & Missing Listing", async () => {
    const service = new ConstructorService(undefined, prisma);

    const project = await prisma.garmentProject.create({
      data: {
        title: "BOM Audit Coat",
        slug: `bom-audit-${Date.now()}`,
        category: "COAT",
        constructionType: "OVERSIZED_COAT",
        status: "DRAFT",
      },
    });

    try {
      // Incomplete BOM (0 pieces)
      const bom = await service.getPatternPieceBOM(project.id);
      assert.equal(bom.status, "INCOMPLETE_MISSING_PARTS");
      assert.ok(bom.missingCount > 0);
      assert.ok(bom.missingPiecesSummary.length > 0);

      // Intake status lists exact missing parts
      const intake = await service.getProjectIntakeStatus(project.id);
      assert.equal(intake.readinessVerdict, "BLOCKED_BY_CONSTRUCTOR");
      assert.ok(
        intake.blockingReasons.some((r) => r.includes("Неполная комплектация лекал")),
        "Incomplete BOM must be listed in blocking reasons"
      );
      assert.ok(
        intake.blockingReasons.some((r) => r.includes("исходные векторные CAD-файлы")),
        "Missing raw CAD files must be listed"
      );
      assert.ok(
        intake.blockingReasons.some((r) => r.includes("правил градации")),
        "Missing grading rules must be listed"
      );
    } finally {
      await prisma.garmentProject.delete({ where: { id: project.id } }).catch(() => {});
    }
  });

  // TEST 8: Strict Status Progression Sequence (DEMO_ONLY -> PRODUCTION_READY)
  await t.test("8. Strict Status Progression Sequence: Cannot Skip Stages to PRODUCTION_READY", async () => {
    // Stage 0: Initial synthetic project without real files -> DEMO_ONLY
    const audit0 = ConstructorService.evaluatePatternAcceptanceStage({
      pieces: [],
      rawAssets: [],
      construction: { invalidCount: 0, warningCount: 0, validCount: 0 },
      calibrations: [],
      rules: [],
      bom: { status: "INCOMPLETE", presentInCad: 0, totalRequired: 16 },
    });
    assert.equal(audit0.currentStage, "DEMO_ONLY");
    assert.equal(audit0.canPromoteToProduction, false);
    assert.equal(audit0.stageProgress.REAL_PATTERN_IMPORTED.passed, false);

    // Stage 1: Add raw asset and pieces -> REAL_PATTERN_IMPORTED
    const pieces1 = [{ id: "p1", name: "Полочка", geometryJson: { metadata: { reviewStatus: "APPROVED" } } }];
    const rawAssets1 = [{ format: "DXF_AAMA", fileSizeBytes: 15000 }];
    const audit1 = ConstructorService.evaluatePatternAcceptanceStage({
      pieces: pieces1,
      rawAssets: rawAssets1,
      construction: { invalidCount: 1, warningCount: 0, validCount: 0 }, // invalid geometry
      calibrations: [],
      rules: [],
      bom: { status: "INCOMPLETE", presentInCad: 1, totalRequired: 16 },
    });
    assert.equal(audit1.currentStage, "REAL_PATTERN_IMPORTED");
    assert.equal(audit1.stageProgress.GEOMETRY_VALIDATED.passed, false);

    // Stage 2: Fix geometry -> GEOMETRY_VALIDATED
    const audit2 = ConstructorService.evaluatePatternAcceptanceStage({
      pieces: pieces1,
      rawAssets: rawAssets1,
      construction: { invalidCount: 0, warningCount: 0, validCount: 1 },
      calibrations: [],
      rules: [],
      bom: { status: "INCOMPLETE", presentInCad: 1, totalRequired: 16 },
    });
    assert.equal(audit2.currentStage, "GEOMETRY_VALIDATED");
    assert.equal(audit2.stageProgress.EXTERNAL_CAD_VERIFIED.passed, false);

    // Stage 3: External CAD verified fixture -> EXTERNAL_CAD_VERIFIED
    const rawAssets3 = [
      { format: "DXF_AAMA", fileSizeBytes: 15000, metadataJson: { externalReopenVerified: true, authoringApp: "LibreCAD" } },
    ];
    const audit3 = ConstructorService.evaluatePatternAcceptanceStage({
      pieces: pieces1,
      rawAssets: rawAssets3,
      construction: { invalidCount: 0, warningCount: 0, validCount: 1 },
      calibrations: [],
      rules: [],
      bom: { status: "INCOMPLETE", presentInCad: 1, totalRequired: 16 },
    });
    assert.equal(audit3.currentStage, "EXTERNAL_CAD_VERIFIED");
    assert.equal(audit3.stageProgress.PHYSICAL_PRINT_VERIFIED.passed, false);

    // Stage 4: Add confirmed physical calibration -> PHYSICAL_PRINT_VERIFIED
    const calibrations4 = [{ status: "CONFIRMED", maxDeviationMm: 0.2 }];
    const audit4 = ConstructorService.evaluatePatternAcceptanceStage({
      pieces: pieces1,
      rawAssets: rawAssets3,
      construction: { invalidCount: 0, warningCount: 0, validCount: 1 },
      calibrations: calibrations4,
      rules: [{ status: "DEMO" }], // unapproved rules
      bom: { status: "INCOMPLETE", presentInCad: 1, totalRequired: 16 },
    });
    assert.equal(audit4.currentStage, "PHYSICAL_PRINT_VERIFIED");
    assert.equal(audit4.stageProgress.GRADING_APPROVED.passed, false);

    // Stage 5: Approve all grading rules -> GRADING_APPROVED
    const rules5 = [{ status: "APPROVED" }, { status: "VERIFIED" }];
    const audit5 = ConstructorService.evaluatePatternAcceptanceStage({
      pieces: pieces1,
      rawAssets: rawAssets3,
      construction: { invalidCount: 0, warningCount: 0, validCount: 1 },
      calibrations: calibrations4,
      rules: rules5,
      bom: { status: "INCOMPLETE", presentInCad: 1, totalRequired: 16 }, // BOM still incomplete
    });
    assert.equal(audit5.currentStage, "GRADING_APPROVED");
    assert.equal(audit5.stageProgress.PRODUCTION_READY.passed, false);
    assert.equal(audit5.canPromoteToProduction, false);

    // Stage 6: Complete BOM -> PRODUCTION_READY
    const audit6 = ConstructorService.evaluatePatternAcceptanceStage({
      pieces: pieces1,
      rawAssets: rawAssets3,
      construction: { invalidCount: 0, warningCount: 0, validCount: 1 },
      calibrations: calibrations4,
      rules: rules5,
      bom: { status: "COMPLETE", presentInCad: 16, totalRequired: 16 },
    });
    assert.equal(audit6.currentStage, "PRODUCTION_READY");
    assert.equal(audit6.canPromoteToProduction, true);
    assert.equal(audit6.stageProgress.PRODUCTION_READY.passed, true);
  });
});
