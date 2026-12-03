import { strict as assert } from "assert";
import * as crypto from "node:crypto";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import fastifyCookie from "@fastify/cookie";
import { AppModule } from "../src/app.module";
import { AppExceptionFilter } from "../src/common/filters/app-exception.filter";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import {
  PhysicalValidationService,
  SUPPORTED_VALIDATION_GENERATORS,
} from "../src/modules/constructor/validation/physical-validation.service";
import { TechPackService } from "../src/modules/constructor/tech-pack/tech-pack.service";
import { GarmentGeneratorRegistry } from "../src/modules/constructor/geometry/generators/generator.registry";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/utils/crypto";

async function main() {
  const constructorService = new ConstructorService();
  const pvService = new PhysicalValidationService(prisma);
  const techPackService = new TechPackService(prisma);

  const validSha = crypto.createHash("sha256").update("task31-audit-pdf").digest("hex");
  const createdProjectIds: string[] = [];
  const createdUserIds: string[] = [];

  // Boot isolated HTTP app for RBAC check on new /physical-validations routes
  const adapter = new FastifyAdapter({ logger: false });
  const app: NestFastifyApplication = await NestFactory.create(AppModule, adapter, { logger: false });
  await app.register(fastifyCookie as any);
  app.setGlobalPrefix("api/v1", { exclude: ["health", "health/ready"] });
  app.useGlobalFilters(new AppExceptionFilter());
  await app.listen(0, "127.0.0.1");
  const port = (app.getHttpServer().address() as { port: number }).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  let passed = 0;
  let total = 0;

  try {
    // 1. Verify all 7 generators are registered in BOTH GarmentGeneratorRegistry and PhysicalValidationService
    total++;
    assert.equal(SUPPORTED_VALIDATION_GENERATORS.length, 7);
    for (const gen of SUPPORTED_VALIDATION_GENERATORS) {
      assert.ok(GarmentGeneratorRegistry.get(gen), `${gen} must be registered in GarmentGeneratorRegistry`);
    }
    console.log("✅ PASS: 1. All 7 generators registered in GarmentGeneratorRegistry & PhysicalValidationService");
    passed++;

    // 2. Audit EACH of the 7 generators end-to-end (NO fake PHYSICALLY_VERIFIED!)
    for (const gen of SUPPORTED_VALIDATION_GENERATORS) {
      total++;
      const project = await constructorService.createProject({
        title: `Task 31 ${gen} Validation Audit ${Date.now()}`,
        category: gen,
        constructionType: "PARAMETRIC",
        baseSize: "44",
        baseHeight: "164-170",
      });
      createdProjectIds.push(project.id);

      await constructorService.draftUniversalGarment(project.id, {
        category: gen,
        replaceExistingPieces: true,
      });

      // 2a. Initial status MUST be ALGORITHMIC_VERIFIED
      const initList = await pvService.listValidations(project.id);
      assert.equal(initList.currentStatus, "ALGORITHMIC_VERIFIED", `${gen}: initial status must be ALGORITHMIC_VERIFIED`);

      // 2b. Reject invalid generatorType typo
      await assert.rejects(
        () =>
          pvService.submitValidation(project.id, {
            generatorType: "UNKNOWN_GARMENT_XYZ",
            size: "44",
            patternVersion: "1.0",
            tester: "Алиева Медина",
            fabric: "Бязь 150 г/м²",
            measurements: [],
            requestedStatus: "PHYSICAL_TEST_PENDING",
            comments: "Проверка отклонения невалидного типа генератора.",
            evidencePhotos: [],
            pdfPatternReference: { fileName: `${gen.toLowerCase()}_44.pdf`, sha256: validSha },
          }),
        /Неподдерживаемый тип генератора/i,
        `${gen}: must reject invalid generatorType`
      );

      // 2c. Create PHYSICAL_TEST_PENDING record preserving size & patternVersion
      const pending = await pvService.submitValidation(project.id, {
        generatorType: gen,
        size: "44",
        patternVersion: "1.0",
        tester: "Алиева Медина",
        fabric: "Макетная бязь 150 г/м²",
        measurements: [
          { key: "scale_square_x", label: "Квадрат 100мм", expectedMm: 100, actualMm: 100.1, toleranceMm: 0.5 },
        ],
        requestedStatus: "PHYSICAL_TEST_PENDING",
        comments: `Начата подготовка физического макета ${gen} размера 44.`,
        evidencePhotos: [],
        pdfPatternReference: { fileName: `${gen.toLowerCase()}_44.pdf`, sha256: validSha },
      });
      assert.equal(pending.generatorType, gen);
      assert.equal(pending.size, "44");
      assert.equal(pending.patternVersion, "1.0");
      assert.equal(pending.status, "PHYSICAL_TEST_PENDING");
      assert.equal(pending.measurements[0].deviationMm, 0.1);
      assert.equal(pending.measurements[0].passed, true);

      // 2d. Reject incomplete PHYSICALLY_VERIFIED (missing mandatory photos & measurements)
      await assert.rejects(
        () =>
          pvService.submitValidation(project.id, {
            generatorType: gen,
            size: "44",
            patternVersion: "1.0",
            tester: "Алиева Медина",
            fabric: "Макетная бязь 150 г/м²",
            measurements: [
              { key: "scale_square_x", label: "Квадрат 100мм", expectedMm: 100, actualMm: 100.0, toleranceMm: 0.5 },
            ],
            requestedStatus: "PHYSICALLY_VERIFIED",
            comments: "Попытка утвердить без 4 фото и полного набора промеров.",
            evidencePhotos: [{ role: "FRONT", url: "/uploads/front.jpg" }],
            pdfPatternReference: { fileName: `${gen.toLowerCase()}_44.pdf`, sha256: validSha },
          }),
        /отклонён/i,
        `${gen}: must block PHYSICALLY_VERIFIED without complete evidence`
      );

      // 2e. Save PHYSICAL_TEST_FAILED with out-of-tolerance deviation
      const failed = await pvService.submitValidation(project.id, {
        generatorType: gen,
        size: "44",
        patternVersion: "1.0",
        tester: "Алиева Медина",
        fabric: "Макетная бязь 150 г/м²",
        measurements: [
          { key: "scale_square_x", label: "Квадрат 100мм", expectedMm: 100, actualMm: 101.5, toleranceMm: 0.5 },
        ],
        requestedStatus: "PHYSICAL_TEST_FAILED",
        comments: `Тест масштаба печати для ${gen} вышел за допуск (+1.5 мм).`,
        evidencePhotos: [{ role: "SCALE_SQUARE", url: "/uploads/square.jpg" }],
        pdfPatternReference: { fileName: `${gen.toLowerCase()}_44.pdf`, sha256: validSha },
      });
      assert.equal(failed.status, "PHYSICAL_TEST_FAILED");
      assert.equal(failed.result, "FAIL");
      assert.equal(failed.measurements[0].deviationMm, 1.5);
      assert.equal(failed.measurements[0].passed, false);

      // 2f. Verify validation history + TechPack + Production Gatekeeper (still NOT PHYSICALLY_VERIFIED!)
      const history = await pvService.listValidations(project.id);
      assert.equal(history.records.length, 2, `${gen}: must persist 2 history records`);
      assert.equal(history.currentStatus, "PHYSICAL_TEST_FAILED");

      const tp = await techPackService.assembleTechPack(project.id);
      assert.equal(tp.statusBreakdown.hasPhysicalVerification, false, `${gen}: TechPack must NOT be physically verified`);
      await assert.rejects(
        () => techPackService.approveForProduction(project.id),
        /PHYSICALLY_VERIFIED/i,
        `${gen}: Gatekeeper must block PRODUCTION_APPROVED`
      );

      console.log(`✅ PASS: Generator ${gen} — initial ALGORITHMIC_VERIFIED, PENDING, invalid blocked, FAILED, history, TechPack & Gatekeeper`);
      passed++;
    }

    // 3. RBAC check on GET/POST /api/v1/constructor/projects/:id/physical-validations
    total++;
    const ts = Date.now();
    const custEmail = `task31-cust-${ts}@test.local`;
    const cust = await prisma.user.create({
      data: {
        email: custEmail,
        passwordHash: await hashPassword("CustPass2026!"),
        firstName: "Cust",
        lastName: "User",
        role: "CUSTOMER",
        isActive: true,
      },
    });
    createdUserIds.push(cust.id);

    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: custEmail, password: "CustPass2026!" }),
    });
    const loginJson: any = await loginRes.json();
    const custToken = loginJson.data?.accessToken || loginJson.accessToken;
    const sampleProjectId = createdProjectIds[0];

    const unauthGet = await fetch(`${baseUrl}/api/v1/constructor/projects/${sampleProjectId}/physical-validations`);
    assert.equal(unauthGet.status, 401, "Unauthenticated GET physical-validations must return 401");

    const custGet = await fetch(`${baseUrl}/api/v1/constructor/projects/${sampleProjectId}/physical-validations`, {
      headers: { Authorization: `Bearer ${custToken}` },
    });
    assert.equal(custGet.status, 403, "CUSTOMER GET physical-validations must return 403");

    const custPost = await fetch(`${baseUrl}/api/v1/constructor/projects/${sampleProjectId}/physical-validations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${custToken}` },
      body: JSON.stringify({ generatorType: "SKIRT" }),
    });
    assert.equal(custPost.status, 403, "CUSTOMER POST physical-validations must return 403");

    console.log("✅ PASS: RBAC enforces 401 (unauth) and 403 (CUSTOMER) on /physical-validations GET & POST");
    passed++;
  } finally {
    for (const pid of createdProjectIds) {
      await prisma.patternPiece.deleteMany({ where: { projectId: pid } });
      await prisma.constructorAuditLog.deleteMany({ where: { projectId: pid } });
      await prisma.garmentProject.delete({ where: { id: pid } }).catch(() => {});
    }
    for (const uid of createdUserIds) {
      await prisma.userSession.deleteMany({ where: { userId: uid } });
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
    await app.close();
    await prisma.$disconnect();
  }

  console.log(`\nTask 31 All-Generators Validation Audit: ${passed}/${total} passed.`);
  if (passed !== total) process.exit(1);
}

main().catch((err) => {
  console.error("❌ FAIL:", err);
  process.exit(1);
});
