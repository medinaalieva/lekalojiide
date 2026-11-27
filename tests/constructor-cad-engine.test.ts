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
});
