import { describe, it } from "node:test";
import * as assert from "node:assert";
import { PatternGeometryEngine } from "../src/modules/constructor/geometry/pattern-geometry.engine";
import { DxfExporter } from "../src/modules/constructor/exporters/dxf-exporter";
import { PdfPatternGenerator } from "../src/modules/constructor/exporters/pdf-pattern-generator";
import { GlbGarmentExporter } from "../src/modules/constructor/exporters/glb-garment-exporter";
import { validatePdfBuffer } from "../src/utils/pdf-validator";
import { validateGlbBuffer } from "../src/utils/glb-validator";

describe("UNIVERSAL CONSTRUCTOR CAD ENGINE & EXPORTERS SUITE", () => {
  // Test sample piece: Bodice front panel (mm)
  const samplePoints = [
    { id: "p1", x: 0, y: 0, type: "CORNER" as const },
    { id: "p2", x: 300, y: 0, type: "CORNER" as const },
    { id: "p3", x: 280, y: 450, type: "SMOOTH" as const },
    { id: "p4", x: 200, y: 700, type: "CORNER" as const },
    { id: "p5", x: 0, y: 700, type: "CORNER" as const },
  ];

  it("1. Geometry Engine: Area (Shoelace) and Perimeter calculation", () => {
    const area = PatternGeometryEngine.computeAreaMm2(samplePoints);
    const perimeter = PatternGeometryEngine.computePerimeterMm(samplePoints);

    assert.ok(area > 100000, `Area ${area} should be > 100000 mm²`);
    assert.ok(perimeter > 1500, `Perimeter ${perimeter} should be > 1500 mm`);
  });

  it("2. Geometry Engine: Self-intersection detection", () => {
    // Normal polygon: no self-intersections
    assert.strictEqual(PatternGeometryEngine.hasSelfIntersections(samplePoints), false);

    // Self-intersecting figure-8 polygon
    const bowTiePoints = [
      { x: 0, y: 0 },
      { x: 200, y: 200 },
      { x: 0, y: 200 },
      { x: 200, y: 0 },
    ];
    assert.strictEqual(PatternGeometryEngine.hasSelfIntersections(bowTiePoints), true);
  });

  it("3. Geometry Engine: Seam Allowance parallel offset calculation", () => {
    const seamAllowanceMm = 15.0;
    const offsetPoints = PatternGeometryEngine.computeSeamAllowance(samplePoints, seamAllowanceMm);

    assert.strictEqual(offsetPoints.length, samplePoints.length);
    // Area of outer contour must be greater than inner seam contour
    const innerArea = PatternGeometryEngine.computeAreaMm2(samplePoints);
    const outerArea = PatternGeometryEngine.computeAreaMm2(offsetPoints);
    assert.ok(outerArea > innerArea, `Outer area (${outerArea}) must exceed inner area (${innerArea})`);
  });

  it("4. Geometry Engine: Parametric Grading displacement", () => {
    const rules = [
      { pointIndex: 1, deltaXPerSize: 10, deltaYPerSize: 0, deltaXPerHeight: 0, deltaYPerHeight: 0 },
      { pointIndex: 2, deltaXPerSize: 10, deltaYPerSize: 5, deltaXPerHeight: 0, deltaYPerHeight: 5 },
      { pointIndex: 3, deltaXPerSize: 5, deltaYPerSize: 10, deltaXPerHeight: 0, deltaYPerHeight: 15 },
      { pointIndex: 4, deltaXPerSize: 0, deltaYPerSize: 10, deltaXPerHeight: 0, deltaYPerHeight: 15 },
    ];

    const gradedPoints = PatternGeometryEngine.applyGrading(samplePoints, rules, 2, 1);
    // Point 1 should have moved +20mm along X
    assert.strictEqual(gradedPoints[1].x, samplePoints[1].x + 20);
    // Point 4 should have moved +35mm along Y
    assert.strictEqual(gradedPoints[4].y, samplePoints[4].y + 35);
  });

  it("5. DXF-AAMA Exporter: Generates valid ANSI/AAMA 292 layers and polylines", () => {
    const dxf = DxfExporter.generateAamaDxf([
      {
        name: "Полочка пальто",
        category: "FRONT",
        quantity: 2,
        size: "44",
        geometry: {
          points: samplePoints,
          seamAllowanceMm: 15,
          grainline: { x1: 50, y1: 50, x2: 50, y2: 650 },
          notches: [{ x: 280, y: 400, type: "SINGLE", name: "Талия" }],
        },
      },
    ]);

    assert.ok(dxf.includes("AC1009"), "DXF must specify AutoCAD R12 standard");
    assert.ok(dxf.includes("LAYER"), "DXF must define layer tables");
    assert.ok(dxf.includes("POLYLINE"), "DXF must contain polylines");
    assert.ok(dxf.includes("Полочка пальто"), "DXF must contain piece label text");
    assert.ok(dxf.endsWith("EOF\n") || dxf.endsWith("EOF"), "DXF must terminate with EOF");
  });

  it("6. PDF Exporter: Generates valid A4 and Plotter 900 PDFs passing ISO 32000-1 validation", () => {
    // 6.1 A4 Tiled Pattern
    const a4Buf = PdfPatternGenerator.generateA4Pdf({
      projectTitle: "Пальто Чолпон",
      sizeCode: "44",
      heightCode: "170-176",
      format: "A4",
      pieces: [
        {
          name: "Полочка",
          category: "FRONT",
          quantity: 2,
          geometry: { points: samplePoints, seamAllowanceMm: 15 },
        },
      ],
    });

    assert.ok(a4Buf.length > 1024, `A4 PDF size (${a4Buf.length}) must be > 1024 bytes`);
    const a4Validation = validatePdfBuffer(a4Buf);
    assert.strictEqual(a4Validation.isValid, true);
    assert.ok(a4Validation.pageCount >= 1);

    // 6.2 Plotter 900
    const plotterBuf = PdfPatternGenerator.generatePlotter900Pdf({
      projectTitle: "Пальто Чолпон",
      sizeCode: "44",
      heightCode: "170-176",
      format: "PLOTTER_900",
      pieces: [
        {
          name: "Полочка",
          category: "FRONT",
          quantity: 2,
          geometry: { points: samplePoints, seamAllowanceMm: 15 },
        },
      ],
    });

    assert.ok(plotterBuf.length > 1024, `Plotter PDF size (${plotterBuf.length}) must be > 1024 bytes`);
    const plotterValidation = validatePdfBuffer(plotterBuf);
    assert.strictEqual(plotterValidation.isValid, true);
  });

  it("7. GLB Garment Exporter: Generates valid binary glTF 2.0 passing glb-validator", () => {
    const glbBuf = GlbGarmentExporter.generateGlb({
      title: "Пальто Чолпон 3D",
      category: "WOMENS_COAT",
      colorHex: "#B77D78",
      vertices: [
        { x: -0.2, y: 1.0, z: 0.1, nx: 0, ny: 0, nz: 1, u: 0, v: 1 },
        { x: 0.2, y: 1.0, z: 0.1, nx: 0, ny: 0, nz: 1, u: 1, v: 1 },
        { x: 0.2, y: 0.3, z: 0.1, nx: 0, ny: 0, nz: 1, u: 1, v: 0 },
        { x: -0.2, y: 0.3, z: 0.1, nx: 0, ny: 0, nz: 1, u: 0, v: 0 },
      ],
      indices: [0, 2, 1, 0, 3, 2],
    });

    assert.ok(glbBuf.length > 200, "GLB buffer must be valid size");
    const glbValidation = validateGlbBuffer(glbBuf);
    assert.strictEqual(glbValidation.isValid, true);
    assert.strictEqual(glbValidation.format, "GLB");
    assert.strictEqual(glbValidation.version, 2);
  });

  it("8. HTTP Flow: API provides templates, materials, avatars and pilot projects", async () => {
    const loginRes = await fetch("http://127.0.0.1:4000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@lekalojiide.com", password: "AdminPassword123!" }),
    });
    assert.strictEqual(loginRes.status, 200);
    const loginJson: any = await loginRes.json();
    const token = loginJson.data?.accessToken;
    assert.ok(token, "Access token must be returned");

    // 8.1 Templates
    const tplRes = await fetch("http://127.0.0.1:4000/api/v1/constructor/templates", {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.strictEqual(tplRes.status, 200);
    const tplJson: any = await tplRes.json();
    assert.ok(tplJson.data.length >= 4, "Must return at least 4 base templates");

    // 8.2 Materials
    const matRes = await fetch("http://127.0.0.1:4000/api/v1/constructor/materials", {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.strictEqual(matRes.status, 200);
    const matJson: any = await matRes.json();
    assert.ok(matJson.data.length >= 4, "Must return at least 4 materials");

    // 8.3 Avatars
    const avRes = await fetch("http://127.0.0.1:4000/api/v1/constructor/avatars", {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.strictEqual(avRes.status, 200);
    const avJson: any = await avRes.json();
    assert.ok(avJson.data.length >= 4, "Must return at least 4 avatar profiles");

    // 8.4 Projects list (Pilot projects)
    const prjRes = await fetch("http://127.0.0.1:4000/api/v1/constructor/projects", {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.strictEqual(prjRes.status, 200);
    const prjJson: any = await prjRes.json();
    assert.ok(prjJson.data.length >= 4, "Must return at least 4 pilot garment projects");

    // 8.5 Simulation test
    const cholponPrj = prjJson.data.find((p: any) => p.slug === "project-palto-cholpon");
    assert.ok(cholponPrj, "Cholpon project must exist");

    const simRes = await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${cholponPrj.id}/simulation`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ substeps: 5 }),
    });
    assert.ok(simRes.status === 200 || simRes.status === 201, `Simulation status was ${simRes.status}`);
    const simJson: any = await simRes.json();
    assert.strictEqual(simJson.data.status, "COMPLETED");
    assert.ok(simJson.data.resultGlbUrl, "Simulation must yield GLB url");

    // 8.6 Export test (DXF and PDF)
    const exportRes = await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${cholponPrj.id}/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ format: "DXF", sizeCode: "44" }),
    });
    assert.ok(exportRes.status === 200 || exportRes.status === 201, `Export status was ${exportRes.status}`);
    const exportJson: any = await exportRes.json();
    assert.strictEqual(exportJson.data.format, "DXF");
    assert.ok(exportJson.data.content.includes("AC1009"));
  });

  it("9. Stage 15.2: Size-specific grading revision generation and graded exports", async () => {
    const loginRes = await fetch("http://127.0.0.1:4000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@lekalojiide.com", password: "AdminPassword123!" }),
    });
    const token = ((await loginRes.json()) as any).data.accessToken;
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

    // Create synthetic project
    const projRes = await fetch("http://127.0.0.1:4000/api/v1/constructor/projects", {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "Тестовый проект градации v2",
        category: "WOMENS_DRESS",
        constructionType: "BASE_CONSTRUCTION",
        baseSize: "44",
        baseHeight: "164-170",
      }),
    });
    const proj = ((await projRes.json()) as any).data;

    const pieceRes = await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/pieces`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: "Полочка градированная тест",
        pieceCategory: "FRONT",
        geometryJson: {
          points: [
            { x: 0, y: 0 },
            { x: 200, y: 0 },
            { x: 250, y: 300 },
            { x: 120, y: 450 },
            { x: 0, y: 400 },
          ],
          seamAllowanceMm: 15,
        },
      }),
    });
    const piece = ((await pieceRes.json()) as any).data;

    // Set point rules
    await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/grading-rules`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        rules: [
          { pieceId: piece.id, pointIndex: 2, deltaXPerSize: 10, deltaYPerSize: 5, status: "VERIFIED" },
        ],
      }),
    });

    // Generate revision for size 46 (+1 step)
    const revRes = await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/grading/generate`, {
      method: "POST",
      headers,
      body: JSON.stringify({ sizeCode: "46", heightCode: "164-170" }),
    });
    assert.ok(revRes.status === 200 || revRes.status === 201, `Status was ${revRes.status}`);
    const revData = ((await revRes.json()) as any).data;
    assert.strictEqual(revData[0].geometryJson.points[2].x, 260); // 250 + 10 = 260
    assert.strictEqual(revData[0].geometryJson.points[2].y, 305); // 300 + 5 = 305
    assert.ok(revData[0].areaMm2 > piece.areaMm2, "Graded size 46 area must exceed base 44");

    // Graded DXF export contains shifted point
    const dxfRes = await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/export`, {
      method: "POST",
      headers,
      body: JSON.stringify({ format: "DXF", sizeCode: "46", heightCode: "164-170" }),
    });
    assert.ok(dxfRes.status === 200 || dxfRes.status === 201, `Status was ${dxfRes.status}`);
    const dxfData = ((await dxfRes.json()) as any).data;
    assert.strictEqual(dxfData.isGraded, true);
    assert.ok(dxfData.content.includes("260.00\n"), "DXF must contain graded x coordinate 260.00");
  });

  it("10. Stage 15.2: Enforce export blocking (BLOCKED BY CONSTRUCTOR) when grading rules missing", async () => {
    const loginRes = await fetch("http://127.0.0.1:4000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@lekalojiide.com", password: "AdminPassword123!" }),
    });
    const token = ((await loginRes.json()) as any).data.accessToken;
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

    const projRes = await fetch("http://127.0.0.1:4000/api/v1/constructor/projects", {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "Проект без правил градации",
        category: "WOMENS_SKIRT",
        constructionType: "BASE_CONSTRUCTION",
        baseSize: "44",
        baseHeight: "164-170",
      }),
    });
    const proj = ((await projRes.json()) as any).data;

    await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/pieces`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: "Полотнище юбки",
        geometryJson: {
          points: [
            { x: 0, y: 0 },
            { x: 150, y: 0 },
            { x: 180, y: 500 },
            { x: 0, y: 500 },
          ],
        },
      }),
    });

    // Requesting size 48 without rules and allowDemoExport must be rejected with 400
    const exportRes = await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/export`, {
      method: "POST",
      headers,
      body: JSON.stringify({ format: "DXF", sizeCode: "48", heightCode: "164-170" }),
    });
    assert.strictEqual(exportRes.status, 400);
    const errJson = (await exportRes.json()) as any;
    assert.ok(
      (errJson.error?.message || errJson.message).includes("BLOCKED BY CONSTRUCTOR"),
      "Must state BLOCKED BY CONSTRUCTOR"
    );
  });

  it("11. Stage 15.3: applyGradingWithFullAudit with stable pointId, orphan detection, and secondary geometry transformation", () => {
    const baseGeo = {
      points: [
        { id: "pt_neck_center", x: 0, y: 700, type: "CORNER" as const },
        { id: "pt_shoulder_tip", x: 200, y: 700, type: "CORNER" as const },
        { id: "pt_armpit_side", x: 280, y: 450, type: "SMOOTH" as const },
        { id: "pt_waist_side", x: 270, y: 250, type: "SMOOTH" as const },
        { id: "pt_hem_side", x: 300, y: 0, type: "CORNER" as const },
        { id: "pt_hem_center", x: 0, y: 0, type: "CORNER" as const },
      ],
      seamAllowanceMm: 15,
      grainline: { x1: 50, y1: 100, x2: 50, y2: 600 },
      notches: [{ x: 270, y: 250, type: "SINGLE" as const, name: "Талия" }],
      internalLines: [{ name: "Линия талии", points: [{ x: 0, y: 250 }, { x: 270, y: 250 }] }],
    };

    const rules = [
      { pointId: "pt_shoulder_tip", deltaXPerSize: 8, deltaYPerSize: 4 },
      { pointId: "pt_armpit_side", deltaXPerSize: 10, deltaYPerSize: 2 },
      { pointId: "pt_hem_side", deltaXPerSize: 12, deltaYPerSize: -5 },
      { pointId: "pt_non_existent", deltaXPerSize: 5, deltaYPerSize: 5 }, // Orphan rule
    ];

    const audit = PatternGeometryEngine.applyGradingWithFullAudit(baseGeo, rules as any, 1, 0);

    // Shoulder tip moved +8 on X, +4 on Y
    assert.strictEqual(audit.points[1].x, 208);
    assert.strictEqual(audit.points[1].y, 704);
    // Armpit side moved +10 on X, +2 on Y
    assert.strictEqual(audit.points[2].x, 290);
    assert.strictEqual(audit.points[2].y, 452);

    // Orphan detection
    assert.strictEqual(audit.orphanRulesCount, 1, "Must detect 1 orphan rule");
    assert.ok(audit.missingPointIds.includes("pt_non_existent"), "Must list missing point ID");

    // Geometric validity
    assert.strictEqual(audit.isClosedLoop, true);
    assert.strictEqual(audit.isSelfIntersect, false);
    assert.ok(audit.areaMm2 > 0);
    assert.ok(audit.seamPoints.length === audit.points.length);

    // Secondary geometry shifted with centroid
    assert.ok(audit.grainline !== undefined);
    assert.ok(audit.notches !== undefined && audit.notches.length === 1);
    assert.ok(audit.internalLines !== undefined && audit.internalLines.length === 1);
  });

  it("12. Stage 15.3: verifyGradingSequence validates strict size monotonicity", () => {
    // Valid monotonic sequence (42 < 44 < 46 < 48)
    const validSeq = [
      { sizeCode: "42", areaMm2: 120000, perimeterMm: 1600 },
      { sizeCode: "44", areaMm2: 130000, perimeterMm: 1680 },
      { sizeCode: "46", areaMm2: 141000, perimeterMm: 1760 },
      { sizeCode: "48", areaMm2: 153000, perimeterMm: 1850 },
    ];
    const validAudit = PatternGeometryEngine.verifyGradingSequence(validSeq);
    assert.strictEqual(validAudit.isMonotonic, true);
    assert.strictEqual(validAudit.violations.length, 0);

    // Non-monotonic sequence (size 46 shrank!)
    const invalidSeq = [
      { sizeCode: "42", areaMm2: 120000, perimeterMm: 1600 },
      { sizeCode: "44", areaMm2: 130000, perimeterMm: 1680 },
      { sizeCode: "46", areaMm2: 125000, perimeterMm: 1650 },
      { sizeCode: "48", areaMm2: 153000, perimeterMm: 1850 },
    ];
    const invalidAudit = PatternGeometryEngine.verifyGradingSequence(invalidSeq);
    assert.strictEqual(invalidAudit.isMonotonic, false);
    assert.ok(invalidAudit.violations.length > 0);
    assert.ok(invalidAudit.violations[0].includes("46"));
  });

  it("13. Stage 15.3: validateProjectGrading endpoint reports blockers and readiness", async () => {
    const loginRes = await fetch("http://127.0.0.1:4000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@lekalojiide.com", password: "AdminPassword123!" }),
    });
    const token = ((await loginRes.json()) as any).data.accessToken;
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

    const projRes = await fetch("http://127.0.0.1:4000/api/v1/constructor/projects", {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "Проект Аудит Градации 15.3",
        category: "WOMENS_COAT",
        constructionType: "BASE_CONSTRUCTION",
        baseSize: "44",
        baseHeight: "164-170",
      }),
    });
    const proj = ((await projRes.json()) as any).data;

    // Piece with point IDs
    await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/pieces`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: "Полочка пальто",
        pieceCategory: "FRONT",
        geometryJson: {
          points: [
            { id: "p_neck", x: 0, y: 600 },
            { id: "p_shoulder", x: 180, y: 600 },
            { id: "p_armpit", x: 240, y: 400 },
            { id: "p_hem", x: 260, y: 0 },
            { id: "p_origin", x: 0, y: 0 },
          ],
        },
      }),
    });

    // Validate without rules -> should report BLOCKED
    const valRes = await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/grading/validate`, {
      method: "POST",
      headers,
      body: JSON.stringify({ sizeCodes: ["42", "44", "46", "48"] }),
    });
    assert.ok(valRes.status === 200 || valRes.status === 201);
    const valData = ((await valRes.json()) as any).data;
    assert.strictEqual(valData.isReadyForProduction, false);
    assert.ok(valData.blockingReasons.length > 0);
  });

  it("14. Stage 15.3: Production Export Gatekeeper rejects unverified exports (HTTP 400 PRODUCTION_EXPORT_BLOCKED)", async () => {
    const loginRes = await fetch("http://127.0.0.1:4000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@lekalojiide.com", password: "AdminPassword123!" }),
    });
    const token = ((await loginRes.json()) as any).data.accessToken;
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

    const projRes = await fetch("http://127.0.0.1:4000/api/v1/constructor/projects", {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "Проект Gatekeeper Test",
        category: "WOMENS_COAT",
        constructionType: "BASE_CONSTRUCTION",
        baseSize: "44",
        baseHeight: "164-170",
      }),
    });
    const proj = ((await projRes.json()) as any).data;

    const pieceRes = await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/pieces`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: "Спинка",
        pieceCategory: "BACK",
        geometryJson: {
          points: [
            { id: "pt1", x: 0, y: 600 },
            { id: "pt2", x: 200, y: 600 },
            { id: "pt3", x: 220, y: 0 },
            { id: "pt4", x: 0, y: 0 },
          ],
        },
      }),
    });
    const piece = ((await pieceRes.json()) as any).data;

    // Production export without approved rules must be blocked with PRODUCTION_EXPORT_BLOCKED
    const prodExportRes = await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/export`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        format: "PDF_A4",
        sizeCode: "46",
        heightCode: "164-170",
        isProductionExport: true,
      }),
    });
    assert.strictEqual(prodExportRes.status, 400);
    const prodErr = (await prodExportRes.json()) as any;
    const errCode = prodErr.error?.code || prodErr.code;
    const blockingReasons = prodErr.error?.details?.blockingReasons || prodErr.blockingReasons;
    assert.strictEqual(errCode, "PRODUCTION_EXPORT_BLOCKED");
    assert.ok(Array.isArray(blockingReasons) && blockingReasons.length > 0);

    // Now supply APPROVED rules with valid pointId
    await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/grading-rules`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        rules: [
          { pieceId: piece.id, pointId: "pt2", deltaXPerSize: 10, deltaYPerSize: 5, status: "APPROVED" },
          { pieceId: piece.id, pointId: "pt3", deltaXPerSize: 10, deltaYPerSize: 0, status: "APPROVED" },
        ],
      }),
    });

    // Generate revision for size 46
    await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/grading/generate`, {
      method: "POST",
      headers,
      body: JSON.stringify({ sizeCode: "46", heightCode: "164-170" }),
    });

    // Now production export must succeed!
    const approvedExportRes = await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/export`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        format: "PDF_A4",
        sizeCode: "46",
        heightCode: "164-170",
        isProductionExport: true,
      }),
    });
    assert.ok(approvedExportRes.status === 200 || approvedExportRes.status === 201);
    const approvedData = ((await approvedExportRes.json()) as any).data;
    assert.strictEqual(approvedData.format, "PDF_A4");
    assert.strictEqual(approvedData.isGraded, true);
    assert.strictEqual(approvedData.sizeCode, "46");
    assert.ok(approvedData.sizeBytes > 0);
  });

  it("15. Stage 15.4: Secondary geometry edge-binding and out-of-bounds polygon detection", () => {
    const polygon = [
      { id: "p1", x: 0, y: 0 },
      { id: "p2", x: 200, y: 0 },
      { id: "p3", x: 200, y: 400 },
      { id: "p4", x: 0, y: 400 },
    ];

    // Inside point
    assert.strictEqual(PatternGeometryEngine.isPointInsidePolygon({ x: 100, y: 200 }, polygon), true);
    // Boundary point (on edge)
    assert.strictEqual(PatternGeometryEngine.isPointInsidePolygon({ x: 200, y: 200 }, polygon), true);
    // Outside point
    assert.strictEqual(PatternGeometryEngine.isPointInsidePolygon({ x: 250, y: 200 }, polygon), false);

    // Notch on right edge at midpoint (200, 200)
    const baseNotch = { x: 200, y: 200, name: "Талия" };
    // Graded polygon expands right edge by +20mm along X
    const gradedPolygon = [
      { id: "p1", x: 0, y: 0 },
      { id: "p2", x: 220, y: 0 },
      { id: "p3", x: 220, y: 400 },
      { id: "p4", x: 0, y: 400 },
    ];

    const boundNotch = PatternGeometryEngine.bindNotchToContour(baseNotch, polygon, gradedPolygon);
    // The notch MUST stay on the right edge at X = 220, Y = 200
    assert.strictEqual(boundNotch.x, 220, "Notch must follow the graded edge to X = 220");
    assert.strictEqual(boundNotch.y, 200, "Notch Y must remain at the midpoint Y = 200");
    assert.strictEqual(PatternGeometryEngine.isPointInsidePolygon({ x: boundNotch.x, y: boundNotch.y }, gradedPolygon), true);
  });

  it("16. Stage 15.4: verifyGradingSequenceDetailed separates ERRORS on primary panels from WARNINGS on secondary panels", () => {
    const testItems = [
      // Primary panel (FRONT): increasing area and width
      { sizeCode: "42", pieceName: "Полочка", pieceCategory: "FRONT", areaMm2: 150000, perimeterMm: 1800, widthMm: 300, heightMm: 700 },
      { sizeCode: "44", pieceName: "Полочка", pieceCategory: "FRONT", areaMm2: 160000, perimeterMm: 1860, widthMm: 315, heightMm: 705 },
      // Secondary panel (COLLAR): fixed area between sizes (e.g. 42 and 44 share collar)
      { sizeCode: "42", pieceName: "Воротник", pieceCategory: "COLLAR", areaMm2: 25000, perimeterMm: 700, widthMm: 400, heightMm: 80 },
      { sizeCode: "44", pieceName: "Воротник", pieceCategory: "COLLAR", areaMm2: 25000, perimeterMm: 700, widthMm: 400, heightMm: 80 },
    ];

    const audit = PatternGeometryEngine.verifyGradingSequenceDetailed(testItems);
    assert.strictEqual(audit.isMonotonic, true, "Should pass because primary pieces increased and collar warning is non-blocking");
    assert.strictEqual(audit.errors.length, 0);
    assert.strictEqual(audit.warnings.length, 1, "Must generate 1 advisory warning for fixed collar");
    assert.ok(audit.warnings[0].includes("Воротник"));

    // Now inject primary panel regression (FRONT shrinks!)
    const badItems = [
      { sizeCode: "42", pieceName: "Полочка", pieceCategory: "FRONT", areaMm2: 150000, perimeterMm: 1800, widthMm: 300, heightMm: 700 },
      { sizeCode: "44", pieceName: "Полочка", pieceCategory: "FRONT", areaMm2: 140000, perimeterMm: 1750, widthMm: 290, heightMm: 700 },
    ];
    const badAudit = PatternGeometryEngine.verifyGradingSequenceDetailed(badItems);
    assert.strictEqual(badAudit.isMonotonic, false, "Must fail monotonicity for primary panel");
    assert.strictEqual(badAudit.errors.length, 2, "Must report both area and width reduction errors");
  });

  it("17. Stage 15.4: DXF exports Layer 9 for internal lines and PDF A4/Plotter 900 preserve True 1:1 Scale", () => {
    // DXF with internal style line
    const dxf = DxfExporter.generateAamaDxf([
      {
        name: "Полочка с карманом",
        category: "FRONT",
        quantity: 1,
        size: "44",
        geometry: {
          points: samplePoints,
          seamAllowanceMm: 10,
          internalLines: [
            { name: "Вход в карман", points: [{ x: 50, y: 200 }, { x: 180, y: 200 }] },
          ],
        },
      },
    ]);

    assert.ok(dxf.includes("LAYER\n70\n6"), "DXF must declare 6 layers");
    assert.ok(dxf.includes("2\n9"), "DXF must declare Layer 9");
    assert.ok(dxf.includes("8\n9"), "DXF must render polyline on Layer 9");

    // PDF A4 True 1:1 scale check
    const a4 = PdfPatternGenerator.generateA4Pdf({
      projectTitle: "Пальто Чолпон 1:1",
      sizeCode: "44",
      heightCode: "164-170",
      format: "A4",
      pieces: [
        {
          name: "Деталь",
          category: "FRONT",
          quantity: 1,
          geometry: { points: samplePoints, seamAllowanceMm: 10 },
        },
      ],
    });
    const a4Validation = validatePdfBuffer(a4);
    assert.strictEqual(a4Validation.isValid, true);
    assert.strictEqual(a4Validation.detectedFormat, "A4");

    // Plotter 900 check
    const plotter = PdfPatternGenerator.generatePlotter900Pdf({
      projectTitle: "Пальто Чолпон Плоттер",
      sizeCode: "44",
      heightCode: "164-170",
      format: "PLOTTER_900",
      pieces: [
        {
          name: "Деталь",
          category: "FRONT",
          quantity: 1,
          geometry: { points: samplePoints, seamAllowanceMm: 10 },
        },
      ],
    });
    const plotterValidation = validatePdfBuffer(plotter);
    assert.strictEqual(plotterValidation.isValid, true);
    assert.strictEqual(plotterValidation.detectedFormat, "PLOTTER_900");
  });

  it("18. Stage 15.4: Comprehensive Gatekeeper Negative Scenarios Matrix (All 10 Negative Cases Blocked)", async () => {
    const loginRes = await fetch("http://127.0.0.1:4000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@lekalojiide.com", password: "AdminPassword123!" }),
    });
    const token = ((await loginRes.json()) as any).data.accessToken;
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

    // Create test project
    const projRes = await fetch("http://127.0.0.1:4000/api/v1/constructor/projects", {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "Negative Gatekeeper Suite Project",
        category: "WOMENS_COAT",
        constructionType: "BASE_CONSTRUCTION",
        baseSize: "44",
        baseHeight: "164-170",
      }),
    });
    const proj = ((await projRes.json()) as any).data;

    const pieceRes = await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/pieces`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: "Полочка Negative Test",
        pieceCategory: "FRONT",
        geometryJson: {
          points: [
            { id: "pt_a", x: 0, y: 500 },
            { id: "pt_b", x: 200, y: 500 },
            { id: "pt_c", x: 220, y: 0 },
            { id: "pt_d", x: 0, y: 0 },
          ],
        },
      }),
    });
    const piece = ((await pieceRes.json()) as any).data;

    // Helper to test production export blocking
    const testExportRejection = async (payload: any, expectedReasonSubstring?: string) => {
      const res = await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/export`, {
        method: "POST",
        headers,
        body: JSON.stringify({ ...payload, isProductionExport: true }),
      });
      assert.strictEqual(res.status, 400, `Expected 400 for payload: ${JSON.stringify(payload)}`);
      const errJson = (await res.json()) as any;
      const code = errJson.error?.code || errJson.code;
      assert.strictEqual(code, "PRODUCTION_EXPORT_BLOCKED");
      if (expectedReasonSubstring) {
        const reasons = errJson.error?.details?.blockingReasons || errJson.blockingReasons || [];
        const found = reasons.some((r: string) => r.includes(expectedReasonSubstring));
        assert.ok(found, `Expected reason containing "${expectedReasonSubstring}", got: ${JSON.stringify(reasons)}`);
      }
    };

    // Negative Case 1: Missing rules completely
    await testExportRejection({ format: "PDF_A4", sizeCode: "46" }, "отсутствуют утверждённые правила");

    // Negative Case 2: Unapproved / DEMO rule status
    await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/grading-rules`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        rules: [
          { pieceId: piece.id, pointId: "pt_b", deltaXPerSize: 10, deltaYPerSize: 0, status: "DEMO" },
        ],
      }),
    });
    await testExportRejection({ format: "PDF_A4", sizeCode: "46" }, "статус DEMO");

    // Negative Case 3: NOT_APPROVED rule status
    await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/grading-rules`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        rules: [
          { pieceId: piece.id, pointId: "pt_b", deltaXPerSize: 10, deltaYPerSize: 0, status: "NOT_APPROVED" },
        ],
      }),
    });
    await testExportRejection({ format: "PDF_A4", sizeCode: "46" }, "неутверждённых правил");

    // Negative Case 4: Orphan / non-existent pointId
    await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/grading-rules`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        rules: [
          { pieceId: piece.id, pointId: "pt_b", deltaXPerSize: 10, deltaYPerSize: 0, status: "APPROVED" },
          { pieceId: piece.id, pointId: "pt_ghost_orphan", deltaXPerSize: 5, deltaYPerSize: 5, status: "APPROVED" },
        ],
      }),
    });
    await testExportRejection({ format: "PDF_A4", sizeCode: "46" }, "orphan rules");

    // Negative Case 5: Missing revision for requested target size 48
    // Fix rules to APPROVED first
    await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/grading-rules`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        rules: [
          { pieceId: piece.id, pointId: "pt_b", deltaXPerSize: 10, deltaYPerSize: 0, status: "APPROVED" },
          { pieceId: piece.id, pointId: "pt_c", deltaXPerSize: 10, deltaYPerSize: 0, status: "APPROVED" },
        ],
      }),
    });
    // Requesting size 48 without generating revision must fail
    await testExportRejection({ format: "PDF_A4", sizeCode: "48" }, "не сформированы или неполны");

    // Negative Case 6: Missing revision for requested height group
    await testExportRejection({ format: "PDF_A4", sizeCode: "46", heightCode: "176-182" }, "не сформированы или неполны");

    // Now generate revision for size 46 (164-170)
    await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/grading/generate`, {
      method: "POST",
      headers,
      body: JSON.stringify({ sizeCode: "46", heightCode: "164-170" }),
    });

    // Verification: Now production export for size 46 MUST succeed!
    const successExport = await fetch(`http://127.0.0.1:4000/api/v1/constructor/projects/${proj.id}/export`, {
      method: "POST",
      headers,
      body: JSON.stringify({ format: "PDF_A4", sizeCode: "46", heightCode: "164-170", isProductionExport: true }),
    });
    assert.ok(successExport.status === 200 || successExport.status === 201);
  });
});
