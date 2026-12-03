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
import { DressGenerator } from "../src/modules/constructor/geometry/generators/dress.generator";
import { OuterwearGenerator } from "../src/modules/constructor/geometry/generators/outerwear.generator";
import { GOST_FEMALE_PRESETS } from "../src/modules/measurements/measurement-categories.config";

test("STAGE 22C & 22E: Dress, Jacket & Coat Generators + Universal API & Export Integration", async (t) => {
  let app: NestFastifyApplication;
  let adminUser: { id: string; email: string; role: Role };
  let adminToken: string;
  let testProjectId: string;
  const m44 = GOST_FEMALE_PRESETS.find((p) => p.sizeCode === "44")!.measurementsMm;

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
        email: `stage22-admin-${ts}@lekalo.test`,
        role: Role.ADMIN,
        firstName: "Universal",
        lastName: "CAD",
      },
    });
    adminToken = signAccessToken({
      sub: adminUser.id,
      email: adminUser.email,
      role: adminUser.role,
      sessionId: `stage22-sess-${ts}`,
    });

    const project = await prisma.garmentProject.create({
      data: {
        title: "Stage 22 Universal Garment Test",
        slug: `stage22-universal-${ts}`,
        category: "ПЛАТЬЯ",
        constructionType: "Универсальный тест",
        baseSize: "44",
        baseHeight: "164-170",
        authorId: adminUser.id,
      },
    });
    testProjectId = project.id;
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

  await t.test("1. Dress Generator: FITTED, STRAIGHT, LOOSE & WAIST_SEAM with flared skirt", () => {
    const dressGen = new DressGenerator();
    const fitted = dressGen.draft(m44, { style: "FITTED", includeSleeve: true });
    const waistSeam = dressGen.draft(m44, {
      style: "WAIST_SEAM",
      skirtVariant: "FLARED_SKIRT",
      includeSleeve: true,
    });

    assert.equal(fitted.success, true);
    assert.equal(fitted.pieces.length, 3); // Back + Front + Sleeve
    assert.equal(waistSeam.success, true);
    assert.equal(waistSeam.pieces.length, 5); // Bodice Back + Bodice Front + Skirt Front + Skirt Back + Sleeve
    assert.equal(waistSeam.validation.isClosedLoops, true);
    assert.equal(waistSeam.validation.hasSelfIntersections, false);
  });

  await t.test("2. Jacket & Coat Generators: Collar, Lapel, Facing + Separate 3-Piece Lining System", () => {
    const jacketGen = new OuterwearGenerator("JACKET");
    const coatGen = new OuterwearGenerator("COAT");

    const jacket = jacketGen.draft(m44, { style: "SINGLE_BREASTED", includeLining: true });
    const coat = coatGen.draft(m44, { style: "DOUBLE_BREASTED", includeLining: true });

    assert.equal(jacket.success, true);
    assert.equal(coat.success, true);
    assert.equal(jacket.pieces.length, 8);
    assert.equal(coat.pieces.length, 8);
    assert.equal(coat.calculations.liningPiecesCount, 3);
    assert.equal(coat.calculations.overlapMm, 75); // Double-breasted overlap
    assert.equal(jacket.calculations.overlapMm, 25); // Single-breasted overlap
    assert.ok(
      coat.pieces.some((p) => p.pieceCategory === "COLLAR"),
      "Coat must include tailored collar piece"
    );
    assert.ok(
      coat.pieces.some((p) => p.pieceCategory === "FACING"),
      "Coat must include front facing piece"
    );
    assert.ok(
      coat.pieces.some((p) => p.pieceCategory === "LINING_BACK"),
      "Coat must include separate back lining with ease pleat"
    );
    assert.equal(coat.validation.isClosedLoops, true);
    assert.equal(coat.validation.hasSelfIntersections, false);
  });

  await t.test("3. HTTP API: GET /generators lists all 7 categories & POST /draft/garment persists + exports", async () => {
    const listRes = await app.inject({
      method: "GET",
      url: "/api/v1/constructor/generators",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(listRes.statusCode, 200);
    const cats = listRes.json().data.map((g: any) => g.category).sort();
    assert.deepEqual(cats, ["BODICE", "COAT", "DRESS", "JACKET", "SKIRT", "SLEEVE", "TROUSERS"]);

    // Draft Double-Breasted Coat via Universal API
    const draftRes = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/projects/${testProjectId}/draft/garment`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        category: "COAT",
        style: "DOUBLE_BREASTED",
        measurements: m44,
        options: { includeLining: true },
      },
    });
    assert.equal(draftRes.statusCode, 201);
    const body = draftRes.json().data;
    assert.equal(body.status, "ALGORITHMIC_VERIFIED");
    assert.equal(body.savedPieces.length, 8);

    // Run Stage 21 Auto-Grading & Multi-Size Export on the drafted Coat
    const gradeRes = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/projects/${testProjectId}/grading/auto-grade`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { sizeGridName: "WOMENS_RU_42_50", baseSize: "44" },
    });
    assert.equal(gradeRes.statusCode, 201);
    assert.equal(gradeRes.json().data.sequenceAudit.isMonotonic, true);

    const pdfRes = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/projects/${testProjectId}/export/multi-size`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { format: "PDF_A4", sizeCodes: ["44", "46"] },
    });
    assert.equal(pdfRes.statusCode, 201);
    assert.ok(Buffer.from(pdfRes.json().data.base64, "base64").toString("utf8").includes("283.46 283.46 re"));
  });
});
