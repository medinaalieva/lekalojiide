import { strict as assert } from "assert";
import * as crypto from "node:crypto";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { PhysicalValidationService } from "../src/modules/constructor/validation/physical-validation.service";
import { TechPackService } from "../src/modules/constructor/tech-pack/tech-pack.service";
import { prisma } from "../src/lib/prisma";

async function main() {
  const constructorService = new ConstructorService();
  const pvService = new PhysicalValidationService(prisma);
  const techPackService = new TechPackService(prisma);

  const validSha = crypto.createHash("sha256").update("skirt-44-pdf-v1").digest("hex");
  let projectId: string | null = null;

  const validMeasurements = [
    { key: "scale_square_x", label: "Контрольный квадрат X", expectedMm: 100, actualMm: 100.2, toleranceMm: 0.5 },
    { key: "waist_half", label: "Полуобхват талии", expectedMm: 360, actualMm: 361, toleranceMm: 3.0 },
    { key: "hip_half", label: "Полуобхват бёдер", expectedMm: 500, actualMm: 499, toleranceMm: 4.0 },
    { key: "front_length", label: "Длина переда", expectedMm: 600, actualMm: 601, toleranceMm: 4.0 },
  ];

  const validPhotos = [
    { role: "SCALE_SQUARE" as const, url: "/uploads/validations/skirt44-square.jpg", caption: "Квадрат 100x100" },
    { role: "FRONT" as const, url: "/uploads/validations/skirt44-front.jpg", caption: "Вид спереди" },
    { role: "SIDE" as const, url: "/uploads/validations/skirt44-side.jpg", caption: "Вид сбоку" },
    { role: "BACK" as const, url: "/uploads/validations/skirt44-back.jpg", caption: "Вид сзади" },
  ];

  const tests: Array<{ name: string; fn: () => Promise<void> }> = [
    {
      name: "1. Fresh SKIRT 44 project starts as ALGORITHMIC_VERIFIED and transitions to PHYSICAL_TEST_PENDING",
      fn: async () => {
        const project = await constructorService.createProject({
          title: `Task 30 Skirt 44 Validation ${Date.now()}`,
          category: "SKIRT",
          constructionType: "PARAMETRIC",
          baseSize: "44",
          baseHeight: "164-170",
        });
        projectId = project.id;

        await constructorService.draftSkirtPattern(project.id, {
          waistHalfGirthMm: 350,
          hipHalfGirthMm: 480,
          skirtLengthMm: 600,
          hipHeightMm: 195,
          replaceExistingPieces: true,
        });

        const initial = await pvService.listValidations(project.id);
        assert.equal(initial.currentStatus, "ALGORITHMIC_VERIFIED");

        const pending = await pvService.submitValidation(project.id, {
          generatorType: "SKIRT",
          size: "44",
          patternVersion: "1.0",
          tester: "Алиева Медина",
          fabric: "Бязь хлопковая 150 г/м²",
          measurements: [],
          requestedStatus: "PHYSICAL_TEST_PENDING",
          comments: "Лекала распечатаны, начат раскрой макета.",
          evidencePhotos: [],
          pdfPatternReference: { fileName: "task29_skirt_44_tiled_a4.pdf", sha256: validSha },
        });
        assert.equal(pending.status, "PHYSICAL_TEST_PENDING");
        assert.equal(pending.result, "PENDING");
      },
    },
    {
      name: "2. Anti-fake guards block PHYSICALLY_VERIFIED on bot tester, missing photos, bad URL, or out-of-tolerance measurement",
      fn: async () => {
        assert.ok(projectId);

        // 2a. Placeholder tester ("auto") MUST be rejected
        await assert.rejects(
          () =>
            pvService.submitValidation(projectId!, {
              generatorType: "SKIRT",
              size: "44",
              patternVersion: "1.0",
              tester: "auto",
              fabric: "Бязь 150 г/м²",
              measurements: validMeasurements,
              requestedStatus: "PHYSICALLY_VERIFIED",
              comments: "Попытка автоматического утверждения без технолога.",
              evidencePhotos: validPhotos,
              pdfPatternReference: { fileName: "skirt44.pdf", sha256: validSha },
            }),
          /отклонён/i
        );

        // 2b. Missing BACK photo MUST be rejected
        await assert.rejects(
          () =>
            pvService.submitValidation(projectId!, {
              generatorType: "SKIRT",
              size: "44",
              patternVersion: "1.0",
              tester: "Алиева Медина",
              fabric: "Бязь 150 г/м²",
              measurements: validMeasurements,
              requestedStatus: "PHYSICALLY_VERIFIED",
              comments: "Неполный комплект фото без вида сзади.",
              evidencePhotos: validPhotos.slice(0, 3),
              pdfPatternReference: { fileName: "skirt44.pdf", sha256: validSha },
            }),
          /отклонён/i
        );

        // 2c. Unsafe javascript: URL MUST be rejected
        await assert.rejects(
          () =>
            pvService.submitValidation(projectId!, {
              generatorType: "SKIRT",
              size: "44",
              patternVersion: "1.0",
              tester: "Алиева Медина",
              fabric: "Бязь 150 г/м²",
              measurements: validMeasurements,
              requestedStatus: "PHYSICALLY_VERIFIED",
              comments: "Проверка блокировки XSS URL.",
              evidencePhotos: [
                ...validPhotos.slice(0, 3),
                { role: "BACK", url: "javascript:alert(1)" },
              ],
              pdfPatternReference: { fileName: "skirt44.pdf", sha256: validSha },
            }),
          /отклонён/i
        );

        // 2d. Out-of-tolerance scale square (102.0 mm vs 100.0 ± 0.5 mm) MUST be rejected
        await assert.rejects(
          () =>
            pvService.submitValidation(projectId!, {
              generatorType: "SKIRT",
              size: "44",
              patternVersion: "1.0",
              tester: "Алиева Медина",
              fabric: "Бязь 150 г/м²",
              measurements: [
                { key: "scale_square_x", label: "Квадрат X", expectedMm: 100, actualMm: 102.0, toleranceMm: 0.5 },
                ...validMeasurements.slice(1),
              ],
              requestedStatus: "PHYSICALLY_VERIFIED",
              comments: "Квадрат печати вышел за допуск.",
              evidencePhotos: validPhotos,
              pdfPatternReference: { fileName: "skirt44.pdf", sha256: validSha },
            }),
          /отклонён/i
        );
      },
    },
    {
      name: "3. PHYSICAL_TEST_FAILED records out-of-tolerance trial; complete evidence transitions to PHYSICALLY_VERIFIED & syncs Tech Pack",
      fn: async () => {
        assert.ok(projectId);

        const failedRec = await pvService.submitValidation(projectId!, {
          generatorType: "SKIRT",
          size: "44",
          patternVersion: "1.0",
          tester: "Алиева Медина",
          fabric: "Бязь 150 г/м²",
          measurements: [
            { key: "scale_square_x", label: "Квадрат X", expectedMm: 100, actualMm: 101.8, toleranceMm: 0.5 },
          ],
          requestedStatus: "PHYSICAL_TEST_FAILED",
          comments: "Принтер напечатал с масштабом 101.8%, требуется перепечать.",
          evidencePhotos: [validPhotos[0]],
          pdfPatternReference: { fileName: "skirt44.pdf", sha256: validSha },
        });
        assert.equal(failedRec.status, "PHYSICAL_TEST_FAILED");
        assert.equal(failedRec.result, "FAIL");
        assert.equal(failedRec.measurements[0].passed, false);

        // Complete valid physical verification trial
        const verifiedRec = await pvService.submitValidation(projectId!, {
          generatorType: "SKIRT",
          size: "44",
          patternVersion: "1.0",
          tester: "Алиева Медина (Технолог)",
          fabric: "Хлопковая бязь 150 г/м² (декатирована)",
          measurements: validMeasurements,
          requestedStatus: "PHYSICALLY_VERIFIED",
          comments: "Отшит макет 44 размера. Все промеры в допуске, баланс и посадка пояса подтверждены.",
          evidencePhotos: validPhotos,
          pdfPatternReference: { fileName: "task29_skirt_44_tiled_a4.pdf", sha256: validSha },
        });
        assert.equal(verifiedRec.status, "PHYSICALLY_VERIFIED");
        assert.equal(verifiedRec.result, "PASS");
        assert.ok(verifiedRec.measurements.every((m) => m.passed));

        // Verify TechPackService recognizes the verified protocol
        const tp = await techPackService.assembleTechPack(projectId!);
        assert.equal(tp.productionStatus, "PHYSICALLY_VERIFIED");
        assert.equal(tp.statusBreakdown.hasPhysicalVerification, true);
      },
    },
  ];

  let passed = 0;
  try {
    for (const t of tests) {
      try {
        await t.fn();
        console.log(`✅ PASS: ${t.name}`);
        passed++;
      } catch (err: any) {
        console.error(`❌ FAIL: ${t.name}`);
        console.error(err?.stack || err);
        process.exitCode = 1;
      }
    }
  } finally {
    if (projectId) {
      await prisma.patternPiece.deleteMany({ where: { projectId } });
      await prisma.constructorAuditLog.deleteMany({ where: { projectId } });
      await prisma.garmentProject.delete({ where: { id: projectId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }

  console.log(`\nTask 30 Physical Validation Workflow Suite: ${passed}/${tests.length} passed.`);
  if (passed !== tests.length) process.exit(1);
}

main();
