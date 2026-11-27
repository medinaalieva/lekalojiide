import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import {
  CAD_STANDARD_PROFILES,
  CadProfileManager,
  LayerSemantic,
} from "../src/modules/constructor/importers/cad-profiles";
import {
  PatternGeometryEngine,
  Point2D,
  PatternPieceGeometry,
} from "../src/modules/constructor/geometry/pattern-geometry.engine";
import { DxfExporter } from "../src/modules/constructor/exporters/dxf-exporter";
import { PdfPatternGenerator } from "../src/modules/constructor/exporters/pdf-pattern-generator";
import { NurbsSplineEvaluator } from "../src/modules/constructor/importers/nurbs-spline-evaluator";
import { ConstructorService } from "../src/modules/constructor/constructor.service";

test("STAGE 15.10.2: Sew Line vs Cut Geometry Safety Correction", async (t) => {
  const prisma = new PrismaClient();
  const service = new ConstructorService(prisma as any);

  t.after(async () => {
    await prisma.$disconnect();
  });

  // TEST 1: ASTM D6673-10 Layer 14 Critical Correction & Disentanglement
  await t.test("1. ASTM D6673-10 Layer 14: SEW_LINES is Stitching Guide, NOT Physical Cut", async () => {
    const astm = CAD_STANDARD_PROFILES.ASTM_D6673_10_LEGACY;
    const layer14 = astm.layerMapping["14"];

    assert.ok(layer14, "Layer 14 must be present in ASTM D6673-10");
    assert.equal(layer14.role, "SEW_LINE");
    assert.equal(layer14.name, "Sew Lines");

    // Critical requirements:
    assert.equal(layer14.isCuttingContour, false, "ASTM Layer 14 must NOT be cutting contour");
    assert.equal(layer14.isCuttingGeometry, false, "ASTM Layer 14 must NOT be cutting geometry");
    assert.equal(layer14.isStitchingGuide, true, "ASTM Layer 14 MUST be recognized as stitching guide");
    assert.equal(layer14.isPieceBoundary, false, "ASTM Layer 14 is NOT outer piece boundary");
    assert.equal(layer14.isInternalConstructionLine, false, "ASTM Layer 14 is sewing guide, not internal construction line");
    assert.equal(layer14.isQualityValidationGeometry, false, "ASTM Layer 14 is NOT quality validation geometry");

    // Negative assertion check: Layer 14 MUST NOT be classified as cutting geometry
    assert.equal(layer14.isCuttingGeometry, false);
    assert.equal(layer14.isCuttingContour, false);
    assert.equal(layer14.isPieceBoundary, false);
    assert.equal(layer14.isStitchingGuide, true);

    function validateLayer14Safety(l: LayerSemantic) {
      if (l.isCuttingGeometry || l.isCuttingContour) {
        throw new Error("INVALID_SEW_LAYER: Layer 14 must not be cutting geometry");
      }
      return "VALID_SEW_GUIDE";
    }

    assert.equal(validateLayer14Safety(layer14), "VALID_SEW_GUIDE");
    assert.throws(() => validateLayer14Safety({ ...layer14, isCuttingGeometry: true }), /INVALID_SEW_LAYER/);
    assert.throws(() => validateLayer14Safety({ ...layer14, isCuttingContour: true }), /INVALID_SEW_LAYER/);
  });

  // TEST 2: Layer 1 and Layer 11 Physical Cutting Contours
  await t.test("2. Layer 1 (Boundary) & Layer 11 (Cutouts) are True Physical Cutting Geometries", async () => {
    const astm = CAD_STANDARD_PROFILES.ASTM_D6673_10_LEGACY;
    const layer1 = astm.layerMapping["1"];
    const layer11 = astm.layerMapping["11"];

    // Layer 1: Outer piece boundary
    assert.equal(layer1.role, "BOUNDARY_CUT");
    assert.equal(layer1.isPieceBoundary, true, "Layer 1 MUST be outer piece boundary");
    assert.equal(layer1.isCuttingGeometry, true, "Layer 1 MUST be physical cutting geometry");
    assert.equal(layer1.isCuttingContour, true, "Layer 1 isCuttingContour must be true");
    assert.equal(layer1.isStitchingGuide, false, "Layer 1 is NOT a stitching guide");

    // Layer 11: Internal cutouts (physically cut windows/buttonholes in fabric)
    assert.equal(layer11.role, "INTERNAL_CUTOUT");
    assert.equal(layer11.isPieceBoundary, false, "Layer 11 is NOT outer piece boundary");
    assert.equal(layer11.isCuttingGeometry, true, "Layer 11 MUST be physical cutting geometry (holes to cut)");
    assert.equal(layer11.isCuttingContour, true, "Layer 11 isCuttingContour must be true");
    assert.equal(layer11.isStitchingGuide, false, "Layer 11 is NOT a stitching guide");
  });

  // TEST 3: Negative Tests - Quality Validation Curves (84-87) Excluded from Cutting Contours
  await t.test("3. Negative Tests: Quality Validation Curves (84-87) MUST NEVER be Cutting Contours", async () => {
    const astm = CAD_STANDARD_PROFILES.ASTM_D6673_10_LEGACY;

    for (const layerNum of ["84", "85", "86", "87"]) {
      const qvLayer = astm.layerMapping[layerNum];
      assert.ok(qvLayer, `Layer ${layerNum} must exist`);
      assert.equal(qvLayer.role, "QUALITY_VALIDATION");
      assert.equal(qvLayer.isQualityValidationGeometry, true);
      assert.equal(qvLayer.isCuttingGeometry, false, `Layer ${layerNum} must NOT be cutting geometry`);
      assert.equal(qvLayer.isCuttingContour, false, `Layer ${layerNum} must NOT be cutting contour`);
      assert.equal(qvLayer.isPieceBoundary, false, `Layer ${layerNum} must NOT be piece boundary`);
      assert.equal(qvLayer.isStitchingGuide, false, `Layer ${layerNum} must NOT be stitching guide`);
    }
  });

  // TEST 4: Six-Attribute Orthogonality Across All Profiles & Heuristic Fallbacks
  await t.test("4. Six-Attribute Orthogonality Across All Profiles & Heuristics", async () => {
    // 1. ANSI/AAMA-292A Legacy
    const aama = CAD_STANDARD_PROFILES.ANSI_AAMA_292A_LEGACY;
    assert.equal(aama.layerMapping["1"].isPieceBoundary, true);
    assert.equal(aama.layerMapping["1"].isCuttingGeometry, true);
    assert.equal(aama.layerMapping["2"].role, "SEW_LINE");
    assert.equal(aama.layerMapping["2"].isStitchingGuide, true);
    assert.equal(aama.layerMapping["2"].isCuttingGeometry, false);
    assert.equal(aama.layerMapping["2"].isCuttingContour, false);

    // 2. LEKALOZHIYDE Native
    const native = CAD_STANDARD_PROFILES.LEKALOZHIYDE_NATIVE;
    assert.equal(native.layerMapping["CUT"].isPieceBoundary, true);
    assert.equal(native.layerMapping["CUT"].isCuttingGeometry, true);
    assert.equal(native.layerMapping["SEW"].isStitchingGuide, true);
    assert.equal(native.layerMapping["SEW"].isCuttingGeometry, false);
    assert.equal(native.layerMapping["SEW"].isCuttingContour, false);

    // 3. Fallback heuristic resolution
    const plainProfile = CAD_STANDARD_PROFILES.PLAIN_DXF;
    const resolvedCut = CadProfileManager.resolveLayerRole("CUTTING_OUTLINE", plainProfile);
    assert.equal(resolvedCut.isPieceBoundary, true);
    assert.equal(resolvedCut.isCuttingGeometry, true);
    assert.equal(resolvedCut.isStitchingGuide, false);

    const resolvedSew = CadProfileManager.resolveLayerRole("SEWING_LINE_NET", plainProfile);
    assert.equal(resolvedSew.isPieceBoundary, false);
    assert.equal(resolvedSew.isCuttingGeometry, false);
    assert.equal(resolvedSew.isCuttingContour, false);
    assert.equal(resolvedSew.isStitchingGuide, true);
  });

  // TEST 5: Physical Cut Invariance - Adding/Removing Sewing Lines has ZERO Effect on Cut Metrics
  await t.test("5. Physical Cut Invariance: Area, Perimeter & Element Count Invariant to Sewing Lines", async () => {
    // Base physical cutting boundary: 600 x 400 mm rectangle
    const cutBoundary: Point2D[] = [
      { id: "c1", x: 0, y: 0 },
      { id: "c2", x: 600, y: 0 },
      { id: "c3", x: 600, y: 400 },
      { id: "c4", x: 0, y: 400 },
    ];

    // Internal cutout (Layer 11): 50 x 50 mm square
    const cutout: Point2D[] = [
      { id: "k1", x: 100, y: 100 },
      { id: "k2", x: 150, y: 100 },
      { id: "k3", x: 150, y: 150 },
      { id: "k4", x: 100, y: 150 },
    ];

    // State A: Pure Cut Geometry (NO sewing lines)
    const geomWithoutSew: PatternPieceGeometry = {
      points: cutBoundary,
      seamAllowanceMm: 10,
      internalLines: [
        {
          id: "cutout_1",
          name: "Вырез кармана 1",
          points: cutout,
          isCutout: true,
          role: "INTERNAL_CUTOUT",
        } as any,
      ],
    };

    const metricsA = PatternGeometryEngine.computePhysicalCutMetrics(geomWithoutSew);

    // Expected Area = 600*400 - 50*50 = 240,000 - 2,500 = 237,500 mm2
    // Expected Perimeter = 2*(600+400) + 4*50 = 2,000 + 200 = 2,200 mm
    // Expected Physical Elements = 1 (outer) + 1 (cutout) = 2
    assert.equal(metricsA.physicalCutElementsCount, 2, "Must contain exactly 2 physical cut elements");
    assert.equal(metricsA.physicalCutAreaMm2, 237500, "Physical cut area must be 237,500 mm2");
    assert.equal(metricsA.physicalCutPerimeterMm, 2200, "Physical cut perimeter must be 2,200 mm");

    // State B: ADD complex sewing lines (Layer 14 in ASTM / Layer 2 in AAMA)
    // Here points is the net sewing line (offset by 10mm: 580 x 380 mm), seamPoints is the outer cut
    const netSewLine: Point2D[] = [
      { id: "s1", x: 10, y: 10 },
      { id: "s2", x: 590, y: 10 },
      { id: "s3", x: 590, y: 390 },
      { id: "s4", x: 10, y: 390 },
    ];

    const geomWithSew: PatternPieceGeometry = {
      points: netSewLine, // Sewing line
      seamPoints: cutBoundary, // Physical cutting boundary
      seamAllowanceMm: 10,
      internalLines: [
        {
          id: "cutout_1",
          name: "Вырез кармана 1",
          points: cutout,
          isCutout: true,
          role: "INTERNAL_CUTOUT",
        } as any,
      ],
    };

    const metricsB = PatternGeometryEngine.computePhysicalCutMetrics(geomWithSew);

    // Absolute Invariance:
    assert.equal(metricsB.physicalCutElementsCount, metricsA.physicalCutElementsCount, "Elements count must be strictly invariant");
    assert.equal(metricsB.physicalCutAreaMm2, metricsA.physicalCutAreaMm2, "Physical cut area must be strictly invariant");
    assert.equal(metricsB.physicalCutPerimeterMm, metricsA.physicalCutPerimeterMm, "Physical cut perimeter must be strictly invariant");

    // Delta must be exact 0.000 mm / mm2
    const deltaArea = Math.abs(metricsB.physicalCutAreaMm2 - metricsA.physicalCutAreaMm2);
    const deltaPerimeter = Math.abs(metricsB.physicalCutPerimeterMm - metricsA.physicalCutPerimeterMm);
    assert.equal(deltaArea, 0.0, "Delta area must be exactly 0");
    assert.equal(deltaPerimeter, 0.0, "Delta perimeter must be exactly 0");
  });

  // TEST 6: DXF Exporter: Clean Layer Separation (ASTM Layer 1 Cut, Layer 11 Cutouts, Layer 14 Sew)
  await t.test("6. DXF Exporter: Boundary on Layer 1, Cutouts on Layer 11, Sew Lines on Layer 14", async () => {
    const pieceData = {
      name: "Полочка_Тест",
      category: "FRONT",
      quantity: 1,
      size: "46",
      geometry: {
        points: [
          { id: "s1", x: 10, y: 10 },
          { id: "s2", x: 490, y: 10 },
          { id: "s3", x: 490, y: 690 },
          { id: "s4", x: 10, y: 690 },
        ],
        seamPoints: [
          { id: "c1", x: 0, y: 0 },
          { id: "c2", x: 500, y: 0 },
          { id: "c3", x: 500, y: 700 },
          { id: "c4", x: 0, y: 700 },
        ],
        seamAllowanceMm: 10,
        grainline: { x1: 250, y1: 50, x2: 250, y2: 650 },
        notches: [{ id: "n1", name: "Надсечка", type: "SINGLE" as const, x: 0, y: 350 }],
        internalLines: [
          {
            id: "cutout_1",
            name: "Вырез кармана",
            points: [
              { id: "k1", x: 100, y: 200 },
              { id: "k2", x: 200, y: 200 },
              { id: "k3", x: 200, y: 250 },
              { id: "k4", x: 100, y: 250 },
            ],
            isCutout: true,
            role: "INTERNAL_CUTOUT",
          } as any,
        ],
      },
    };

    const astmDxf = DxfExporter.generateAstmDxf([pieceData]);

    // Check layer assignments in ASTM DXF
    assert.ok(astmDxf.includes("8\n1\n"), "Must contain entities on Layer 1 (Boundary Cut)");
    assert.ok(astmDxf.includes("8\n11\n"), "Must contain entities on Layer 11 (Internal Cutouts)");
    assert.ok(astmDxf.includes("8\n14\n"), "Must contain entities on Layer 14 (Sew Lines)");
    assert.ok(astmDxf.includes("8\n7\n"), "Must contain Grainline on Layer 7");
    assert.ok(astmDxf.includes("8\n4\n"), "Must contain Notches on Layer 4");
    assert.ok(astmDxf.includes("8\n15\n"), "Must contain Text on Layer 15");

    // Ensure NO Quality Validation curves (84-87) in cutting contours
    assert.ok(!astmDxf.includes("8\n84\n"), "Must NOT contain Layer 84");
    assert.ok(!astmDxf.includes("8\n85\n"), "Must NOT contain Layer 85");
    assert.ok(!astmDxf.includes("8\n86\n"), "Must NOT contain Layer 86");
    assert.ok(!astmDxf.includes("8\n87\n"), "Must NOT contain Layer 87");

    // Also verify AAMA DXF export
    const aamaDxf = DxfExporter.generateAamaDxf([pieceData]);
    assert.ok(aamaDxf.includes("8\n1\n"), "AAMA must contain Layer 1 (Cut)");
    assert.ok(aamaDxf.includes("8\n2\n"), "AAMA must contain Layer 2 (Sew)");
    assert.ok(aamaDxf.includes("8\n8\n"), "AAMA must contain Layer 8 (Grain)");
  });

  // TEST 7: PDF Exporter: Solid Cutting Lines vs Dashed [4 4] 0 d Stitching Guides
  await t.test("7. PDF Exporter: Solid Cutting Lines vs Dashed [4 4] 0 d Stitching Guides", async () => {
    const piece = {
      name: "Спинка_PDF",
      category: "BACK",
      quantity: 1,
      geometry: {
        points: [
          { id: "s1", x: 10, y: 10 },
          { id: "s2", x: 390, y: 10 },
          { id: "s3", x: 390, y: 590 },
          { id: "s4", x: 10, y: 590 },
        ],
        seamPoints: [
          { id: "c1", x: 0, y: 0 },
          { id: "c2", x: 400, y: 0 },
          { id: "c3", x: 400, y: 600 },
          { id: "c4", x: 0, y: 600 },
        ],
        seamAllowanceMm: 10,
        internalLines: [
          {
            id: "cutout_1",
            name: "Вырез",
            points: [
              { id: "k1", x: 50, y: 50 },
              { id: "k2", x: 100, y: 50 },
              { id: "k3", x: 100, y: 100 },
              { id: "k4", x: 50, y: 100 },
            ],
            isCutout: true,
          } as any,
        ],
      },
    };

    // 1. A4 Tiled PDF
    const a4Pdf = PdfPatternGenerator.generateA4Pdf({
      projectTitle: "Пальто Чолпон",
      sizeCode: "46",
      heightCode: "164-170",
      format: "A4",
      pieces: [piece],
    });

    const a4Str = a4Pdf.toString("utf8");
    assert.ok(a4Str.includes("[] 0 d"), "A4 PDF must contain solid line pattern ([] 0 d) for physical cut lines");
    assert.ok(a4Str.includes("[4 4] 0 d"), "A4 PDF must contain dashed line pattern ([4 4] 0 d) for stitching guides");

    // 2. Plotter 900 Continuous Roll PDF
    const plotterPdf = PdfPatternGenerator.generatePlotter900Pdf({
      projectTitle: "Пальто Чолпон",
      sizeCode: "46",
      heightCode: "164-170",
      format: "PLOTTER_900",
      pieces: [piece],
    });

    const plotterStr = plotterPdf.toString("utf8");
    assert.ok(plotterStr.includes("[] 0 d"), "Plotter PDF must contain solid line pattern ([] 0 d) for cut lines");
    assert.ok(plotterStr.includes("[4 4] 0 d"), "Plotter PDF must contain dashed line pattern ([4 4] 0 d) for stitching guides");
  });

  // TEST 8: Production Gatekeeper: Strict Blocking on Sew/Cut Mixing, Lost Cutouts & Quality Curves
  await t.test("8. Production Safety Gatekeeper: Strict Blocking on Geometry Confusion", async () => {
    // 1. Create a synthetic test project
    const proj = await prisma.garmentProject.create({
      data: {
        title: "Stage 15.10.2 Gatekeeper Safety Project",
        slug: `gatekeeper-15-10-2-safety-${Date.now()}`,
        category: "WOMENS_DRESS",
        constructionType: "BASE_CONSTRUCTION",
        baseSize: "44",
        baseHeight: "164",
        status: "DRAFT",
      },
    });

    try {
      // 1. Test sewLinesMixedWithCut blocking
      const piece1 = await prisma.patternPiece.create({
        data: {
          projectId: proj.id,
          name: "Sew Mixed Piece",
          pieceCategory: "FRONT",
          quantity: 1,
          geometryJson: {
            points: [
              { id: "p1", x: 0, y: 0, type: "CORNER" },
              { id: "p2", x: 200, y: 0, type: "CORNER" },
              { id: "p3", x: 200, y: 300, type: "CORNER" },
              { id: "p4", x: 0, y: 300, type: "CORNER" },
            ],
            seamAllowanceMm: 10,
            metadata: {
              sewLinesMixedWithCut: true, // Safety trigger!
            },
          },
          areaMm2: 60000,
          perimeterMm: 1000,
        },
      });

      await assert.rejects(
        async () => {
          await service.exportProject(proj.id, {
            format: "DXF",
            targetSize: "44",
            targetHeight: "164",
            isProductionExport: true,
          });
        },
        (err: any) => {
          assert.ok(err.message.includes("PRODUCTION_EXPORT_BLOCKED"));
          const reasons = err.details?.blockingReasons || [];
          assert.ok(reasons.some((r: string) => r.includes("SEW_LINES_MIXED_WITH_CUT")), "Must block on SEW_LINES_MIXED_WITH_CUT");
          return true;
        },
        "Must block export when sew lines are mixed with cut contour"
      );

      // 2. Test internalCutoutsLost blocking
      await prisma.patternPiece.update({
        where: { id: piece1.id },
        data: {
          geometryJson: {
            points: [
              { id: "p1", x: 0, y: 0, type: "CORNER" },
              { id: "p2", x: 200, y: 0, type: "CORNER" },
              { id: "p3", x: 200, y: 300, type: "CORNER" },
              { id: "p4", x: 0, y: 300, type: "CORNER" },
            ],
            seamAllowanceMm: 10,
            metadata: {
              internalCutoutsLost: true, // Safety trigger!
            },
          },
        },
      });

      await assert.rejects(
        async () => {
          await service.exportProject(proj.id, {
            format: "DXF",
            targetSize: "44",
            targetHeight: "164",
            isProductionExport: true,
          });
        },
        (err: any) => {
          assert.ok(err.message.includes("PRODUCTION_EXPORT_BLOCKED"));
          const reasons = err.details?.blockingReasons || [];
          assert.ok(reasons.some((r: string) => r.includes("INTERNAL_CUTOUTS_LOST")), "Must block on INTERNAL_CUTOUTS_LOST");
          return true;
        },
        "Must block export when internal cutouts are lost"
      );

      // 3. Test qualityCurvesInCutGeometry blocking
      await prisma.patternPiece.update({
        where: { id: piece1.id },
        data: {
          geometryJson: {
            points: [
              { id: "p1", x: 0, y: 0, type: "CORNER" },
              { id: "p2", x: 200, y: 0, type: "CORNER" },
              { id: "p3", x: 200, y: 300, type: "CORNER" },
              { id: "p4", x: 0, y: 300, type: "CORNER" },
            ],
            seamAllowanceMm: 10,
            metadata: {
              qualityCurvesInCutGeometry: true, // Safety trigger!
            },
          },
        },
      });

      await assert.rejects(
        async () => {
          await service.exportProject(proj.id, {
            format: "DXF",
            targetSize: "44",
            targetHeight: "164",
            isProductionExport: true,
          });
        },
        (err: any) => {
          assert.ok(err.message.includes("PRODUCTION_EXPORT_BLOCKED"));
          const reasons = err.details?.blockingReasons || [];
          assert.ok(reasons.some((r: string) => r.includes("QUALITY_CURVES_IN_CUT_GEOMETRY")), "Must block on QUALITY_CURVES_IN_CUT_GEOMETRY");
          return true;
        },
        "Must block export when quality validation curves enter cutting geometry"
      );
    } finally {
      // Clean up test project and pieces
      await prisma.patternPiece.deleteMany({ where: { projectId: proj.id } });
      await prisma.garmentProject.delete({ where: { id: proj.id } });
    }
  });

  // TEST 9: NURBS Evaluation Fidelity & Approximated Curve Measurement
  await t.test("9. NURBS Fidelity: Exact originalParameters Preserved, Chordal Error Measured", async () => {
    const nurbsParams: any = {
      degree: 2,
      flags: 4,
      isClosed: false,
      isRational: true,
      isPeriodic: false,
      controlPoints: [
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 },
      ],
      knotVector: [0, 0, 0, 1, 1, 1],
      weights: [1, Math.SQRT1_2, 1],
      fitPoints: [],
    };

    const evalResult = NurbsSplineEvaluator.evaluate(nurbsParams);

    assert.equal(evalResult.parametricStatus, "EXACT_PARAMETRIC");
    assert.equal(evalResult.discretizedStatus, "APPROXIMATED_CURVE");
    assert.ok(evalResult.maxDeviationMm >= 0, "Chordal deviation must be measured");
    assert.ok(evalResult.isParametricPreserved, "Exact parametric formulation must be preserved");

    // Exact parameters saved in originalParameters
    assert.ok(evalResult.originalParameters, "originalParameters must be present");
    assert.equal(evalResult.originalParameters.degree, 2);
    assert.equal(evalResult.originalParameters.controlPoints.length, 3);
    assert.equal(evalResult.originalParameters.knotVector.length, 6);
  });
});
