import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { ParametricDraftingEngine } from "../src/modules/constructor/geometry/parametric-drafting.engine";
import { PatternGeometryEngine } from "../src/modules/constructor/geometry/pattern-geometry.engine";
import { DxfExporter } from "../src/modules/constructor/exporters/dxf-exporter";
import { PdfPatternGenerator } from "../src/modules/constructor/exporters/pdf-pattern-generator";
import { ConstructorService } from "../src/modules/constructor/constructor.service";

test("LEKALOZHIYDE: Parametric Drafting Engine - Classic Women's Straight Two-Seam Skirt", async (t) => {
  const prisma = new PrismaClient();
  const service = new ConstructorService(prisma as any);

  let testProjectId: string | null = null;

  t.after(async () => {
    if (testProjectId) {
      try {
        await prisma.constructorAuditLog.deleteMany({ where: { projectId: testProjectId } });
        await prisma.gradedPieceRevision.deleteMany({ where: { projectId: testProjectId } });
        await prisma.patternPiece.deleteMany({ where: { projectId: testProjectId } });
        await prisma.garmentProject.delete({ where: { id: testProjectId } });
      } catch (err) {
        // Cleanup ignore
      }
    }
    await prisma.$disconnect();
  });

  // TEST 1: Baseline Drafting (Size 44, Height 164-170) & Exact Mathematical Partition
  await t.test("1. Baseline Drafting & Matuzova (1983) Mathematical Balance", () => {
    const report = ParametricDraftingEngine.draftWomensStraightSkirt({
      waistHalfGirthMm: 340.0,
      hipHalfGirthMm: 480.0,
      backWaistLengthMm: 400.0,
      hipHeightMm: 190.0,
      skirtLengthMm: 650.0,
      waistEaseMm: 10.0,
      hipEaseMm: 20.0,
      skirtEaseWaistMm: 5.0,
    });

    assert.equal(report.success, true, "Drafting must report success");
    assert.equal(report.pieces.length, 4, "Must generate exactly 4 unique pieces");

    // Grid widths
    assert.equal(report.calculations.totalGridWidthMm, 500.0, "W = 500 mm");
    assert.equal(report.calculations.backPanelWidthMm, 240.0, "W_back = 240 mm (0.5*W - 10)");
    assert.equal(report.calculations.frontPanelWidthMm, 260.0, "W_front = 260 mm (0.5*W + 10)");
    assert.equal(
      report.calculations.frontPanelWidthMm - report.calculations.backPanelWidthMm,
      20.0,
      "Front panel must exceed back panel by exactly 20 mm (Variant 1 Matuzova 1983)"
    );

    // Total Dart Volume & Distribution
    assert.equal(report.calculations.totalDartVolumeMm, 145.0, "Sigma_B = 500 - (340+10+5) = 145 mm");
    assert.equal(report.calculations.sideDartVolumeMm, 72.5, "B_side = 50% = 72.5 mm");
    assert.equal(report.calculations.backDartVolumeMm, 50.75, "B_back = 35% = 50.75 mm");
    assert.equal(report.calculations.frontDartVolumeMm, 21.75, "B_front = 15% = 21.75 mm");
  });

  // TEST 2: Analytical Dart Leg Equality via Perpendicular Bisector
  await t.test("2. Analytical Dart Leg Equality (|Left - Right| <= 0.001 mm)", () => {
    const report = ParametricDraftingEngine.draftWomensStraightSkirt({
      waistHalfGirthMm: 340.0,
      hipHalfGirthMm: 480.0,
    });

    const { dartLegLengths } = report.calculations;
    assert.ok(dartLegLengths.frontLegDiffMm <= 0.001, `Front dart leg difference must be <= 0.001 mm, got ${dartLegLengths.frontLegDiffMm}`);
    assert.ok(dartLegLengths.backLegDiffMm <= 0.001, `Back dart leg difference must be <= 0.001 mm, got ${dartLegLengths.backLegDiffMm}`);
    assert.equal(report.validation.isDartLegsEqual, true, "Validation isDartLegsEqual must be true");
  });

  // TEST 3: Side Seam Arc Length Balance (Cubic Bezier Above Hip + Straight Below Hip)
  await t.test("3. Side Seam Arc Length Balance (|Front - Back| <= 0.001 mm)", () => {
    const report = ParametricDraftingEngine.draftWomensStraightSkirt({
      waistHalfGirthMm: 340.0,
      hipHalfGirthMm: 480.0,
      skirtLengthMm: 650.0,
      hipHeightMm: 190.0,
    });

    const { sideSeamLengths } = report.calculations;
    assert.ok(sideSeamLengths.sideSeamDiffMm <= 0.001, `Side seam length difference must be <= 0.001 mm, got ${sideSeamLengths.sideSeamDiffMm}`);
    assert.equal(report.validation.isSideSeamsEqual, true, "Validation isSideSeamsEqual must be true");
    // Front side seam length should equal back side seam length (~664.098 mm)
    assert.ok(Math.abs(sideSeamLengths.frontSideLengthMm - 664.098) < 0.1, "Side seam arc length ~ 664.1 mm");
  });

  // TEST 4: Net Waist Perimeter & Waistband Easing Balance
  await t.test("4. Waistline Easing & Waistband Interlock Balance", () => {
    const report = ParametricDraftingEngine.draftWomensStraightSkirt({
      waistHalfGirthMm: 340.0,
      hipHalfGirthMm: 480.0,
      waistEaseMm: 10.0,
      skirtEaseWaistMm: 5.0,
    });

    const { waistLengths } = report.calculations;
    // Skirt Net Half-Waist
    assert.ok(Math.abs(waistLengths.totalNetWaistHalfMm - 355.518) < 0.1, `Skirt net half-waist should be ~355.518 mm, got ${waistLengths.totalNetWaistHalfMm}`);
    // Waistband Clean Half
    assert.equal(waistLengths.waistbandCleanHalfMm, 350.0, "Waistband clean half = 340 + 10 = 350 mm");
    // Actual Ease
    assert.ok(Math.abs(waistLengths.actualEaseHalfMm - 5.518) < 0.1, `Actual ease should be ~5.518 mm (1.57%), got ${waistLengths.actualEaseHalfMm}`);
    assert.equal(report.validation.isWaistPerimeterValid, true, "Validation isWaistPerimeterValid must be true");

    // Waistband piece geometry check
    const waistband = report.pieces.find((p) => p.pieceCategory === "WAISTBAND");
    assert.ok(waistband, "Waistband piece must exist");
    // Clean length: 2*350 + 30 = 730 mm
    const pts = waistband!.geometryJson.points;
    const maxX = Math.max(...pts.map((p) => p.x));
    assert.equal(maxX, 730.0, "Waistband clean sew length must be 730 mm (with 30 mm button tab)");
  });

  // TEST 5: Anthropometric Guard Rails & Sensitivity
  await t.test("5. Anthropometric Morphological Guard Rails", () => {
    // 5.1. Fatal error when hip girth is less than waist girth
    assert.throws(
      () => {
        ParametricDraftingEngine.draftWomensStraightSkirt({
          waistHalfGirthMm: 450.0,
          hipHalfGirthMm: 400.0,
        });
      },
      /FATAL_MORPHOLOGY_ERROR/,
      "Must throw FATAL_MORPHOLOGY_ERROR when hips are smaller than waist"
    );

    // 5.2. Narrow drop (< 60 mm) raises warning
    const narrowDropReport = ParametricDraftingEngine.draftWomensStraightSkirt({
      waistHalfGirthMm: 420.0,
      hipHalfGirthMm: 460.0,
      waistEaseMm: 10.0,
      hipEaseMm: 20.0,
    });
    assert.ok(
      narrowDropReport.warnings.some((w) => w.includes("WARNING_LOW_DART_VOLUME")),
      "Must warn of narrow hip-to-waist drop"
    );

    // 5.3. Parametric sensitivity: Size 42 vs Size 48 produces distinct valid geometries
    const size42 = ParametricDraftingEngine.draftWomensStraightSkirt({
      waistHalfGirthMm: 320.0,
      hipHalfGirthMm: 460.0,
    });
    const size48 = ParametricDraftingEngine.draftWomensStraightSkirt({
      waistHalfGirthMm: 380.0,
      hipHalfGirthMm: 520.0,
    });
    assert.equal(size42.success, true);
    assert.equal(size48.success, true);
    assert.notEqual(size42.calculations.totalGridWidthMm, size48.calculations.totalGridWidthMm);
    assert.ok(size48.pieces[0].areaMm2 > size42.pieces[0].areaMm2, "Size 48 area must exceed Size 42 area");
  });

  // TEST 6: 4 Unique Geometries & Geometric Audit via PatternGeometryEngine
  await t.test("6. 4 Unique Geometries, Closed Loops & No Self-Intersections", () => {
    const report = ParametricDraftingEngine.draftWomensStraightSkirt({
      waistHalfGirthMm: 340.0,
      hipHalfGirthMm: 480.0,
    });

    const [front, backLeft, backRight, waistband] = report.pieces;

    assert.equal(front.name, "Переднее полотнище юбки");
    assert.equal(front.isSymmetric, true, "Front piece is cut on fold (symmetric)");
    assert.equal(backLeft.name, "Заднее полотнище левое");
    assert.equal(backLeft.isSymmetric, false, "Back Left has asymmetric miter slit");
    assert.equal(backRight.name, "Заднее полотнище правое");
    assert.equal(backRight.isSymmetric, false, "Back Right has asymmetric underlap slit");
    assert.equal(waistband.name, "Пояс юбки");

    for (const piece of report.pieces) {
      const audit = PatternGeometryEngine.auditPiece(piece.geometryJson);
      assert.equal(audit.isClosed, true, `${piece.name} sew contour must be closed`);
      assert.equal(audit.hasSelfIntersections, false, `${piece.name} must have no self-intersections`);
      assert.ok(piece.areaMm2 > 0, `${piece.name} area must be positive`);
      assert.ok(piece.perimeterMm > 0, `${piece.name} perimeter must be positive`);
      assert.ok(piece.geometryJson.grainline, `${piece.name} must have grainline`);
      assert.ok(piece.geometryJson.notches && piece.geometryJson.notches.length > 0, `${piece.name} must have notches`);
    }
  });

  // TEST 7: Back Vent Asymmetry & Strict Negative X Coordinate Safety
  await t.test("7. Back Vent Asymmetry & Negative X Coordinate Safety", () => {
    const report = ParametricDraftingEngine.draftWomensStraightSkirt({
      waistHalfGirthMm: 340.0,
      hipHalfGirthMm: 480.0,
      hasSlit: true,
      slitLengthMm: 180.0,
      slitWidthMm: 40.0,
    });

    const backLeft = report.pieces.find((p) => p.name === "Заднее полотнище левое")!;
    const backRight = report.pieces.find((p) => p.name === "Заднее полотнище правое")!;

    // Vent points extend strictly into negative X (X in [-40, 0])
    const minXLeft = Math.min(...backLeft.geometryJson.points.map((p) => p.x));
    const minXRight = Math.min(...backRight.geometryJson.points.map((p) => p.x));

    assert.equal(minXLeft, -40.0, "Back left vent extension reaches exactly -40 mm");
    assert.equal(minXRight, -40.0, "Back right underlap extension reaches exactly -40 mm");

    // Skirt body points for X >= 0 must have identical width across left and right
    const maxXLeft = Math.max(...backLeft.geometryJson.points.map((p) => p.x));
    const maxXRight = Math.max(...backRight.geometryJson.points.map((p) => p.x));
    assert.equal(maxXLeft, 240.0, "Skirt body back width is exactly 240 mm");
    assert.equal(maxXRight, 240.0, "Skirt body back width is exactly 240 mm");

    // Slit miter check: back left has miter point at Y = -430 mm (Y_slit_miter)
    const hasMiter = backLeft.geometryJson.points.some((p) => p.x === 0.0 && p.y === -430.0);
    assert.ok(hasMiter, "Back left piece must contain the 45-degree miter point (0, -430)");

    // Slit underlap check: back right has 90 degree step at (0, -470)
    const hasStep = backRight.geometryJson.points.some((p) => p.x === 0.0 && p.y === -470.0);
    assert.ok(hasStep, "Back right piece must contain the 90-degree step point (0, -470)");
  });

  // TEST 8: Multi-Page A4 Tiling Grid PDF Export
  await t.test("8. Multi-Page A4 Tiling Grid PDF Export & Calibration Square", () => {
    const report = ParametricDraftingEngine.draftWomensStraightSkirt({
      waistHalfGirthMm: 340.0,
      hipHalfGirthMm: 480.0,
    });

    const pdfPieces = report.pieces.map((p) => ({
      name: p.name,
      category: p.pieceCategory,
      quantity: p.quantity,
      geometry: p.geometryJson,
    }));

    // Generate tiled A4 PDF
    const tiledPdfBuf = PdfPatternGenerator.generateTiledA4Pdf({
      projectTitle: "Юбка прямая классическая",
      sizeCode: "44",
      heightCode: "164-170",
      format: "A4",
      pieces: pdfPieces,
    });

    assert.ok(tiledPdfBuf.length > 5000, "PDF buffer must be authentic size (> 5KB)");
    const pdfStr = tiledPdfBuf.toString("utf8");

    // Check PDF header and structure
    assert.ok(pdfStr.startsWith("%PDF-1.4"), "Valid PDF 1.4 header");
    assert.ok(pdfStr.includes("%%EOF"), "Valid PDF trailer and EOF");

    // Check 100x100mm calibration square on Page 1
    // 100 mm in pt = 283.46 pt
    assert.ok(pdfStr.includes("283.46 283.46 re"), "Must contain 100x100 mm (283.46x283.46 pt) calibration rectangle");
    assert.ok(pdfStr.includes("[2 2] 0 d"), "Must contain crosshairs pattern for calibration square");

    // Check line styling: solid for cut contour ([] 0 d), dashed for sew contour ([4 4] 0 d)
    assert.ok(pdfStr.includes("[] 0 d"), "Must contain solid line style for cutting boundary");
    assert.ok(pdfStr.includes("[4 4] 0 d"), "Must contain dashed line style for sewing guide");

    // Check 15 mm overlap lines ([4 2] 0 d)
    assert.ok(pdfStr.includes("[4 2] 0 d"), "Must contain overlap line pattern for 15 mm margins");

    // Verify page count: Front (6) + BackLeft (6) + BackRight (6) + Waistband (5) = 23 pages
    const countMatch = pdfStr.match(/\/Count (\d+)/);
    assert.ok(countMatch, "Pages count must exist");
    const totalPages = parseInt(countMatch[1], 10);
    assert.equal(totalPages, 23, "Tiled A4 grid must produce exactly 23 pages for the 4 skirt pieces");
  });

  // TEST 9: ASTM D6673 Compliant DXF Export
  await t.test("9. ASTM D6673-10 DXF Export (Layers 1, 14, 8, 7, 4)", () => {
    const report = ParametricDraftingEngine.draftWomensStraightSkirt({
      waistHalfGirthMm: 340.0,
      hipHalfGirthMm: 480.0,
    });

    const dxfPieces = report.pieces.map((p) => ({
      name: p.name,
      category: p.pieceCategory,
      quantity: p.quantity,
      size: "44",
      geometry: p.geometryJson,
    }));

    const dxf = DxfExporter.generateAstmDxf(dxfPieces);

    assert.ok(dxf.includes("SECTION\n2\nHEADER"), "DXF must contain HEADER section");
    assert.ok(dxf.includes("SECTION\n2\nTABLES"), "DXF must contain TABLES section");
    assert.ok(dxf.includes("SECTION\n2\nENTITIES"), "DXF must contain ENTITIES section");

    // Layer checks
    assert.ok(dxf.includes("8\n1\n"), "DXF must contain Layer 1 (Piece Boundary Cut)");
    assert.ok(dxf.includes("8\n14\n"), "DXF must contain Layer 14 (Sew Lines stitching guide)");
    assert.ok(dxf.includes("8\n8\n"), "DXF must contain Layer 8 (Internal Lines / Darts)");
    assert.ok(dxf.includes("8\n7\n"), "DXF must contain Layer 7 (Grainlines)");
    assert.ok(dxf.includes("8\n4\n"), "DXF must contain Layer 4 (Notches)");
  });

  // TEST 10: Full Database Integration & Atomic Project Drafting via ConstructorService
  await t.test("10. Database Persistence & Atomic Transaction Integration", async () => {
    // 1. Create a project for skirt
    const project = await prisma.garmentProject.create({
      data: {
        title: "Юбка прямая двухшовная тест",
        slug: `skirt-test-${Date.now()}`,
        category: "ЮБКИ",
        constructionType: "Классическая прямая двухшовная юбка со шлицей",
        baseSize: "44",
        baseHeight: "164-170",
        status: "DRAFT",
      },
    });
    testProjectId = project.id;

    // 2. Execute draftSkirtPattern via service
    const draftResult = await service.draftSkirtPattern(testProjectId, {
      waistHalfGirthMm: 340.0,
      hipHalfGirthMm: 480.0,
      backWaistLengthMm: 400.0,
      hipHeightMm: 190.0,
      skirtLengthMm: 650.0,
      waistEaseMm: 10.0,
      hipEaseMm: 20.0,
      skirtEaseWaistMm: 5.0,
      replaceExistingPieces: true,
    });

    assert.equal(draftResult.success, true);
    assert.equal(draftResult.savedPieces.length, 4, "Must save 4 pieces to database");

    // 3. Verify database state
    const savedPieces = await prisma.patternPiece.findMany({
      where: { projectId: testProjectId },
      orderBy: { displayOrder: "asc" },
    });
    assert.equal(savedPieces.length, 4, "Database must contain exactly 4 pieces");

    // 4. Verify baseline revisions
    const savedRevisions = await prisma.gradedPieceRevision.findMany({
      where: { projectId: testProjectId },
    });
    assert.equal(savedRevisions.length, 4, "Database must contain 4 baseline revisions");
    for (const rev of savedRevisions) {
      assert.equal(rev.sizeCode, "44");
      assert.equal(rev.heightCode, "164-170");
      assert.ok(rev.status === "VERIFIED" || rev.status === "APPROVED", "Status must be VERIFIED or APPROVED");
      assert.equal(rev.isClosedLoop, true);
      assert.equal(rev.isSelfIntersect, false);
      assert.ok(rev.checksumSha256.length === 64, "Must have valid SHA-256 hash");
    }

    // 5. Verify audit log entry
    const auditLogs = await prisma.constructorAuditLog.findMany({
      where: { projectId: testProjectId, action: "PARAMETRIC_DRAFT_SKIRT" },
    });
    assert.equal(auditLogs.length, 1, "Must create 1 audit log entry for PARAMETRIC_DRAFT_SKIRT");
    const logDetails = auditLogs[0].detailsJson as any;
    assert.equal(logDetails.model, "WOMENS_STRAIGHT_SKIRT_TSNIISHP_V1.4");
    assert.equal(logDetails.pieceCount, 4);
  });
});
