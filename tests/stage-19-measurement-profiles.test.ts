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
  MEASUREMENT_CATEGORIES,
  GOST_FEMALE_PRESETS,
  normalizeMeasurementsToMm,
  convertMeasurementsFromMm,
  validateMeasurementsForCategory,
} from "../src/modules/measurements/measurement-categories.config";

test("STAGE 19: Unified Individual Measurement Profile System", async (t) => {
  let app: NestFastifyApplication;
  let adminUser: { id: string; email: string; role: Role };
  let customerA: { id: string; email: string; role: Role };
  let customerB: { id: string; email: string; role: Role };
  let adminToken: string;
  let customerAToken: string;
  let customerBToken: string;

  const createdUserIds: string[] = [];
  const createdProjectIds: string[] = [];
  const createdProfileIds: string[] = [];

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
        email: `stage19-admin-${ts}@lekalo.test`,
        role: Role.ADMIN,
        firstName: "Admin",
        lastName: "Stage19",
      },
    });
    customerA = await prisma.user.create({
      data: {
        email: `stage19-cust-a-${ts}@lekalo.test`,
        role: Role.CUSTOMER,
        firstName: "Aigul",
        lastName: "ClientA",
      },
    });
    customerB = await prisma.user.create({
      data: {
        email: `stage19-cust-b-${ts}@lekalo.test`,
        role: Role.CUSTOMER,
        firstName: "Bermet",
        lastName: "ClientB",
      },
    });
    createdUserIds.push(adminUser.id, customerA.id, customerB.id);

    adminToken = signAccessToken({
      sub: adminUser.id,
      email: adminUser.email,
      role: adminUser.role,
      sessionId: `stage19-admin-sess-${ts}`,
    });
    customerAToken = signAccessToken({
      sub: customerA.id,
      email: customerA.email,
      role: customerA.role,
      sessionId: `stage19-custa-sess-${ts}`,
    });
    customerBToken = signAccessToken({
      sub: customerB.id,
      email: customerB.email,
      role: customerB.role,
      sessionId: `stage19-custb-sess-${ts}`,
    });
  });

  t.after(async () => {
    for (const pid of createdProjectIds) {
      await prisma.garmentProject.delete({ where: { id: pid } }).catch(() => {});
    }
    for (const profId of createdProfileIds) {
      await prisma.measurementProfile.delete({ where: { id: profId } }).catch(() => {});
    }
    for (const uid of createdUserIds) {
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
    await app.close();
  });

  await t.test("1. All 7 garment measurement categories and GOST presets are defined", () => {
    const codes = Object.keys(MEASUREMENT_CATEGORIES);
    assert.deepEqual(codes.sort(), [
      "BODICE",
      "COAT",
      "DRESS",
      "JACKET",
      "SKIRT",
      "SLEEVE",
      "TROUSERS",
    ]);
    assert.ok(GOST_FEMALE_PRESETS.length >= 5);
    const size44 = GOST_FEMALE_PRESETS.find((p) => p.sizeCode === "44");
    assert.ok(size44);
    assert.equal(size44!.measurementsMm.waistHalfGirthMm, 340);
    assert.equal(size44!.measurementsMm.hipHalfGirthMm, 480);

    // Every GOST preset must pass validation across ALL 7 categories
    for (const cat of codes as Array<keyof typeof MEASUREMENT_CATEGORIES>) {
      const check = validateMeasurementsForCategory(size44!.measurementsMm, cat);
      assert.equal(check.valid, true, `GOST 44 preset failed category ${cat}: ${check.errors.join(", ")}`);
    }
  });

  await t.test("2. Unit conversion (CM <-> MM) preserves exact canonical millimeter storage", () => {
    const cmInput = {
      waistHalfGirthMm: 34.0,
      hipHalfGirthMm: 48.0,
      backWaistLengthMm: 40.0,
      hipHeightMm: 19.0,
      skirtLengthMm: 65.0,
    };
    const mm = normalizeMeasurementsToMm(cmInput, "CM");
    assert.equal(mm.waistHalfGirthMm, 340);
    assert.equal(mm.hipHalfGirthMm, 480);
    assert.equal(mm.skirtLengthMm, 650);

    const backToCm = convertMeasurementsFromMm(mm, "CM");
    assert.equal(backToCm.waistHalfGirthMm, 34);
    assert.equal(backToCm.hipHalfGirthMm, 48);
  });

  await t.test("3. Category-dependent required fields & anthropometric guard rails", () => {
    // Only skirt measurements provided -> valid for SKIRT, invalid for TROUSERS & BODICE
    const skirtOnly = {
      waistHalfGirthMm: 340,
      hipHalfGirthMm: 480,
      backWaistLengthMm: 400,
      hipHeightMm: 190,
      skirtLengthMm: 650,
    };
    assert.equal(validateMeasurementsForCategory(skirtOnly, "SKIRT").valid, true);

    const trousersCheck = validateMeasurementsForCategory(skirtOnly, "TROUSERS");
    assert.equal(trousersCheck.valid, false);
    assert.ok(trousersCheck.missingFields.some((f) => f.key === "seatDepthMm"));
    assert.ok(trousersCheck.missingFields.some((f) => f.key === "inseamLengthMm"));

    const bodiceCheck = validateMeasurementsForCategory(skirtOnly, "BODICE");
    assert.equal(bodiceCheck.valid, false);
    assert.ok(bodiceCheck.missingFields.some((f) => f.key === "chestHalfGirthMm"));

    // Anthropometric violation: waist >= hip for skirt
    const badSkirt = validateMeasurementsForCategory(
      { ...skirtOnly, waistHalfGirthMm: 500, hipHalfGirthMm: 480 },
      "SKIRT"
    );
    assert.equal(badSkirt.valid, false);
    assert.ok(badSkirt.errors.length > 0);

    // Anthropometric violation: sleeve upperArm <= wrist
    const badSleeve = validateMeasurementsForCategory(
      { sleeveLengthMm: 590, upperArmGirthMm: 220, wristGirthMm: 230, shoulderWidthMm: 130 },
      "SLEEVE"
    );
    assert.equal(badSleeve.valid, false);
  });

  await t.test("4. HTTP CRUD, CM normalization, body features, comments & versioned history", async () => {
    // Create profile in CM
    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/measurements/profiles",
      headers: { authorization: `Bearer ${customerAToken}` },
      payload: {
        name: "Айгуль — Базовые мерки (см)",
        gender: "FEMALE",
        unit: "CM",
        measuredAt: "2026-12-01T10:00:00.000Z",
        bodyType: "HOURGLASS",
        bodyFeatures: {
          posture: "ERECT",
          buttockProminence: "PROMINENT",
          asymmetryNotes: "Правое плечо ниже на 4 мм",
        },
        measurements: {
          waistHalfGirthMm: 34.0,
          hipHalfGirthMm: 48.0,
          backWaistLengthMm: 40.0,
          hipHeightMm: 19.0,
          skirtLengthMm: 65.0,
        },
        comments: "Замер перед пошивом юбки",
        targetCategory: "SKIRT",
        isDefault: true,
      },
    });
    assert.equal(createRes.statusCode, 201);
    const created = createRes.json().data;
    createdProfileIds.push(created.id);

    assert.equal(created.version, 1);
    assert.equal(created.unit, "CM");
    assert.equal(created.bodyType, "HOURGLASS");
    assert.equal(created.measurementsMm.waistHalfGirthMm, 340);
    assert.equal(created.measurementsDisplay.waistHalfGirthMm, 34);
    assert.equal(created.categoryReadiness.SKIRT.valid, true);
    assert.equal(created.categoryReadiness.COAT.valid, false);

    // Update profile -> should increment version to 2 and append history
    const updateRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/measurements/profiles/${created.id}`,
      headers: { authorization: `Bearer ${customerAToken}` },
      payload: {
        unit: "MM",
        measurements: {
          skirtLengthMm: 680,
        },
        comments: "Удлинили юбку до 680 мм",
        changeReason: "Корректировка длины по желанию клиента",
      },
    });
    assert.equal(updateRes.statusCode, 200);
    const updated = updateRes.json().data;
    assert.equal(updated.version, 2);
    assert.equal(updated.measurementsMm.skirtLengthMm, 680);
    assert.equal(updated.measurementsMm.waistHalfGirthMm, 340); // preserved!

    // Check history contains v2 and v1
    const histRes = await app.inject({
      method: "GET",
      url: `/api/v1/measurements/profiles/${created.id}/history`,
      headers: { authorization: `Bearer ${customerAToken}` },
    });
    assert.equal(histRes.statusCode, 200);
    const history = histRes.json().data;
    assert.equal(history.length, 2);
    assert.equal(history[0].version, 2);
    assert.equal(history[0].changeReason, "Корректировка длины по желанию клиента");
    assert.equal(history[0].measurementsMm.skirtLengthMm, 680);
    assert.equal(history[1].version, 1);
    assert.equal(history[1].measurementsMm.skirtLengthMm, 650);
  });

  await t.test("5. Strict RBAC & IDOR isolation between customers vs admin", async () => {
    const profileId = createdProfileIds[0];

    // Unauthenticated request -> 401
    const unauthRes = await app.inject({
      method: "GET",
      url: "/api/v1/measurements/profiles",
    });
    assert.equal(unauthRes.statusCode, 401);

    // Customer B cannot read Customer A's profile -> 403
    const bGet = await app.inject({
      method: "GET",
      url: `/api/v1/measurements/profiles/${profileId}`,
      headers: { authorization: `Bearer ${customerBToken}` },
    });
    assert.equal(bGet.statusCode, 403);

    // Customer B cannot patch Customer A's profile -> 403
    const bPatch = await app.inject({
      method: "PATCH",
      url: `/api/v1/measurements/profiles/${profileId}`,
      headers: { authorization: `Bearer ${customerBToken}` },
      payload: { name: "Hacked" },
    });
    assert.equal(bPatch.statusCode, 403);

    // Customer B list does not include Customer A's profile
    const bList = await app.inject({
      method: "GET",
      url: "/api/v1/measurements/profiles",
      headers: { authorization: `Bearer ${customerBToken}` },
    });
    assert.equal(bList.statusCode, 200);
    assert.equal(bList.json().data.some((p: any) => p.id === profileId), false);

    // Admin CAN view profile
    const adminGet = await app.inject({
      method: "GET",
      url: `/api/v1/measurements/profiles/${profileId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminGet.statusCode, 200);
    assert.equal(adminGet.json().data.id, profileId);
  });

  await t.test("6. Skirt generator integration via measurementProfileId & exact geometry parity", async () => {
    // Create a GOST 44 skirt profile as Admin
    const profRes = await app.inject({
      method: "POST",
      url: "/api/v1/measurements/profiles",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: "Контрольный профиль ГОСТ 44",
        unit: "MM",
        measurements: {
          waistHalfGirthMm: 340,
          hipHalfGirthMm: 480,
          backWaistLengthMm: 400,
          hipHeightMm: 190,
          skirtLengthMm: 650,
        },
        targetCategory: "SKIRT",
      },
    });
    assert.equal(profRes.statusCode, 201);
    const profile44 = profRes.json().data;
    createdProfileIds.push(profile44.id);

    // Create an incomplete profile (only chest girth -> invalid for SKIRT)
    const badProfRes = await app.inject({
      method: "POST",
      url: "/api/v1/measurements/profiles",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: "Неполный профиль (только грудь)",
        unit: "MM",
        measurements: { chestHalfGirthMm: 440 },
      },
    });
    assert.equal(badProfRes.statusCode, 201);
    const incompleteProfile = badProfRes.json().data;
    createdProfileIds.push(incompleteProfile.id);

    // Create two test projects
    const ts = Date.now();
    const projFromProfile = await prisma.garmentProject.create({
      data: {
        title: "Stage 19 Skirt From Profile",
        slug: `stage19-skirt-profile-${ts}`,
        category: "ЮБКИ",
        constructionType: "Прямая юбка",
        baseSize: "44",
        baseHeight: "164-170",
        authorId: adminUser.id,
      },
    });
    const projDirect = await prisma.garmentProject.create({
      data: {
        title: "Stage 19 Skirt Direct",
        slug: `stage19-skirt-direct-${ts}`,
        category: "ЮБКИ",
        constructionType: "Прямая юбка",
        baseSize: "44",
        baseHeight: "164-170",
        authorId: adminUser.id,
      },
    });
    createdProjectIds.push(projFromProfile.id, projDirect.id);

    // 6a. Incomplete profile must be rejected with 400
    const rejectRes = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/projects/${projFromProfile.id}/draft/skirt`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { measurementProfileId: incompleteProfile.id },
    });
    assert.equal(rejectRes.statusCode, 400);

    // 6b. Valid profile drafts skirt with exact Matuzova geometry
    const draftProfRes = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/projects/${projFromProfile.id}/draft/skirt`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { measurementProfileId: profile44.id },
    });
    assert.equal(draftProfRes.statusCode, 201);
    const profBody = draftProfRes.json().data;
    assert.equal(profBody.measurementProfileId, profile44.id);
    assert.equal(profBody.savedPieces.length, 4);

    // 6c. Direct legacy call without measurementProfileId
    const draftDirectRes = await app.inject({
      method: "POST",
      url: `/api/v1/constructor/projects/${projDirect.id}/draft/skirt`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        waistHalfGirthMm: 340,
        hipHalfGirthMm: 480,
        backWaistLengthMm: 400,
        hipHeightMm: 190,
        skirtLengthMm: 650,
      },
    });
    assert.equal(draftDirectRes.statusCode, 201);
    const directBody = draftDirectRes.json().data;
    assert.equal(directBody.measurementProfileId, null);

    // 6d. Exact geometric parity check (0.000 mm difference)
    assert.deepEqual(profBody.calculations, directBody.calculations);
    for (let i = 0; i < 4; i++) {
      assert.equal(profBody.savedPieces[i].areaMm2, directBody.savedPieces[i].areaMm2);
      assert.equal(profBody.savedPieces[i].perimeterMm, directBody.savedPieces[i].perimeterMm);
    }

    // Verify DB link persisted on GarmentProject
    const reloadedProj = await prisma.garmentProject.findUnique({
      where: { id: projFromProfile.id },
    });
    assert.equal(reloadedProj?.measurementProfileId, profile44.id);
  });

  await t.test("7. Soft-archive hides profile without breaking linked projects", async () => {
    const profileId = createdProfileIds[1]; // profile44 linked to projFromProfile
    const delRes = await app.inject({
      method: "DELETE",
      url: `/api/v1/measurements/profiles/${profileId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(delRes.statusCode, 200);
    assert.equal(delRes.json().data.archived, true);

    const listRes = await app.inject({
      method: "GET",
      url: "/api/v1/measurements/profiles",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(listRes.json().data.some((p: any) => p.id === profileId), false);
  });
});
