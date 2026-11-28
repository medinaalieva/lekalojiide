import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { PatternGeometryEngine } from "../src/modules/constructor/geometry/pattern-geometry.engine";
import { getGarmentCategoryConfig } from "../src/modules/constructor/config/garment-categories.config";

const prisma = new PrismaClient();
const constructorService = new ConstructorService(prisma as any);

const CHOLPON_PROJECT_ID = "68b6274e-0a62-4c02-89db-2773b4d3d17d";

test("FIRST REAL GARMENT HANDOFF: CHOLPON PRODUCTION READINESS & INTAKE PIPELINE", async (t) => {
  let testProjectId: string | null = null;

  t.after(async () => {
    if (testProjectId) {
      await prisma.constructorAuditLog.deleteMany({ where: { projectId: testProjectId } });
      await prisma.gradedPieceRevision.deleteMany({ where: { projectId: testProjectId } });
      await prisma.gradingRule.deleteMany({ where: { projectId: testProjectId } });
      await prisma.physicalCalibrationRecord.deleteMany({ where: { projectId: testProjectId } });
      await prisma.rawPatternAsset.deleteMany({ where: { projectId: testProjectId } });
      await prisma.patternPiece.deleteMany({ where: { projectId: testProjectId } });
      await prisma.garmentProject.delete({ where: { id: testProjectId } });
    }
    await prisma.$disconnect();
  });

  await t.test("1. Master BOM Specification: Exactly 13 Unique Pieces, 26 Cut Parts, Material Breakdown", async () => {
    const cholpon = await prisma.garmentProject.findUnique({
      where: { id: CHOLPON_PROJECT_ID },
      include: { pieces: true },
    });
    assert.ok(cholpon, "Пальто «Чолпон» должно существовать в базе данных");

    const categoryConfig = getGarmentCategoryConfig(cholpon.category);
    assert.ok(categoryConfig, "Категория WOMENS_COAT должна быть зарегистрирована");
    const standardBom = categoryConfig.standardBOM || [];

    // 13 unique pattern pieces in BOM
    assert.equal(standardBom.length, 13, "Master BOM спецификации пальто должен содержать ровно 13 уникальных лекал");

    // Shell vs Lining breakdown
    const shellPieces = standardBom.filter((p) => p.materialType === "SHELL");
    const liningPieces = standardBom.filter((p) => p.materialType === "LINING");
    assert.equal(shellPieces.length, 8, "Из основной ткани (SHELL) должно быть 8 уникальных лекал");
    assert.equal(liningPieces.length, 5, "Из подкладочной ткани (LINING) должно быть 5 уникальных лекал");

    // Total cut parts calculation: each piece has quantity 2 (left/right or top/bottom)
    const totalCutParts = standardBom.reduce((sum, p) => sum + (p.quantity || 1), 0);
    assert.equal(totalCutParts, 26, "Всего деталей кроя на одно изделие должно быть ровно 26 шт (13 * 2)");

    const shellCutParts = shellPieces.reduce((sum, p) => sum + (p.quantity || 1), 0);
    const liningCutParts = liningPieces.reduce((sum, p) => sum + (p.quantity || 1), 0);
    assert.equal(shellCutParts, 16, "Деталей кроя из основной ткани: 16 шт");
    assert.equal(liningCutParts, 10, "Деталей кроя из подкладочной ткани: 10 шт");

    // In CAD currently: 4 present, 9 missing
    const bomStatus = await constructorService.getPatternPieceBOM(CHOLPON_PROJECT_ID);
    assert.equal(bomStatus.totalRequired, 13);
    assert.equal(bomStatus.presentInCad, 4);
    assert.equal(bomStatus.missingPiecesCount, 9);
    assert.equal(bomStatus.status, "INCOMPLETE_MISSING_PARTS");

    // Verify 4 present pieces
    const presentNames = cholpon.pieces.map((p) => p.name);
    assert.ok(presentNames.some((n) => n.includes("Полочка")));
    assert.ok(presentNames.some((n) => n.includes("Спинка")));
    assert.ok(presentNames.some((n) => n.includes("Рукав")));
    assert.ok(presentNames.some((n) => n.includes("Воротник")));

    // Verify 9 missing pieces
    assert.equal(bomStatus.missingPiecesSummary.length, 9);
    assert.ok(bomStatus.missingPiecesSummary.includes("Стойка воротника отрезная"));
    assert.ok(bomStatus.missingPiecesSummary.includes("Подборт цельнокроеный / притачной"));
    assert.ok(bomStatus.missingPiecesSummary.includes("Листочка прорезного кармана"));
    assert.ok(bomStatus.missingPiecesSummary.includes("Подзор прорезного кармана"));
    assert.ok(bomStatus.missingPiecesSummary.includes("Подкладка полочки"));
    assert.ok(bomStatus.missingPiecesSummary.includes("Подкладка спинки со складкой"));
    assert.ok(bomStatus.missingPiecesSummary.includes("Подкладка рукава"));
    assert.ok(bomStatus.missingPiecesSummary.includes("Мешковина кармана верхняя"));
    assert.ok(bomStatus.missingPiecesSummary.includes("Мешковина кармана нижняя"));
  });

  await t.test("2. Full Intake Pipeline: Upload -> RawPatternAsset -> SHA-256 -> Import -> Geometry Audit -> Save Revision -> Reload", async () => {
    // Create an isolated test project
    const testProject = await prisma.garmentProject.create({
      data: {
        title: "Test Intake Pipeline Project",
        slug: `test-intake-pipeline-${Date.now()}`,
        category: "WOMENS_COAT",
        constructionType: "TAILORED",
        baseSize: "44",
        baseHeight: "170-176",
        units: "mm",
      },
    });
    testProjectId = testProject.id;

    // 1. Prepare raw DXF content with genuine layer mapping and constructive elements
    const rawDxfContent = [
      "0\nSECTION\n2\nENTITIES",
      // Piece boundary contour (Layer 1 in ASTM / CUT in AAMA)
      "0\nPOLYLINE\n8\n1\n66\n1\n70\n1",
      "0\nVERTEX\n8\n1\n10\n0.0\n20\n0.0",
      "0\nVERTEX\n8\n1\n10\n250.0\n20\n0.0",
      "0\nVERTEX\n8\n1\n10\n250.0\n20\n600.0",
      "0\nVERTEX\n8\n1\n10\n0.0\n20\n600.0",
      "0\nSEQEND",
      // Grainline (Layer 7)
      "0\nLINE\n8\n7\n10\n125.0\n20\n50.0\n11\n125.0\n21\n550.0",
      // V-Notch (Layer 4)
      "0\nPOINT\n8\n4\n10\n250.0\n20\n300.0",
      // Sew Line (Layer 14: stitching guide, NOT cutting contour)
      "0\nLINE\n8\n14\n10\n15.0\n20\n15.0\n11\n235.0\n21\n15.0",
      "0\nENDSEC\n0\nEOF",
    ].join("\n");

    const calculatedSha256 = crypto.createHash("sha256").update(rawDxfContent).digest("hex");
    const calculatedBytes = Buffer.byteLength(rawDxfContent, "utf8");

    // 2. Upload -> RawPatternAsset
    const rawAsset = await constructorService.addRawAsset(testProjectId, {
      originalFileName: "cholpon_front_production_v1.dxf",
      format: "DXF_ASTM",
      fileSizeBytes: calculatedBytes,
      checksumSha256: calculatedSha256,
      units: "mm",
      scale: "1:1",
      version: 1,
      verificationStatus: "PENDING_REVIEW",
      metadataJson: {
        rawContent: rawDxfContent,
        author: "Chief Patternmaker",
        profileId: "ASTM_D6673_10",
      },
    });

    assert.ok(rawAsset.id, "RawPatternAsset must be created with UUID");
    assert.equal(rawAsset.checksumSha256, calculatedSha256, "SHA-256 must match exactly");
    assert.equal(rawAsset.fileSizeBytes, calculatedBytes);
    assert.equal(rawAsset.version, 1);
    assert.equal(rawAsset.verificationStatus, "PENDING_REVIEW");

    // 3. Import -> Parse & Geometry Audit
    const importResult = await constructorService.importRawPatternAsset(
      testProjectId,
      rawAsset.id,
      {
        previewOnly: false,
        replaceExistingPieces: false,
      },
      "system-auditor"
    );

    assert.equal(importResult.createdPiecesCount, 1, "Должна быть импортирована 1 деталь");
    const createdPiece = importResult.createdPieces[0];
    assert.ok(createdPiece.id);

    // Verify Geometry Audit
    const audit = PatternGeometryEngine.auditPiece(createdPiece.geometryJson as any);
    assert.equal(audit.isValid, true, "Геометрия должна быть валидной");
    assert.equal(audit.isClosed, true, "Контур должен быть замкнут");
    assert.equal(audit.hasSelfIntersections, false, "Не должно быть самопересечений");
    assert.ok(audit.areaMm2 > 0, "Площадь Shoelace должна быть больше нуля");
    assert.equal(Math.round(audit.areaMm2), 150000, "Площадь прямоугольника 250x600 мм должна быть 150000 мм2");

    // 4. Save Revision
    // Create base grading rule for the piece
    const rule = await prisma.gradingRule.create({
      data: {
        projectId: testProjectId,
        pieceId: createdPiece.id,
        pointId: "P2",
        pointIndex: 1,
        targetSize: "46",
        heightGroup: "170-176",
        deltaXPerSize: 5.0,
        deltaYPerSize: 2.5,
        status: "APPROVED",
        author: "Chief Patternmaker",
      },
    });
    assert.ok(rule.id);

    // Calculate and save revision for size 46
    const revResult = await constructorService.generateGradedRevision(testProjectId, {
      sizeCode: "46",
      heightCode: "170-176",
      allowDemo: true,
    });
    assert.ok(revResult.length >= 1, "Ревизия градации должна быть создана и сохранена");
    assert.ok(revResult[0].checksumSha256.length === 64, "Хеш ревизии должен быть 64 hex");

    // 5. Reload Raw Asset -> Verify Immutability
    const reloadedRawAsset = await prisma.rawPatternAsset.findUnique({
      where: { id: rawAsset.id },
    });
    assert.ok(reloadedRawAsset);
    assert.equal(reloadedRawAsset.checksumSha256, calculatedSha256, "Оригинальный SHA-256 не должен меняться после импорта и расчета");
    assert.equal(reloadedRawAsset.originalFileName, "cholpon_front_production_v1.dxf");
    assert.equal(reloadedRawAsset.version, 1);
    const meta = reloadedRawAsset.metadataJson as any;
    assert.equal(meta.rawContent, rawDxfContent, "Исходный текст файла в метаданных не должен быть изменён или усечён");
  });

  await t.test("3. Production Variant Matrix: Exactly 16 Variants for Cholpon All Strictly BLOCKED", async () => {
    const matrix = await constructorService.getProductionVariantMatrix(CHOLPON_PROJECT_ID);

    assert.equal(matrix.totalVariants, 16, "Матрица пальто «Чолпон» должна содержать ровно 16 вариантов");
    assert.equal(matrix.blockedCount, 16, "Все 16 вариантов должны быть строго заблокированы (BLOCKED)");
    assert.equal(matrix.readyCount, 0, "0 вариантов могут быть допущены к раскрою");

    // Verify all 16 SKUs format: CHOLPON-{SIZE}-{HEIGHT}-{FORMAT}
    const expectedSizes = ["42", "44", "46", "48"];
    const expectedHeights = ["164-170", "170-176"];
    const expectedFormats = ["A4", "PLOTTER_900"];

    const skus = matrix.variants.map((v) => v.sku);
    for (const s of expectedSizes) {
      for (const h of expectedHeights) {
        for (const f of expectedFormats) {
          const expectedSku = `CHOLPON-${s}-${h}-${f}`;
          assert.ok(skus.includes(expectedSku), `SKU ${expectedSku} должен присутствовать в матрице`);
          const variant = matrix.variants.find((v) => v.sku === expectedSku)!;
          assert.equal(variant.exportPermission, "BLOCKED_BY_CONSTRUCTOR");
          assert.ok(variant.blockReasons.length >= 1, `Вариант ${expectedSku} должен иметь блокирующие причины`);
          assert.ok(
            variant.blockReasons.some((r) => r.includes("Комплект лекал неполон")),
            "Должна быть зафиксирована неполнота комплекта лекал"
          );
        }
      }
    }
  });

  await t.test("4. Document Intake & Immutability: Multi-Format Registration with SHA-256 and Author", async () => {
    // Register technical sketch
    const sketchBuffer = Buffer.from("%PDF-1.4 Technical Sketch Front and Back View for Cholpon Coat", "utf8");
    const sketchSha256 = crypto.createHash("sha256").update(sketchBuffer).digest("hex");

    const sketchAsset = await constructorService.addRawAsset(CHOLPON_PROJECT_ID, {
      originalFileName: "cholpon_tech_sketch_v1.pdf",
      format: "TECHNICAL_SKETCH",
      fileSizeBytes: sketchBuffer.length,
      checksumSha256: sketchSha256,
      units: "mm",
      scale: "1:1",
      version: 1,
      verificationStatus: "PENDING_REVIEW",
      allowDuplicate: true,
      metadataJson: {
        rawContent: sketchBuffer.toString("utf-8"),
        documentType: "TECHNICAL_SKETCH",
        author: "Ведущий дизайнер-конструктор",
      },
    });

    assert.ok(sketchAsset.id);
    assert.equal(sketchAsset.checksumSha256, sketchSha256);

    // Verify checklist recognizes the uploaded sketch
    const checklist = await constructorService.getPatternIntakeChecklist(CHOLPON_PROJECT_ID);
    const sketchStep = checklist.checklist.find((c) => c.stepKey === "TECHNICAL_SKETCH");
    assert.ok(sketchStep);
    assert.equal(sketchStep.status, "PRESENT", "Технический рисунок должен определяться как PRESENT после регистрации");
    assert.equal(sketchStep.document?.name, "cholpon_tech_sketch_v1.pdf");
    assert.equal(sketchStep.document?.checksumSha256, sketchSha256);
  });

  await t.test("5. Production Gatekeeper: Cholpon Cannot be Approved or Published while Blockers Exist", async () => {
    // Direct attempt to approve project via service
    await assert.rejects(
      async () => {
        await constructorService.approveAndPublish(CHOLPON_PROJECT_ID, "admin-user-id");
      },
      (err: any) => {
        assert.ok(
          err.message.includes("Проект не готов к публикации на витрине") ||
          err.message.includes("Блокирующие причины"),
          "Gatekeeper должен блокировать утверждение неполного проекта"
        );
        return true;
      }
    );

    const intakeStatus = await constructorService.getProjectIntakeStatus(CHOLPON_PROJECT_ID);
    assert.equal(intakeStatus.readinessVerdict, "BLOCKED_BY_CONSTRUCTOR");
    assert.equal(intakeStatus.isStorefrontReady, false);
    assert.ok(intakeStatus.blockingReasons.length >= 2);
  });

  await t.test("6. Database & Environment Safety: Connection is strictly Local PostgreSQL", async () => {
    const dbUrl = process.env.DATABASE_URL || "";
    assert.ok(
      dbUrl.includes("localhost") || dbUrl.includes("127.0.0.1"),
      "Подключение должно быть строго к локальному серверу PostgreSQL"
    );
    assert.ok(
      !dbUrl.includes("production") && !dbUrl.includes("cloud") && !dbUrl.includes("neon.tech"),
      "Запрещено подключение к внешним и производственным базам данных"
    );

    const adminUsers = await prisma.user.findMany({ where: { role: "ADMIN" } });
    assert.equal(adminUsers.length, 1, "В системе должен быть ровно один администратор");
    assert.equal(adminUsers[0].email, "admin@lekalojiide.com");
  });
});
