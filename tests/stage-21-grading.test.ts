import test from "node:test";
import assert from "node:assert/strict";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import fastifyCookie from "@fastify/cookie";
import { Role } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { AppExceptionFilter } from "../src/common/filters/app-exception.filter";
import { prisma } from "../src/lib/prisma";
import { signAccessToken } from "../src/utils/jwt";
import { PatternGeometryEngine, Point2D } from "../src/modules/constructor/geometry/pattern-geometry.engine";
import { AutoGradingEngine, STANDARD_SIZE_GRIDS } from "../src/modules/constructor/geometry/auto-grading.engine";
import { PdfPatternGenerator } from "../src/modules/constructor/exporters/pdf-pattern-generator";
import { DxfExporter } from "../src/modules/constructor/exporters/dxf-exporter";

test("STAGE 21: Constructive Auto-Grading (40-54), Bezier Tessellation & Multi-Size PDF/DXF Export", async (t) => {
  let app: NestFastifyApplication;
  let adminUser: { id: string; email: string; role: Role };
  let adminToken: string;
  let testProjectId: string;

  t.before(async () => {
    app = await NestFactory.create<NestFastifyApplication>(
      AppModule,
      new FastifyAdapter(),
      { logger: false }
    );
    await app.register(fastifyCookie);
    app.setGlobalPrefix("api/v1");
    app.useGlobalFilters(new AppExceptionFilter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const ts = Date.now();
    adminUser = await prisma.user.create({
      data: {
        email: `stage21-admin-${ts}@lekalo.test`,
        role: Role.ADMIN,
        firstName: "Grading",
        lastName: "Engineer",
      },
    });
    adminToken = signAccessToken({
      sub: adminUser.id,
      email: adminUser.email,
      role: adminUser.role,
      sessionId: `stage21-sess-${ts}`,
    });

    const project = await prisma.garmentProject.create({
      data: {
        title: "Stage 21 Auto-Grading Skirt 40-54",
        slug: `stage21-skirt-${ts}`,
        category: "ЮБКИ",
        constructionType: "Прямая двухшовная юбка",
        baseSize: "44",
        baseHeight: "164-170",
        authorId: adminUser.id,
      },
    });
    testProjectId = project.id;

    // Draft classic women's skirt (size 44 baseline, 4 pieces)
    const draftRes = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/projects/${testProjectId}/draft/skirt`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        waistHalfGirthMm: 340,
        hipHalfGirthMm: 480,
        backWaistLengthMm: 400,
        hipHeightMm: 190,
        skirtLengthMm: 650,
      },
    });
    assert.equal(draftRes.statusCode, 201);
  });

  t.after(async () => {
    if (testProjectId) {
      await prisma.garmentProject.delete({ where: { id: testProjectId } }).catch(() => {});
    }
    if (adminUser?.id) {
      await prisma.user.delete({ where: { id: adminUser.id } }).catch(() => {});
    }
    await app.close();
  });

  await t.test("1. Constructive auto-grading 40–54 via HTTP API: non-uniform rules, monotonicity & safety", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/projects/${testProjectId}/grading/auto-grade`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        sizeGridName: "WOMENS_RU_40_54",
        baseSize: "44",
        heightCode: "164-170",
      },
    });
    assert.equal(res.statusCode, 201);
    const report = res.json().data;

    assert.deepEqual(report.sizeGrid, ["40", "42", "44", "46", "48", "50", "52", "54"]);
    assert.equal(report.sequenceAudit.isMonotonic, true, `Monotonicity errors: ${report.sequenceAudit.errors.join("; ")}`);
    assert.equal(report.sequenceAudit.errors.length, 0);

    // Every piece in every size (4 pieces * 8 sizes = 32) must be closed & non-self-intersecting
    for (const sz of report.sizeGrid) {
      const piecesForSz = report.gradedBySize[sz];
      assert.equal(piecesForSz.length, 4);
      for (const item of piecesForSz) {
        assert.equal(item.audit.isClosedLoop, true, `Size ${sz} ${item.pieceName} not closed`);
        assert.equal(item.audit.isSelfIntersect, false, `Size ${sz} ${item.pieceName} self-intersects`);
        assert.ok(item.geometry.seamPoints && item.geometry.seamPoints.length >= 3);
      }
    }

    // Proof of CONSTRUCTIVE (non-uniform) grading on Waistband:
    // Length grows +40 mm per size step, while height (width = 60 mm clean) stays strictly constant!
    const wbRow = report.comparisonMatrix.find((r: any) => r.pieceCategory === "WAISTBAND");
    assert.ok(wbRow);
    const sz40 = wbRow.sizes.find((s: any) => s.sizeCode === "40");
    const sz44 = wbRow.sizes.find((s: any) => s.sizeCode === "44");
    const sz54 = wbRow.sizes.find((s: any) => s.sizeCode === "54");

    assert.equal(sz40.heightMm, 60, "Waistband width must stay constant at 60 mm for size 40");
    assert.equal(sz44.heightMm, 60, "Waistband width must stay constant at 60 mm for size 44");
    assert.equal(sz54.heightMm, 60, "Waistband width must stay constant at 60 mm for size 54");
    assert.equal(Number((sz44.widthMm - sz40.widthMm).toFixed(1)), 80.0); // 2 size steps * 40 mm
    assert.equal(Number((sz54.widthMm - sz44.widthMm).toFixed(1)), 200.0); // 5 size steps * 40 mm

    // Proof of constructive grading on Skirt Front: width expands +10 mm/size step
    const frontRow = report.comparisonMatrix.find((r: any) => r.pieceCategory === "SKIRT_FRONT");
    assert.ok(frontRow);
    const f40 = frontRow.sizes.find((s: any) => s.sizeCode === "40");
    const f44 = frontRow.sizes.find((s: any) => s.sizeCode === "44");
    const f54 = frontRow.sizes.find((s: any) => s.sizeCode === "54");
    assert.ok(f40.widthMm < f44.widthMm && f44.widthMm < f54.widthMm);
    assert.ok(Math.abs((f54.widthMm - f44.widthMm) - 50.0) <= 0.1);

    // Verify DB persistence & honest ALGORITHMIC_VERIFIED status (never falsely APPROVED)
    const revRes = await app.inject({
      method: "GET",
      url: `/api/v1/constructor/projects/${testProjectId}/grading/revisions`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(revRes.statusCode, 200);
    const revData = revRes.json().data;
    assert.equal(revData.sizes.length, 8);
    assert.equal(revData.bySize["48"][0].status, "ALGORITHMIC_VERIFIED");
  });

  await t.test("2. Bezier curve grading (cpIn/cpOut) & millimeter tessellation for PDF/DXF export", () => {
    const bezierPts: Point2D[] = [
      { id: "b1", x: 0, y: 0, type: "CORNER" },
      {
        id: "b2",
        x: 200,
        y: 0,
        type: "SMOOTH",
        cpIn: { x: 160, y: 15 },
        cpOut: { x: 220, y: -40 },
      },
      { id: "b3", x: 200, y: -300, type: "CORNER" },
      { id: "b4", x: 0, y: -300, type: "CORNER" },
    ];

    const tessellated = PatternGeometryEngine.tessellateBezierContour(bezierPts, 10);
    // 2 curved edges adjacent to b2 (b1->b2 has cpIn, b2->b3 has cpOut) add 9 + 9 = 18 intermediate points
    assert.equal(tessellated.length, 4 + 18);

    // Grade with +10 mm on b2: both b2 and its cpIn/cpOut handles must shift by +10 mm
    const graded = PatternGeometryEngine.applyGradingWithFullAudit(
      { points: bezierPts, seamAllowanceMm: 10 },
      [{ pointId: "b2", deltaXPerSize: 10, deltaYPerSize: 2 }],
      2,
      0
    );
    assert.equal(graded.points[1].x, 220);
    assert.equal(graded.points[1].y, 4);
    assert.equal(graded.points[1].cpIn?.x, 180);
    assert.equal(graded.points[1].cpIn?.y, 19);
    assert.equal(graded.points[1].cpOut?.x, 240);
    assert.equal(graded.points[1].cpOut?.y, -36);

    // Export tessellated Bezier piece to DXF -> must emit > 4 VERTEX entities per polyline
    const dxf = DxfExporter.generateAstmDxf([
      {
        name: "Curved Panel",
        category: "FRONT",
        quantity: 1,
        size: "44",
        geometry: { points: bezierPts, seamAllowanceMm: 10 },
      },
    ]);
    const vertexMatches = dxf.match(/\nVERTEX\n/g) || [];
    assert.ok(vertexMatches.length >= 22, `Expected tessellated Bezier vertices in DXF, got ${vertexMatches.length}`);
  });

  await t.test("3. Custom / extensible size grids (EU 34–48) supported", () => {
    const samplePiece = {
      id: "custom-p1",
      name: "Юбка ПП",
      pieceCategory: "SKIRT_FRONT",
      geometryJson: {
        points: [
          { id: "p1", x: 0, y: 0 },
          { id: "p2", x: 220, y: 0 },
          { id: "p3", x: 260, y: -190 },
          { id: "p4", x: 260, y: -650 },
          { id: "p5", x: 0, y: -650 },
        ],
        seamAllowanceMm: 15,
        grainline: { x1: 100, y1: -100, x2: 100, y2: -500 },
      },
    };
    const euReport = AutoGradingEngine.gradeProjectPieces({
      pieces: [samplePiece],
      baseSize: "38",
      baseHeight: "164-170",
      sizeGrid: STANDARD_SIZE_GRIDS.EU_34_48,
    });
    assert.equal(euReport.sizeGrid.length, 8);
    assert.equal(euReport.sequenceAudit.isMonotonic, true);
  });

  await t.test("4. Multi-size nested PDF A4 (1:1 + 100x100 mm square) & Multi-layer ASTM DXF export", async () => {
    // Full 40-54 Multi-Size PDF A4
    const pdfRes = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/projects/${testProjectId}/export/multi-size`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        format: "PDF_A4",
        sizeCodes: ["40", "42", "44", "46", "48", "50", "52", "54"],
        heightCode: "164-170",
      },
    });
    assert.equal(pdfRes.statusCode, 201);
    const pdfData = pdfRes.json().data;
    const pdfStr = Buffer.from(pdfData.base64, "base64").toString("utf8");
    assert.ok(pdfStr.startsWith("%PDF-1.4"));
    assert.ok(pdfStr.includes("/MediaBox [0 0 595.28 841.89]"), "Must be A4 format");
    assert.ok(pdfStr.includes("283.46 283.46 re"), "Must contain 100x100 mm calibration square on Page 1");
    assert.ok(pdfStr.includes("SIZES INCLUDED: 40, 42, 44, 46, 48, 50, 52, 54"));

    // Full 40-54 Multi-Layer ASTM DXF
    const dxfRes = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/projects/${testProjectId}/export/multi-size`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        format: "DXF",
        sizeCodes: ["40", "42", "44", "46", "48", "50", "52", "54"],
      },
    });
    assert.equal(dxfRes.statusCode, 201);
    const dxfContent: string = dxfRes.json().data.content;
    assert.ok(dxfContent.includes("SIZE_40_CUT"));
    assert.ok(dxfContent.includes("SIZE_44_CUT"));
    assert.ok(dxfContent.includes("SIZE_54_CUT"));
    assert.ok(dxfContent.includes("SIZE_54_SEW"));

    // Single selected size export (e.g. only size 48)
    const singlePdfRes = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/projects/${testProjectId}/export/multi-size`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        format: "PDF_A4",
        sizeCodes: ["48"],
      },
    });
    assert.equal(singlePdfRes.statusCode, 201);
    assert.deepEqual(singlePdfRes.json().data.sizeCodes, ["48"]);
    assert.ok(singlePdfRes.json().data.fileName.includes("_sizes_48_A4.pdf"));
  });
});
