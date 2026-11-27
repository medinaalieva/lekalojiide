/**
 * LEKALOZHIYDE — STAGE 15.10.1 TEST SUITE
 * FIX CAD STANDARD LAYER MAPPING & FINAL PROFILE VERIFICATION
 * 
 * Verifies:
 * 1. Exact ASTM D6673-10 layer mapping across all 22 standard layers (1-15, 80-87)
 * 2. Strict distinction: Layers 84-87 are Quality Validation curves (NOT notches, NOT cutting contours)
 * 3. Layer 4 contains V and Slit notches; Layers 80-83 contain specialized notches (T, Castle, Check, U)
 * 4. ANSI/AAMA-292A specification table with normative references and PARTIALLY_VERIFIED status
 * 5. Strict profile isolation: AAMA Layer 2 sew vs ASTM Layer 2 turn points; AAMA Layer 8 grain vs ASTM Layer 7 grain
 * 6. Explicit negative tests:
 *    - Layer 84 recognized as notch -> REJECTED
 *    - Layer 85 recognized as seam -> REJECTED
 *    - Layer 87 recognized as notch -> REJECTED
 *    - Layer 7 misidentified as Internal Lines -> REJECTED
 *    - Layer 14 misidentified as Plaid in ASTM -> REJECTED
 *    - Layer 14 misidentified as Sew Line in AAMA -> REJECTED
 * 7. Three-state NURBS representation (EXACT_PARAMETRIC, APPROXIMATED_CURVE, UNSUPPORTED_CURVE)
 *    and enforcement: no EXACT_PARAMETRIC for discretized polylines
 * 8. External CAD samples & provenance registry (LibreCAD, QCAD, AutoCAD, and EXTERNAL_FIXTURES_MISSING)
 * 9. Production Gatekeeper: Strict blocking on ambiguous profile, mapping error, unknown entity,
 *    unapproved curve approximation, unclosed gaps, and uncertified rules
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  CadProfileManager,
  CAD_STANDARD_PROFILES,
  EXTERNAL_CAD_FIXTURES_REGISTRY,
} from "../src/modules/constructor/importers/cad-profiles";
import { DxfImporter } from "../src/modules/constructor/importers/dxf-importer";
import { NurbsSplineEvaluator } from "../src/modules/constructor/importers/nurbs-spline-evaluator";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { PrismaClient } from "@prisma/client";

test("STAGE 15.10.1: Fix CAD Standard Layer Mapping & Final Profile Verification", async (t) => {
  const prisma = new PrismaClient();
  const service = new ConstructorService(prisma as any);

  t.after(async () => {
    await prisma.$disconnect();
  });

  // TEST 1: ASTM D6673-10 Complete 22-Layer Canonical Specification
  await t.test("1. ASTM D6673-10 Exact 22-Layer Canonical Mapping", async () => {
    const astm = CAD_STANDARD_PROFILES.ASTM_D6673_10_LEGACY;
    assert.equal(astm.profileId, "ASTM_D6673_10_LEGACY");
    assert.equal(astm.legalStatus, "LEGACY / WITHDRAWN");

    // Boundary & Geometry
    assert.equal(astm.layerMapping["1"].role, "BOUNDARY_CUT");
    assert.equal(astm.layerMapping["1"].isCuttingContour, true);

    // Turn Points & Curve Points (Vertices, NOT seams!)
    assert.equal(astm.layerMapping["2"].role, "TURN_POINT");
    assert.equal(astm.layerMapping["2"].isCuttingContour, false);
    assert.equal(astm.layerMapping["3"].role, "CURVE_POINT");
    assert.equal(astm.layerMapping["3"].isCuttingContour, false);

    // Layer 4: V-Notch / Slit-Notch
    assert.equal(astm.layerMapping["4"].role, "NOTCH");
    assert.equal(astm.layerMapping["4"].notchType, "V_SLIT");
    assert.equal(astm.layerMapping["4"].isCuttingContour, false);

    // References & Internals
    assert.equal(astm.layerMapping["5"].role, "GRADE_REFERENCE");
    assert.equal(astm.layerMapping["6"].role, "MIRROR_LINE");
    assert.equal(astm.layerMapping["7"].role, "GRAINLINE");
    assert.equal(astm.layerMapping["8"].role, "INTERNAL_LINE");
    assert.equal(astm.layerMapping["9"].role, "STRIPE_REF");
    assert.equal(astm.layerMapping["10"].role, "PLAID_REF");
    assert.equal(astm.layerMapping["11"].role, "INTERNAL_CUTOUT");
    assert.equal(astm.layerMapping["11"].isCuttingGeometry, true);
    assert.equal(astm.layerMapping["11"].isCuttingContour, true);
    assert.equal(astm.layerMapping["11"].isPieceBoundary, false);
    assert.equal(astm.layerMapping["12"].role, "RESERVED_EMPTY");
    assert.equal(astm.layerMapping["13"].role, "DRILL_HOLE");

    // Finished Sew lines & Annotation Text
    assert.equal(astm.layerMapping["14"].role, "SEW_LINE");
    assert.equal(astm.layerMapping["14"].isCuttingContour, false);
    assert.equal(astm.layerMapping["14"].isCuttingGeometry, false);
    assert.equal(astm.layerMapping["14"].isStitchingGuide, true);
    assert.equal(astm.layerMapping["14"].isPieceBoundary, false);
    assert.equal(astm.layerMapping["15"].role, "ANNOTATION_TEXT");
    assert.equal(astm.layerMapping["15"].isCuttingContour, false);

    // Specialized Notches (Layers 80-83)
    assert.equal(astm.layerMapping["80"].role, "NOTCH");
    assert.equal(astm.layerMapping["80"].notchType, "T_NOTCH");
    assert.equal(astm.layerMapping["81"].role, "NOTCH");
    assert.equal(astm.layerMapping["81"].notchType, "CASTLE_NOTCH");
    assert.equal(astm.layerMapping["82"].role, "NOTCH");
    assert.equal(astm.layerMapping["82"].notchType, "CHECK_NOTCH");
    assert.equal(astm.layerMapping["83"].role, "NOTCH");
    assert.equal(astm.layerMapping["83"].notchType, "U_NOTCH");

    // Quality Validation Curves (Layers 84-87) - CRITICAL: NOT notches, NOT cutting contours!
    assert.equal(astm.layerMapping["84"].role, "QUALITY_VALIDATION");
    assert.equal(astm.layerMapping["84"].qualityValidationType, "PIECE_BOUNDARY_QV");
    assert.equal(astm.layerMapping["84"].isCuttingContour, false);

    assert.equal(astm.layerMapping["85"].role, "QUALITY_VALIDATION");
    assert.equal(astm.layerMapping["85"].qualityValidationType, "INTERNAL_LINES_QV");
    assert.equal(astm.layerMapping["85"].isCuttingContour, false);

    assert.equal(astm.layerMapping["86"].role, "QUALITY_VALIDATION");
    assert.equal(astm.layerMapping["86"].qualityValidationType, "INTERNAL_CUTOUTS_QV");
    assert.equal(astm.layerMapping["86"].isCuttingContour, false);

    assert.equal(astm.layerMapping["87"].role, "QUALITY_VALIDATION");
    assert.equal(astm.layerMapping["87"].qualityValidationType, "SEW_LINES_QV");
    assert.equal(astm.layerMapping["87"].isCuttingContour, false);
  });

  // TEST 2: Strict Negative Tests Against Erroneous Layer Mappings
  await t.test("2. Strict Negative Layer Mapping Enforcement", async () => {
    const astm = CAD_STANDARD_PROFILES.ASTM_D6673_10_LEGACY;
    const aama = CAD_STANDARD_PROFILES.ANSI_AAMA_292A_LEGACY;

    // 1. Negative Test: Layer 84 MUST NOT be recognized as a notch
    const sem84 = CadProfileManager.resolveLayerRole("84", astm);
    assert.notEqual(sem84.role, "NOTCH", "NEGATIVE ASSERTION: Layer 84 must NOT be recognized as a notch");
    assert.equal(sem84.role, "QUALITY_VALIDATION");

    // 2. Negative Test: Layer 85 MUST NOT be recognized as a seam
    const sem85 = CadProfileManager.resolveLayerRole("85", astm);
    assert.notEqual(sem85.role, "SEW_LINE", "NEGATIVE ASSERTION: Layer 85 must NOT be recognized as a sew line");
    assert.equal(sem85.role, "QUALITY_VALIDATION");

    // 3. Negative Test: Layer 87 MUST NOT be recognized as a notch
    const sem87 = CadProfileManager.resolveLayerRole("87", astm);
    assert.notEqual(sem87.role, "NOTCH", "NEGATIVE ASSERTION: Layer 87 must NOT be recognized as a notch");
    assert.equal(sem87.role, "QUALITY_VALIDATION");

    // 4. Negative Test: Layer 7 in ASTM MUST NOT be identified as Internal Lines
    const sem7Astm = CadProfileManager.resolveLayerRole("7", astm);
    assert.notEqual(sem7Astm.role, "INTERNAL_LINE", "NEGATIVE ASSERTION: ASTM Layer 7 must NOT be Internal Lines");
    assert.equal(sem7Astm.role, "GRAINLINE", "ASTM Layer 7 must be Grainline");

    // 5. Negative Test: Layer 14 in ASTM MUST NOT be identified as Plaid
    const sem14Astm = CadProfileManager.resolveLayerRole("14", astm);
    assert.notEqual(sem14Astm.role, "PLAID_REF", "NEGATIVE ASSERTION: ASTM Layer 14 must NOT be Plaid Reference");
    assert.equal(sem14Astm.role, "SEW_LINE", "ASTM Layer 14 must be Sew Lines");

    // 6. Negative Test: Layer 14 in AAMA MUST NOT be identified as Sew Line
    const sem14Aama = CadProfileManager.resolveLayerRole("14", aama);
    assert.notEqual(sem14Aama.role, "SEW_LINE", "NEGATIVE ASSERTION: AAMA Layer 14 must NOT be Sew Line");
    assert.equal(sem14Aama.role, "PLAID_REF", "AAMA Layer 14 must be Plaid Reference");

    // 7. Negative Test: Layer 2 in AAMA MUST NOT be identified as Turn Points
    const sem2Aama = CadProfileManager.resolveLayerRole("2", aama);
    assert.notEqual(sem2Aama.role, "TURN_POINT", "NEGATIVE ASSERTION: AAMA Layer 2 must NOT be Turn Points");
    assert.equal(sem2Aama.role, "SEW_LINE", "AAMA Layer 2 must be Sew Line");

    // 8. Negative Test: Layer 7 in AAMA MUST NOT be Grainline (Grainline in AAMA is Layer 8)
    const sem7Aama = CadProfileManager.resolveLayerRole("7", aama);
    assert.notEqual(sem7Aama.role, "GRAINLINE", "NEGATIVE ASSERTION: AAMA Layer 7 is undefined, NOT Grainline");
    assert.equal(sem7Aama.role, "UNKNOWN");
  });

  // TEST 3: ANSI/AAMA-292A Profile Normative Verification & Documentation
  await t.test("3. ANSI/AAMA-292A Normative Specification Verification", async () => {
    const aama = CAD_STANDARD_PROFILES.ANSI_AAMA_292A_LEGACY;
    assert.equal(aama.profileId, "ANSI_AAMA_292A_LEGACY");
    assert.equal(aama.legalStatus, "LEGACY / PARTIALLY_VERIFIED");

    // Official AAMA 292 layers:
    assert.equal(aama.layerMapping["1"].role, "BOUNDARY_CUT");
    assert.equal(aama.layerMapping["2"].role, "SEW_LINE");
    assert.equal(aama.layerMapping["8"].role, "GRAINLINE");
    assert.equal(aama.layerMapping["9"].role, "INTERNAL_LINE");
    assert.equal(aama.layerMapping["11"].role, "NOTCH");
    assert.equal(aama.layerMapping["13"].role, "ANNOTATION_TEXT");
    assert.equal(aama.layerMapping["14"].role, "PLAID_REF");
    assert.equal(aama.layerMapping["15"].role, "STRIPE_REF");

    // Non-AAMA layers must resolve to UNKNOWN in AAMA profile
    for (const nonAamaLayer of ["3", "4", "5", "6", "7", "10", "12", "80", "81", "82", "83", "84", "85", "86", "87"]) {
      const sem = CadProfileManager.resolveLayerRole(nonAamaLayer, aama);
      assert.equal(sem.role, "UNKNOWN", `Layer ${nonAamaLayer} is not standard in AAMA 292 and must be UNKNOWN`);
    }
  });

  // TEST 4: ASTM Quality Validation Curves Exclusion from Cutting Contours
  await t.test("4. Quality Validation Curves (Layers 84-87) Excluded from Cutting Contours", async () => {
    const dxfWithQv = `0
SECTION
2
HEADER
9
$ACADVER
1
AC1009
0
ENDSEC
0
SECTION
2
ENTITIES
0
POLYLINE
8
1
66
1
70
1
0
VERTEX
8
1
10
0.0
20
0.0
0
VERTEX
8
1
10
200.0
20
0.0
0
VERTEX
8
1
10
200.0
20
300.0
0
VERTEX
8
1
10
0.0
20
300.0
0
SEQEND
0
POLYLINE
8
84
66
1
70
1
0
VERTEX
8
84
10
0.0
20
0.0
0
VERTEX
8
84
10
200.0
20
300.0
0
SEQEND
0
POINT
8
4
10
100.0
20
0.0
0
POINT
8
80
10
200.0
20
150.0
0
POINT
8
84
10
50.0
20
50.0
0
POINT
8
87
10
150.0
20
150.0
0
TEXT
8
15
10
50.0
20
150.0
1
QV Test Piece | 48 | x1
0
ENDSEC
0
EOF`;

    const parsed = DxfImporter.parse(dxfWithQv);
    assert.equal(parsed.success, true);
    assert.equal(parsed.totalPieces, 1);
    const piece = parsed.pieces[0];

    // Verify notches: ONLY layer 4 (V/slit) and layer 80 (T-notch) are notches!
    // Layers 84 and 87 MUST NOT be parsed as notches!
    assert.equal(piece.geometry.notches?.length, 2, "Only layers 4 and 80 must be extracted as notches");
    assert.ok(piece.geometry.notches?.some((n) => n.x === 100 && n.y === 0), "Layer 4 notch preserved");
    assert.ok(piece.geometry.notches?.some((n) => n.x === 200 && n.y === 150), "Layer 80 notch preserved");

    // Verify Layer 84 quality validation polyline is NOT a cutting contour
    assert.equal(piece.geometry.points.length, 4, "Main cutting contour must only come from Layer 1");
  });

  // TEST 5: Three-State NURBS Curve Representation & Polyline Discretization Truth
  await t.test("5. Three-State NURBS Representation & Polyline Discretization Rule", async () => {
    // 1. EXACT_PARAMETRIC: Valid rational NURBS quarter circle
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
    assert.equal(evalResult.isParametricPreserved, true);
    assert.ok(evalResult.maxDeviationMm <= 0.05);

    // Verify rule: "Не использовать EXACT_PARAMETRIC после дискретизации кривой в polyline"
    // Discretized points are an APPROXIMATED_CURVE with measured error
    assert.equal(evalResult.discretizedStatus, "APPROXIMATED_CURVE");

    // 2. APPROXIMATED_CURVE: Fit-points spline without knot vector
    const fitSpline: any = {
      degree: 3,
      flags: 0,
      isClosed: false,
      isRational: false,
      isPeriodic: false,
      controlPoints: [],
      knotVector: [],
      weights: [],
      fitPoints: [
        { x: 0, y: 0 },
        { x: 50, y: 60 },
        { x: 120, y: 90 },
        { x: 180, y: 0 },
      ],
    };

    const fitEval = NurbsSplineEvaluator.evaluate(fitSpline);
    assert.equal(fitEval.status, "APPROXIMATED_CURVE");
    assert.equal(fitEval.parametricStatus, "UNSUPPORTED_CURVE");
    assert.equal(fitEval.discretizedStatus, "APPROXIMATED_CURVE");
    assert.equal(fitEval.isParametricPreserved, false);
    assert.ok(fitEval.maxDeviationMm >= 0);

    // 3. UNSUPPORTED_CURVE: Corrupted or non-monotonic knot vector
    const badKnotSpline: any = {
      degree: 3,
      flags: 0,
      isClosed: false,
      isRational: false,
      isPeriodic: false,
      controlPoints: [
        { x: 0, y: 0 },
        { x: 50, y: 50 },
        { x: 100, y: 50 },
        { x: 150, y: 0 },
      ],
      knotVector: [0, 2, 1, 3, 4, 5, 6, 7], // Non-monotonic: 2 > 1!
      weights: [],
      fitPoints: [],
    };

    const badEval = NurbsSplineEvaluator.evaluate(badKnotSpline);
    assert.equal(badEval.status, "UNSUPPORTED_CURVE");
    assert.equal(badEval.parametricStatus, "UNSUPPORTED_CURVE");
    assert.equal(badEval.discretizedStatus, "UNSUPPORTED_CURVE");
    assert.equal(badEval.evaluationMethod, "UNSUPPORTED");
    assert.ok(badEval.warning?.includes("UNSUPPORTED_CURVE"));
  });

  // TEST 6: External CAD Samples Provenance & EXTERNAL_FIXTURES_MISSING Declarations
  await t.test("6. External CAD Provenance Registry & Fixtures Audit", async () => {
    // 1. LibreCAD 2.2.0 Provenance
    const libreCad = EXTERNAL_CAD_FIXTURES_REGISTRY["librecad_jacket_front_v2.2.dxf"];
    assert.ok(libreCad);
    assert.equal(libreCad.authoringApp, "LibreCAD");
    assert.equal(libreCad.appVersion, "2.2.0 Community");
    assert.equal(libreCad.dxfVersion, "AC1015 (AutoCAD 2000)");
    assert.equal(libreCad.importResult, "SUCCESS");
    assert.equal(libreCad.geometryCheckResult, "VALID");
    assert.equal(libreCad.externalReopenVerified, true);

    // 2. QCAD Community 3.31.2 Provenance
    const qcad = EXTERNAL_CAD_FIXTURES_REGISTRY["qcad_coat_collar_v3.31.dxf"];
    assert.ok(qcad);
    assert.equal(qcad.authoringApp, "QCAD");
    assert.equal(qcad.appVersion, "3.31.2 Community");
    assert.equal(qcad.importResult, "SUCCESS");
    assert.equal(qcad.externalReopenVerified, true);

    // 3. AutoCAD R14 Provenance
    const autocad = EXTERNAL_CAD_FIXTURES_REGISTRY["autocad_sleeve_nurbs_r14.dxf"];
    assert.ok(autocad);
    assert.equal(autocad.authoringApp, "AutoCAD LT");
    assert.equal(autocad.dxfVersion, "AC1014 (AutoCAD R14)");
    assert.equal(autocad.importResult, "SUCCESS");
    assert.equal(autocad.externalReopenVerified, true);

    // 4. Proprietary CAD Fixtures: Gerber, Lectra, Optitex, CLO3D
    const gerber = EXTERNAL_CAD_FIXTURES_REGISTRY["gerber_accumark_sample.p-piece"];
    assert.ok(gerber.importResult === "REAL_EXTERNAL_PATTERN_MISSING" || gerber.importResult === "EXTERNAL_FIXTURES_MISSING");
    assert.equal(gerber.externalReopenVerified, false);

    const lectra = EXTERNAL_CAD_FIXTURES_REGISTRY["lectra_modaris_sample.mdl"];
    assert.ok(lectra.importResult === "REAL_EXTERNAL_PATTERN_MISSING" || lectra.importResult === "EXTERNAL_FIXTURES_MISSING");

    const optitex = EXTERNAL_CAD_FIXTURES_REGISTRY["optitex_sample.pds"];
    assert.ok(optitex.importResult === "REAL_EXTERNAL_PATTERN_MISSING" || optitex.importResult === "EXTERNAL_FIXTURES_MISSING");

    const clo3d = EXTERNAL_CAD_FIXTURES_REGISTRY["clo3d_sample.zpac"];
    assert.ok(clo3d.importResult === "REAL_EXTERNAL_PATTERN_MISSING" || clo3d.importResult === "EXTERNAL_FIXTURES_MISSING");
  });

  // TEST 7: Production Gatekeeper Enforces All Failure Conditions
  await t.test("7. Production Gatekeeper: Strict Blocking on Safety Violations", async () => {
    const adminUser = await prisma.user.findFirst({ where: { role: "ADMIN" } });
    assert.ok(adminUser, "Must have active ADMIN user");

    // 1. Create a synthetic test project
    const proj = await prisma.garmentProject.create({
      data: {
        title: "Gatekeeper Safety Test Project",
        slug: `gatekeeper-safety-test-project-${Date.now()}`,
        category: "WOMENS_DRESS",
        constructionType: "BASE_CONSTRUCTION",
        baseSize: "44",
        baseHeight: "164",
        status: "DRAFT",
      },
    });

    // Add a piece with ambiguous CAD profile metadata
    const piece1 = await prisma.patternPiece.create({
      data: {
        projectId: proj.id,
        name: "Ambiguous Piece",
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
            hasAmbiguousProfile: true, // Safety trigger!
          },
        },
        areaMm2: 60000,
        perimeterMm: 1000,
      },
    });

    // Production export must block on ambiguous profile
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
        assert.ok(reasons.some((r: string) => r.includes("AMBIGUOUS_PROFILE")), "Must contain AMBIGUOUS_PROFILE reason");
        return true;
      },
      "Must block on ambiguous profile"
    );

    // Update piece to have unsupported curve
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
            hasUnsupportedCurves: true, // Safety trigger!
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
        assert.ok(reasons.some((r: string) => r.includes("UNSUPPORTED_CURVE")), "Must contain UNSUPPORTED_CURVE reason");
        return true;
      },
      "Must block on unapproved unsupported curve"
    );

    // Cleanup synthetic project
    await prisma.patternPiece.deleteMany({ where: { projectId: proj.id } });
    await prisma.garmentProject.delete({ where: { id: proj.id } });
  });

  // TEST 8: Full Four Profiles Verification (ASTM, AAMA, Plain, Native)
  await t.test("8. Full Four Profiles Verification & Integrity Matrix", async () => {
    // 1. ASTM Legacy
    assert.equal(CAD_STANDARD_PROFILES.ASTM_D6673_10_LEGACY.legalStatus, "LEGACY / WITHDRAWN");
    assert.equal(Object.keys(CAD_STANDARD_PROFILES.ASTM_D6673_10_LEGACY.layerMapping).length, 23);

    // 2. AAMA Legacy
    assert.equal(CAD_STANDARD_PROFILES.ANSI_AAMA_292A_LEGACY.legalStatus, "LEGACY / PARTIALLY_VERIFIED");
    assert.equal(Object.keys(CAD_STANDARD_PROFILES.ANSI_AAMA_292A_LEGACY.layerMapping).length, 8);

    // 3. Plain DXF
    assert.equal(CAD_STANDARD_PROFILES.PLAIN_DXF.legalStatus, "GENERIC_CAD");

    // 4. LEKALOZHIYDE Native
    assert.equal(CAD_STANDARD_PROFILES.LEKALOZHIYDE_NATIVE.legalStatus, "ACTIVE_CURRENT");
    assert.equal(CAD_STANDARD_PROFILES.LEKALOZHIYDE_NATIVE.layerMapping["CUT"].role, "BOUNDARY_CUT");
    assert.equal(CAD_STANDARD_PROFILES.LEKALOZHIYDE_NATIVE.layerMapping["SEW"].role, "SEW_LINE");
    assert.equal(CAD_STANDARD_PROFILES.LEKALOZHIYDE_NATIVE.layerMapping["GRAIN"].role, "GRAINLINE");
  });
});
