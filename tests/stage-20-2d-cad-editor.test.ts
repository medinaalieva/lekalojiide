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
import {
  roundMm,
  snapMm,
  distMm,
  computeAreaMm2,
  computePerimeterMm,
  hasSelfIntersections,
  validatePieceGeometry,
  computeSeamAllowanceContour,
  buildContourSvgPath,
  projectPointOntoContour,
  toggleVertexSmooth,
  translatePieceGeometry,
  CadPieceGeometry,
} from "../frontend/src/lib/cad-editor";

test("STAGE 20: Full Interactive 2D CAD Editor (Geometry, Undo/Redo, Revisions, Safety & Export)", async (t) => {
  let app: NestFastifyApplication;
  let adminUser: { id: string; email: string; role: Role };
  let adminToken: string;
  let testProjectId: string;
  let testPieceId: string;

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
        email: `stage20-admin-${ts}@lekalo.test`,
        role: Role.ADMIN,
        firstName: "CAD",
        lastName: "Editor",
      },
    });
    adminToken = signAccessToken({
      sub: adminUser.id,
      email: adminUser.email,
      role: adminUser.role,
      sessionId: `stage20-sess-${ts}`,
    });

    const project = await prisma.garmentProject.create({
      data: {
        title: "Stage 20 Interactive CAD Test Project",
        slug: `stage20-cad-test-${ts}`,
        category: "ЮБКИ",
        constructionType: "Прямая юбка",
        baseSize: "44",
        baseHeight: "164-170",
        authorId: adminUser.id,
      },
    });
    testProjectId = project.id;

    // Draft baseline skirt so we test real parametric pieces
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
    testPieceId = draftRes.json().data.savedPieces[0].id;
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

  await t.test("1. Millimeter precision, grid snap, edge projection & Bezier curves", () => {
    assert.equal(roundMm(123.456), 123.46);
    assert.equal(snapMm(12.7, 5), 15);
    assert.equal(snapMm(12.7, 1), 13);
    assert.equal(snapMm(12.74, 0), 12.74);

    const rect: CadPieceGeometry = {
      points: [
        { id: "p1", x: 0, y: 0, type: "CORNER" },
        { id: "p2", x: 200, y: 0, type: "CORNER" },
        { id: "p3", x: 200, y: -300, type: "CORNER" },
        { id: "p4", x: 0, y: -300, type: "CORNER" },
      ],
      seamAllowanceMm: 10,
      grainline: { x1: 100, y1: -50, x2: 100, y2: -250 },
      notches: [],
      internalLines: [],
    };

    assert.equal(computeAreaMm2(rect.points), 60000);
    assert.equal(computePerimeterMm(rect.points), 1000);
    assert.equal(hasSelfIntersections(rect.points), false);

    // Project point onto top edge (0,0)-(200,0)
    const proj = projectPointOntoContour(rect.points, { x: 100, y: 8 });
    assert.ok(proj);
    assert.equal(proj!.segmentIndex, 0);
    assert.equal(proj!.projected.x, 100);
    assert.equal(proj!.projected.y, 0);
    assert.equal(proj!.distanceMm, 8);

    // Toggle Bezier smooth vertex and verify SVG path emits cubic 'C'
    const curvedPts = toggleVertexSmooth(rect.points, 1);
    assert.equal(curvedPts[1].type, "SMOOTH");
    assert.ok(curvedPts[1].cpIn);
    assert.ok(curvedPts[1].cpOut);
    const svgPath = buildContourSvgPath(curvedPts, 40);
    assert.ok(svgPath.includes(" C "), "Expected cubic Bezier C command in SVG path");

    // Translate entire piece coherently
    const moved = translatePieceGeometry(rect, 25, -15);
    assert.equal(moved.points[0].x, 25);
    assert.equal(moved.points[0].y, -15);
    assert.equal(moved.grainline?.x1, 125);
    assert.equal(moved.grainline?.y1, -65);

    // Seam allowance expansion
    const seamContour = computeSeamAllowanceContour(rect.points, 15);
    assert.ok(computeAreaMm2(seamContour) > computeAreaMm2(rect.points));
    assert.equal(distMm({ x: 0, y: 0 }, { x: 30, y: 40 }), 50);
  });

  await t.test("2. Real-time self-intersection detection blocks invalid bowtie polygons", () => {
    const bowtie: CadPieceGeometry = {
      points: [
        { x: 0, y: 0 },
        { x: 200, y: -200 },
        { x: 200, y: 0 },
        { x: 0, y: -200 },
      ],
      seamAllowanceMm: 10,
    };
    const val = validatePieceGeometry(bowtie);
    assert.equal(val.hasSelfIntersections, true);
    assert.equal(val.isValid, false);
    assert.ok(val.errors.length > 0);
  });

  await t.test("3. Backend PATCH rejects self-intersecting & <3-point contours (HTTP 400)", async () => {
    const bowtieRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/constructor/pieces/${testPieceId}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        geometryJson: {
          points: [
            { x: 0, y: 0 },
            { x: 200, y: -200 },
            { x: 200, y: 0 },
            { x: 0, y: -200 },
          ],
          seamAllowanceMm: 15,
        },
        changeReason: "Invalid bowtie test",
      },
    });
    assert.equal(bowtieRes.statusCode, 400);

    const twoPtRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/constructor/pieces/${testPieceId}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        geometryJson: {
          points: [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
          ],
          seamAllowanceMm: 10,
        },
      },
    });
    assert.equal(twoPtRes.statusCode, 400);
  });

  await t.test("4. Backend PATCH saves edited geometry, records revisionHistory & triggers Gatekeeper", async () => {
    const beforePiece = await prisma.patternPiece.findUnique({ where: { id: testPieceId } });
    assert.ok(beforePiece);
    const beforeGeom = beforePiece!.geometryJson as any;
    const origArea = beforePiece!.areaMm2;

    // Modify geometry: add Bezier handles, add notch, add SEW_LINE internal line, change seamAllowance to 20mm
    const editedPoints = beforeGeom.points.map((p: any, idx: number) =>
      idx === 0 ? { ...p, x: p.x + 5, type: "SMOOTH", cpIn: { x: p.x + 2, y: p.y }, cpOut: { x: p.x + 8, y: p.y } } : p
    );
    const editedNotches = [
      ...(beforeGeom.notches || []),
      { id: "notch_stage20", x: 100, y: 0, type: "SINGLE", name: "Контрольная надсечка Stage 20", angleRad: 1.57 },
    ];
    const editedInternalLines = [
      ...(beforeGeom.internalLines || []),
      {
        id: "sew_stage20",
        name: "Внутренняя линия стачивания",
        role: "SEW_LINE",
        points: [
          { x: 50, y: -100 },
          { x: 150, y: -100 },
        ],
      },
    ];

    const saveRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/constructor/pieces/${testPieceId}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        geometryJson: {
          ...beforeGeom,
          points: editedPoints,
          seamAllowanceMm: 20,
          notches: editedNotches,
          internalLines: editedInternalLines,
        },
        changeReason: "Stage 20 interactive edit",
      },
    });
    assert.equal(saveRes.statusCode, 200);
    const updated = saveRes.json().data;
    assert.equal(updated.geometryJson.seamAllowanceMm, 20);
    assert.ok(Array.isArray(updated.geometryJson.revisionHistory));
    assert.equal(updated.geometryJson.revisionHistory.length, 1);
    assert.equal(updated.geometryJson.revisionHistory[0].changeReason, "Stage 20 interactive edit");
    assert.notEqual(updated.areaMm2, origArea);

    // Verify Production Gatekeeper invalidated prior revision (SUPERSEDED)
    const revs = await prisma.gradedPieceRevision.findMany({ where: { pieceId: testPieceId } });
    assert.ok(revs.length > 0);
    assert.ok(revs.every((r) => r.status === "SUPERSEDED"));

    // Export updated PDF A4 and DXF to confirm exporters work cleanly on edited geometry
    const pdfRes = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/projects/${testProjectId}/export`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { format: "PDF_A4", sizeCode: "44", heightCode: "164-170", allowDemoExport: true },
    });
    assert.equal(pdfRes.statusCode, 201);
    assert.ok(pdfRes.json().data.base64.length > 500);

    const dxfRes = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/projects/${testProjectId}/export`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { format: "DXF", sizeCode: "44", heightCode: "164-170", allowDemoExport: true },
    });
    assert.equal(dxfRes.statusCode, 201);
    assert.ok(dxfRes.json().data.content.includes("ENTITIES"));
  });

  await t.test("5. Server Revision Restore rolls back piece to exact previous geometry", async () => {
    const restoreRes = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/pieces/${testPieceId}/restore-revision`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { revisionIndex: 1 },
    });
    assert.equal(restoreRes.statusCode, 201);

    const reloaded = await prisma.patternPiece.findUnique({ where: { id: testPieceId } });
    assert.ok(reloaded);
    const geom = reloaded!.geometryJson as any;
    assert.equal(geom.seamAllowanceMm, 15); // restored from 20 back to 15!
  });
});
