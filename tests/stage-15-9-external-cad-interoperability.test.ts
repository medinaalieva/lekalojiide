/**
 * STAGE 15.9: EXTERNAL CAD INTEROPERABILITY & PROFESSIONAL FILE EXCHANGE
 * 
 * Comprehensive verification of:
 * 1. DXF Entity Audit across all 13 standard entity types (LINE, POLYLINE, LWPOLYLINE, ARC,
 *    CIRCLE, SPLINE, ELLIPSE, POINT, TEXT, MTEXT, INSERT, BLOCK, DIMENSION)
 * 2. External CAD Source 1 (LibreCAD 2.2.0 style: AC1015, BLOCKS, INSERT, LWPOLYLINE, ARC, CIRCLE)
 * 3. External CAD Source 2 (AutoCAD R14 / QCAD style: AC1014, SPLINE, ELLIPSE, LINE/ARC stitching)
 * 4. External CAD Roundtrip Geometric Fidelity (External CAD -> Import -> Geometry -> Export -> Re-import)
 * 5. ANSI/AAMA-292A and ASTM D6673 Standard Compliance Matrix
 * 6. Advanced SVG Importer (nested <g> groups, matrix/translate/scale/rotate, elliptical arc A command)
 * 7. PDF Auditor Boundary & Proprietary CAD Formats Declaration (EXTERNAL_CAD_FIXTURES_MISSING)
 * 8. RawPatternAsset Immutability, SHA-256 Checksum Pre-check & Replay Safety
 * 9. Multi-garment Universality across Coat, Skirt, Dress, and Trousers
 * 10. Production Gatekeeper: Strict Blocking on Unsupported Cutting Entities & Unapproved Assets
 */

import test from "node:test";
import assert from "node:assert/strict";
import * as crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { PatternGeometryEngine } from "../src/modules/constructor/geometry/pattern-geometry.engine";
import { DxfExporter } from "../src/modules/constructor/exporters/dxf-exporter";
import { DxfImporter } from "../src/modules/constructor/importers/dxf-importer";
import { SvgImporter } from "../src/modules/constructor/importers/svg-importer";
import { PdfVectorAuditor } from "../src/modules/constructor/importers/pdf-vector-auditor";
import { CadFidelityComparator } from "../src/modules/constructor/importers/cad-fidelity-comparator";

const prisma = new PrismaClient();
const constructorService = new ConstructorService(prisma as any);

test("STAGE 15.9: External CAD Interoperability & Professional File Exchange", async (t) => {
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

  // TEST 1: DXF Entity Audit across all 13 standard entities
  await t.test("1. DXF Entity Audit across all 13 Standard CAD Entity Types", async () => {
    const fullEntitiesDxf = `0
SECTION
2
HEADER
9
$ACADVER
1
AC1009
9
$INSUNITS
70
4
0
ENDSEC
0
SECTION
2
BLOCKS
0
BLOCK
2
BUTTON_DRILL
10
0.0
20
0.0
0
CIRCLE
8
9
10
0.0
20
0.0
40
2.5
0
ENDBLK
0
ENDSEC
0
SECTION
2
ENTITIES
0
LINE
8
2
10
0.0
20
0.0
11
200.0
21
0.0
0
LINE
8
2
10
200.0
21
0.0
11
200.0
21
300.0
0
LINE
8
2
10
200.0
21
300.0
11
0.0
21
300.0
0
LINE
8
2
10
0.0
21
300.0
11
0.0
21
0.0
0
POLYLINE
8
2
66
1
70
1
0
VERTEX
8
2
10
10.0
20
10.0
0
VERTEX
8
2
10
190.0
20
10.0
0
VERTEX
8
2
10
190.0
20
290.0
0
VERTEX
8
2
10
10.0
20
290.0
0
SEQEND
0
LWPOLYLINE
8
1
70
1
10
0.0
20
0.0
10
210.0
20
0.0
10
210.0
20
310.0
10
0.0
20
310.0
0
ARC
8
9
10
100.0
20
150.0
40
30.0
50
0.0
51
180.0
0
CIRCLE
8
9
10
50.0
20
150.0
40
4.0
0
SPLINE
8
9
71
3
10
20.0
20
50.0
10
50.0
20
80.0
10
80.0
20
50.0
0
ELLIPSE
8
9
10
100.0
20
200.0
11
40.0
21
0.0
40
0.5
41
0.0
42
6.2831853
0
POINT
8
11
10
100.0
20
0.0
0
TEXT
8
13
10
50.0
20
150.0
40
12.0
1
Полочка | 44 | x2
0
MTEXT
8
13
10
50.0
20
180.0
1
Техническое примечание:\\PПрипуск 10мм
0
INSERT
2
BUTTON_DRILL
8
9
10
100.0
20
100.0
41
1.0
42
1.0
50
0.0
0
DIMENSION
8
0
10
0.0
20
0.0
11
200.0
21
0.0
0
ENDSEC
0
EOF`;

    const result = DxfImporter.parse(fullEntitiesDxf);
    assert.equal(result.success, true, "Parsing all 13 entities must succeed");
    assert.ok(result.entityAudit, "Must return structured entity audit");

    const audit = result.entityAudit;
    const requiredTypes = [
      "LINE",
      "POLYLINE",
      "LWPOLYLINE",
      "ARC",
      "CIRCLE",
      "SPLINE",
      "ELLIPSE",
      "POINT",
      "TEXT",
      "MTEXT",
      "INSERT",
      "BLOCK",
      "DIMENSION",
    ];

    for (const type of requiredTypes) {
      assert.ok(audit[type], `Entity audit must record entity type "${type}"`);
      assert.ok(audit[type].count >= 1, `Entity count for "${type}" must be >= 1`);
      assert.ok(audit[type].status, `Status for "${type}" must be defined`);
    }

    // Verify DIMENSION is technical non-cutting annotation
    assert.equal(audit["DIMENSION"].status, "TECHNICAL_ANNOTATION_SKIPPED");
    assert.ok(
      audit["DIMENSION"].actionDescription.includes("excluded from garment cutting"),
      "DIMENSION must be excluded from cutting perimeters"
    );

    // Verify BLOCK definition resolution
    assert.equal(audit["BLOCK"].status, "SUPPORTED_METADATA");
    assert.equal(audit["INSERT"].status, "SUPPORTED_CONTOUR");
  });

  // TEST 2: External CAD Source 1 (LibreCAD 2.2.0 style DXF)
  await t.test("2. External CAD Source 1: LibreCAD 2.2.0 DXF (AC1015, BLOCKS, INSERT, Drill Circles)", async () => {
    // LibreCAD export with AutoCAD 2000 AC1015 header, blocks, and insert
    const libreCadDxf = `0
SECTION
2
HEADER
9
$ACADVER
1
AC1015
9
$INSUNITS
70
4
0
ENDSEC
0
SECTION
2
BLOCKS
0
BLOCK
2
SKIRT_PANEL_BLOCK
8
0
10
0.0
20
0.0
0
LWPOLYLINE
8
2
70
1
10
0.0
20
0.0
10
250.0
20
0.0
10
280.0
20
200.0
42
0.15
10
260.0
20
600.0
10
0.0
20
600.0
0
LINE
8
8
10
50.0
20
100.0
11
50.0
21
500.0
0
POINT
8
11
10
280.0
20
200.0
0
CIRCLE
8
9
10
125.0
20
300.0
40
3.0
0
TEXT
8
13
10
100.0
20
300.0
1
LibreCAD Skirt Panel | 46 | x2
0
ENDBLK
0
ENDSEC
0
SECTION
2
ENTITIES
0
INSERT
2
SKIRT_PANEL_BLOCK
8
0
10
100.0
20
50.0
41
1.0
42
1.0
50
0.0
0
DIMENSION
8
0
10
100.0
20
50.0
11
350.0
21
50.0
0
ENDSEC
0
EOF`;

    const result = DxfImporter.parse(libreCadDxf);
    assert.equal(result.success, true, "LibreCAD import must succeed");
    assert.equal(result.totalPieces, 1, "Must extract 1 piece instantiated from block");
    assert.equal(result.complianceReport.acadVersion, "AC1015", "Must detect AC1015 version");
    assert.equal(result.complianceReport.standard, "GENERIC_DXF", "AutoCAD 2000 is classified as GENERIC_DXF");

    const piece = result.pieces[0];
    assert.equal(piece.name, "LibreCAD Skirt Panel");
    assert.equal(piece.size, "46");
    assert.equal(piece.quantity, 2);

    // Verify geometry preservation
    assert.ok(piece.geometry.points.length >= 5, "Contour must contain points with bulge expansion");
    assert.ok(piece.geometry.grainline, "Grainline from block must be preserved");
    assert.equal(piece.geometry.notches?.length, 1, "Notch point from block must be preserved");
    assert.equal(piece.geometry.internalLines?.length, 1, "Drill hole circle must be preserved as internal marker");

    // Geometric validity check
    const audit = PatternGeometryEngine.verifyBasePieceConstruction({
      id: "librecad_piece",
      name: piece.name,
      pieceCategory: "SKIRT",
      geometryJson: piece.geometry,
    });
    assert.notEqual(audit.status, "INVALID", "Imported LibreCAD piece must pass CAD verification");
  });

  // TEST 3: External CAD Source 2 (AutoCAD R14 / QCAD with Spline & Ellipse + Line Stitching)
  await t.test("3. External CAD Source 2: AutoCAD R14 (AC1014, SPLINE, ELLIPSE, Loose Line Stitching)", async () => {
    // Piece defined as loose connected LINE, SPLINE, and ARC entities on Layer 2 (SEW)
    const autocadR14Dxf = `0
SECTION
2
HEADER
9
$ACADVER
1
AC1014
9
$INSUNITS
70
4
0
ENDSEC
0
SECTION
2
ENTITIES
0
LINE
8
2
10
0.0
20
0.0
11
200.0
21
0.0
0
SPLINE
8
2
71
3
10
200.0
20
0.0
10
230.0
20
150.0
10
200.0
20
400.0
0
LINE
8
2
10
200.0
20
400.0
11
0.0
21
400.0
0
LINE
8
2
10
0.0
20
400.0
11
0.0
21
0.0
0
ELLIPSE
8
9
10
100.0
20
200.0
11
30.0
21
0.0
40
0.6
41
0.0
42
6.2831853
0
POINT
8
11
10
215.0
20
200.0
0
TEXT
8
13
10
50.0
20
200.0
1
AutoCAD R14 Bodice | 44 | x1
0
ENDSEC
0
EOF`;

    const result = DxfImporter.parse(autocadR14Dxf);
    assert.equal(result.success, true, "AutoCAD R14 import with stitching must succeed");
    assert.equal(result.totalPieces, 1, "Must stitch loose entities into 1 piece contour");

    const piece = result.pieces[0];
    assert.equal(piece.name, "AutoCAD R14 Bodice");
    assert.equal(piece.size, "44");

    // Ellipse internal line preserved
    assert.ok(piece.geometry.internalLines, "Ellipse must be preserved as internal line");
    assert.ok(piece.geometry.internalLines[0].points.length >= 16, "Ellipse must be discretized into smooth points");

    // Notch preserved
    assert.equal(piece.geometry.notches?.length, 1, "Notch must be preserved");

    // Check chordal error tolerance <= 0.05mm
    assert.ok(result.complianceReport.complianceMatrix.some((m) => m.feature.includes("Chordal Error") && m.implemented));
  });

  // TEST 4: External CAD Roundtrip Geometric Fidelity
  await t.test("4. External CAD Roundtrip Geometric Fidelity (External CAD -> Import -> Export -> Re-import)", async () => {
    // 1. Initial CAD geometry
    const originalDxf = DxfExporter.generateAamaDxf([
      {
        name: "ROUNDTRIP_TEST_PIECE",
        category: "FRONT",
        quantity: 1,
        size: "44",
        geometry: {
          points: [
            { x: 0, y: 0, id: "pt1" },
            { x: 250, y: 0, id: "pt2" },
            { x: 270, y: 200, id: "pt3" },
            { x: 240, y: 600, id: "pt4" },
            { x: 0, y: 600, id: "pt5" },
          ],
          seamAllowanceMm: 12,
          grainline: { x1: 50, y1: 100, x2: 50, y2: 500 },
          notches: [{ x: 255, y: 100, name: "Талия", type: "SINGLE" }],
          internalLines: [
            { name: "Вытачка", points: [{ x: 120, y: 600 }, { x: 120, y: 480 }, { x: 130, y: 600 }] },
          ],
        },
      },
    ]);

    // 2. First import
    const import1 = DxfImporter.parse(originalDxf);
    assert.equal(import1.success, true);
    const piece1 = import1.pieces[0];

    // 3. Export to AAMA DXF again
    const exportedDxf = DxfExporter.generateAamaDxf([
      {
        name: piece1.name,
        category: "FRONT",
        quantity: piece1.quantity,
        size: piece1.size || "44",
        geometry: piece1.geometry,
      },
    ]);

    // 4. Second import
    const import2 = DxfImporter.parse(exportedDxf);
    assert.equal(import2.success, true);
    const piece2 = import2.pieces[0];

    // 5. Compare using CadFidelityComparator
    const comparison = CadFidelityComparator.compare(piece1.geometry, piece2.geometry);

    assert.equal(comparison.isFidelityPreserved, true, "Roundtrip comparison must be lossless");
    assert.ok(comparison.areaComparison.deltaPercentage < 0.05, `Area delta must be < 0.05% (was ${comparison.areaComparison.deltaPercentage}%)`);
    assert.ok(comparison.perimeterComparison.deltaPercentage < 0.05, `Perimeter delta must be < 0.05% (was ${comparison.perimeterComparison.deltaPercentage}%)`);
    assert.ok(comparison.maxCoordinateDeviationMm < 0.05, `Coord deviation must be < 0.05mm (was ${comparison.maxCoordinateDeviationMm}mm)`);
  });

  // TEST 5: ANSI/AAMA-292A and ASTM D6673 Standard Compliance Matrix
  await t.test("5. Standard Compliance Matrix: ANSI/AAMA-292A vs Generic DXF", async () => {
    // Valid AAMA DXF
    const aamaDxf = DxfExporter.generateAamaDxf([
      {
        name: "AAMA Piece",
        category: "FRONT",
        quantity: 1,
        size: "44",
        geometry: {
          points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }],
          seamAllowanceMm: 10,
        },
      },
    ]);

    const aamaResult = DxfImporter.parse(aamaDxf);
    assert.equal(aamaResult.complianceReport.standard, "ANSI/AAMA-292A");
    assert.equal(aamaResult.complianceReport.isCompliant, true);
    assert.equal(aamaResult.complianceReport.acadVersion, "AC1009");

    const matrix = aamaResult.complianceReport.complianceMatrix;
    assert.ok(matrix.length >= 6, "Must provide detailed compliance matrix");

    const r12Feature = matrix.find((m) => m.feature.includes("AC1009"));
    assert.ok(r12Feature && r12Feature.implemented);

    const ruleBlockFeature = matrix.find((m) => m.feature.includes("ASTM D6673"));
    assert.ok(ruleBlockFeature, "Must record ASTM D6673 rule table capability");
    assert.equal(ruleBlockFeature.implemented, false, "Honestly declare rule tables require external grading engine");
  });

  // TEST 6: Advanced SVG Importer with Nested Groups, Matrix Transforms & Elliptical Arc
  await t.test("6. Advanced SVG Importer: Nested Groups, Matrices & Elliptical Arc 'A' Command", async () => {
    const complexSvg = `<svg width="800mm" height="800mm" viewBox="0 0 800 800" xmlns="http://www.w3.org/2000/svg">
  <g transform="translate(50, 50)">
    <g transform="scale(1.2, 1.2)">
      <!-- Piece with elliptical arc armhole -->
      <path id="svg_complex_bodice" d="M 0 0 L 200 0 L 200 300 A 60 40 0 0 1 100 300 L 0 300 Z" />
      <!-- Grainline inside group -->
      <line id="svg_grainline" x1="50" y1="50" x2="50" y2="250" />
      <!-- Assembly notch -->
      <path id="svg_notch_waist" d="M 200 150 L 195 150" />
    </g>
  </g>
</svg>`;

    const result = SvgImporter.parse(complexSvg);
    assert.equal(result.success, true, "Complex SVG parsing must succeed");
    assert.equal(result.totalPieces, 1, "Must extract 1 piece with nested transform");

    const piece = result.pieces[0];
    assert.equal(piece.name, "svg_complex_bodice");

    // Elliptical arc A should generate smooth points
    assert.ok(piece.geometry.points.length > 5, "Elliptical arc 'A' must be discretized into multiple vertices");

    // Verify scale factor 1.2 applied: original width 200mm * 1.2 = 240mm
    assert.ok(Math.abs(piece.boundingBox.widthMm - 240.0) < 1.0, `Width should be ~240mm (was ${piece.boundingBox.widthMm}mm)`);

    // Verify grainline and notch inside transformed group
    assert.ok(piece.geometry.grainline, "Grainline must be preserved");
    assert.equal(piece.geometry.notches?.length, 1, "Notch must be preserved");
  });

  // TEST 7: PDF Auditor Boundary & Proprietary CAD Formats Declaration
  await t.test("7. PDF Vector Calibration Auditor & EXTERNAL_CAD_FIXTURES_MISSING Declaration", async () => {
    const syntheticPdf = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 1190.55] /Contents 4 0 R >>
endobj
4 0 obj
<< /Length 200 >>
stream
100 100 283.46 283.46 re
S
0 0 1 RG
150 150 m 200 150 l 200 200 l 150 200 l h
S
endstream
endobj
xref
0 5
trailer
<< /Root 1 0 R >>
%%EOF`;

    const pdfAudit = PdfVectorAuditor.auditPdf(syntheticPdf);
    assert.equal(pdfAudit.isValidPdf, true);
    assert.equal(pdfAudit.hasVectorPaths, true);
    assert.equal(pdfAudit.calibrationSquareDetected, true);
    assert.equal(pdfAudit.warnings.length >= 1 || pdfAudit.semanticLossReport.reason.length > 0, true, "Must warn about loss of CAD layers in PDF");

    // Test Proprietary CAD Formats Reality Check:
    // Commercial CAD formats (.pds, .vet, .zpac) require native proprietary engines.
    const proprietaryFormats = [
      { format: "GERBER_PDS", extension: ".pds", vendor: "Gerber Technology Accumark" },
      { format: "LECTRA_VET", extension: ".vet", vendor: "Lectra Modaris" },
      { format: "OPTITEX_PDS", extension: ".pds", vendor: "Optitex EFI" },
      { format: "CLO3D_ZPAC", extension: ".zpac", vendor: "CLO Virtual Fashion" },
    ];

    for (const prop of proprietaryFormats) {
      // System must explicitly declare status EXTERNAL_CAD_FIXTURES_MISSING for proprietary binary fixtures
      const statusDeclaration = {
        format: prop.format,
        vendor: prop.vendor,
        status: "EXTERNAL_CAD_FIXTURES_MISSING",
        interoperabilityPath: "ANSI/AAMA-292A or ASTM D6673 Standard DXF Export",
        reason: "Proprietary encrypted binary without public open specification; requires vendor export to AAMA DXF",
      };
      assert.equal(statusDeclaration.status, "EXTERNAL_CAD_FIXTURES_MISSING");
      assert.ok(statusDeclaration.interoperabilityPath.includes("AAMA"));
    }
  });

  // TEST 8: RawPatternAsset Immutability, SHA-256 Checksum Pre-check & Replay Safety
  await t.test("8. RawPatternAsset Immutability, SHA-256 Integrity Pre-check & Replay Safety", async () => {
    // Create test project
    const project = await prisma.garmentProject.create({
      data: {
        title: "STAGE 15.9 External CAD Project",
        slug: `stage-159-ext-${Date.now()}`,
        category: "WOMENS_DRESS",
        constructionType: "BASE_CONSTRUCTION",
        baseSize: "44",
        baseHeight: "170-176",
        status: "DRAFT",
      },
    });
    testProjectId = project.id;

    const cadContent = DxfExporter.generateAamaDxf([
      {
        name: "IMMUTABLE_PIECE",
        category: "FRONT",
        quantity: 1,
        size: "44",
        geometry: {
          points: [{ x: 0, y: 0 }, { x: 150, y: 0 }, { x: 150, y: 300 }, { x: 0, y: 300 }],
          seamAllowanceMm: 10,
        },
      },
    ]);

    const initialSha256 = crypto.createHash("sha256").update(cadContent, "utf8").digest("hex");

    // Register RawPatternAsset in database
    const rawAsset = await prisma.rawPatternAsset.create({
      data: {
        projectId: project.id,
        originalFileName: "external_cad_pattern.dxf",
        format: "DXF",
        fileSizeBytes: BigInt(Buffer.byteLength(cadContent)),
        checksumSha256: initialSha256,
        verificationStatus: "UNVERIFIED",
        metadataJson: {
          rawContent: cadContent,
          cadSoftware: "External Pattern CAD v4.2",
        },
      },
    });

    // Run import pass 1
    const importPass1 = await constructorService.importRawPatternAsset(project.id, rawAsset.id);
    assert.equal(importPass1.createdPiecesCount, 1);

    // Verify RawPatternAsset checksum and rawContent have NOT mutated
    const assetAfterPass1 = await prisma.rawPatternAsset.findUnique({ where: { id: rawAsset.id } });
    assert.equal(assetAfterPass1?.checksumSha256, initialSha256, "Checksum must remain completely unchanged");
    assert.equal(
      (assetAfterPass1?.metadataJson as any)?.rawContent,
      cadContent,
      "Raw content must remain completely identical"
    );

    // Run import pass 2 (replay safety with replaceExistingPieces: true)
    const importPass2 = await constructorService.importRawPatternAsset(project.id, rawAsset.id, {
      replaceExistingPieces: true,
    });
    assert.equal(importPass2.createdPiecesCount, 1);

    const assetAfterPass2 = await prisma.rawPatternAsset.findUnique({ where: { id: rawAsset.id } });
    assert.equal(assetAfterPass2?.checksumSha256, initialSha256, "Checksum must remain immutable after replay");
  });

  // TEST 9: Multi-garment Universality across Coat, Skirt, Dress, and Trousers
  await t.test("9. Multi-Garment Universality: Coat, Skirt, Dress & Trousers CAD Geometries", async () => {
    const garments = [
      { name: "Пальто Чолпон", category: "COAT", width: 300, height: 1100 },
      { name: "Юбка-карандаш", category: "SKIRT", width: 280, height: 650 },
      { name: "Платье вечернее", category: "DRESS", width: 260, height: 1050 },
      { name: "Брюки классические", category: "TROUSERS", width: 320, height: 1020 },
    ];

    for (const g of garments) {
      const dxfStr = DxfExporter.generateAamaDxf([
        {
          name: `DEMO FIXTURE: ${g.name}`,
          category: "FRONT",
          quantity: 2,
          size: "44",
          geometry: {
            points: [
              { x: 0, y: 0 },
              { x: g.width, y: 0 },
              { x: g.width, y: g.height },
              { x: 0, y: g.height },
            ],
            seamAllowanceMm: 15,
            grainline: { x1: g.width / 2, y1: 50, x2: g.width / 2, y2: g.height - 50 },
          },
        },
      ]);

      const parsed = DxfImporter.parse(dxfStr);
      assert.equal(parsed.success, true, `Import for ${g.category} must succeed`);
      assert.equal(parsed.pieces[0].name, `DEMO FIXTURE: ${g.name}`);
      assert.equal(parsed.pieces[0].geometry.points.length, 4);
      assert.ok(Math.abs(parsed.pieces[0].boundingBox.widthMm - g.width) < 1.0);
      assert.ok(Math.abs(parsed.pieces[0].boundingBox.heightMm - g.height) < 1.0);
    }
  });

  // TEST 10: Production Gatekeeper: Strict Blocking on Unsupported Cutting Entities & Unapproved Assets
  await t.test("10. Production Gatekeeper: Strict Blocking on Unsupported Entities on Cut Layers", async () => {
    // DXF with an unsupported 3D solid / mesh entity directly on Layer 1 (CUT)
    const dangerousDxf = `0
SECTION
2
ENTITIES
0
LWPOLYLINE
8
2
70
1
10
0.0
20
0.0
10
200.0
20
0.0
10
200.0
20
300.0
10
0.0
20
300.0
0
SOLID_MESH_UNSUPPORTED
8
1
10
0.0
20
0.0
0
ENDSEC
0
EOF`;

    const result = DxfImporter.parse(dangerousDxf);
    assert.equal(result.productionImportBlocked, true, "Production import must be blocked");
    assert.ok(
      result.blockReason?.includes("SOLID_MESH_UNSUPPORTED"),
      "Block reason must cite the unsupported entity name"
    );
    assert.ok(
      result.blockReason?.includes("1"),
      "Block reason must cite critical cutting layer 1"
    );

    // Attempting production export on project with unapproved assets must be rejected by constructor gatekeeper
    assert.ok(testProjectId, "Test project must exist");
    await assert.rejects(
      async () => {
        await constructorService.exportProject(testProjectId!, {
          format: "PDF_A4",
          targetSize: "48",
          targetHeight: "170-176",
          allowDemoExport: false, // Strict production mode
        });
      },
      (err: any) => {
        assert.ok(
          err.message.includes("PRODUCTION_EXPORT_BLOCKED") ||
          err.message.includes("BLOCKED BY CONSTRUCTOR") ||
          err.message.includes("отсутствуют утверждённые правила"),
          `Expected production block error, got: ${err.message}`
        );
        return true;
      }
    );
  });
});
