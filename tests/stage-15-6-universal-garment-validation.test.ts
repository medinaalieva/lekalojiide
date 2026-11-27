/**
 * STAGE 15.6: UNIVERSAL GARMENT ARCHITECTURE VALIDATION
 * Automated Verification Suite for Multi-Garment Support, Arbitrary Pieces,
 * Project Isolation, Sizing Grids, and Universal CAD Pipeline.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { PatternGeometryEngine } from "../src/modules/constructor/geometry/pattern-geometry.engine";
import {
  GARMENT_CATEGORIES_REGISTRY,
  getGarmentCategoryConfig,
  getAllGarmentCategories,
  SIZE_GRIDS,
  HEIGHT_GROUPS,
} from "../src/modules/constructor/config/garment-categories.config";

const prisma = new PrismaClient();
const constructorService = new ConstructorService(prisma as any);

test("STAGE 15.6: Universal Garment Architecture & Multi-Garment Validation", async (t) => {
  let skirtProjectId: string | null = null;
  let isolatedProjectAId: string | null = null;
  let isolatedProjectBId: string | null = null;

  t.after(async () => {
    // Cleanup created test projects
    const toDelete = [skirtProjectId, isolatedProjectAId, isolatedProjectBId].filter(Boolean) as string[];
    for (const id of toDelete) {
      try {
        await prisma.garmentProject.delete({ where: { id } });
      } catch (e) {
        // ignore cleanup errors
      }
    }
    await prisma.$disconnect();
  });

  await t.test("1. Architecture Audit: 10 Universal Garment Categories Configured in Registry", async () => {
    const categories = getAllGarmentCategories();
    assert.equal(categories.length, 10, "Registry must define exactly 10 universal garment categories");

    const categoryCodes = categories.map((c) => c.category);
    const expected = [
      "WOMENS_COAT",
      "WOMENS_DRESS",
      "WOMENS_SKIRT",
      "WOMENS_PANTS",
      "BLOUSE_SHIRT",
      "BLAZER_JACKET",
      "VEST",
      "JUMPSUIT",
      "SUIT_SET",
      "KIDS_WEAR",
    ];

    for (const exp of expected) {
      assert.ok(categoryCodes.includes(exp), `Category ${exp} must be present in registry`);
      const cfg = getGarmentCategoryConfig(exp);
      assert.ok(cfg.standardBOM.length > 0, `Category ${exp} must define a standard industrial BOM`);
      assert.ok(cfg.defaultSizeGrid.length > 0, `Category ${exp} must define a default size grid`);
    }

    // Verify alias resolution
    assert.equal(getGarmentCategoryConfig("COAT").category, "WOMENS_COAT");
    assert.equal(getGarmentCategoryConfig("DRESS").category, "WOMENS_DRESS");
    assert.equal(getGarmentCategoryConfig("SKIRT").category, "WOMENS_SKIRT");
    assert.equal(getGarmentCategoryConfig("TROUSERS").category, "WOMENS_PANTS");
    assert.equal(getGarmentCategoryConfig("SHIRT").category, "BLOUSE_SHIRT");
    assert.equal(getGarmentCategoryConfig("BLAZER").category, "BLAZER_JACKET");
    assert.equal(getGarmentCategoryConfig("KIDS").category, "KIDS_WEAR");
  });

  await t.test("2. Dynamic BOM Generation: Coat vs Skirt vs Dress vs Pants vs Kids", async () => {
    // Coat Cholpon (13 pieces required)
    const coatBom = await constructorService.getPatternPieceBOM("68b6274e-0a62-4c02-89db-2773b4d3d17d");
    assert.equal(coatBom.totalRequired, 13, "Coat Cholpon BOM must require 13 industrial pieces");
    assert.equal(coatBom.categoryLabel, "Пальто и куртки");
    assert.equal(coatBom.presentInCad, 4);
    assert.equal(coatBom.missingCount, 9);
    assert.equal(coatBom.status, "INCOMPLETE_MISSING_PARTS");

    // Existing Skirt project in DB
    const skirtBom = await constructorService.getPatternPieceBOM("3a798589-bb78-4600-922a-faef4a68ff8e");
    assert.equal(skirtBom.totalRequired, 5, "Skirt BOM must require 5 industrial pieces");
    assert.equal(skirtBom.categoryLabel, "Юбки");
    assert.equal(skirtBom.presentInCad, 2);
    assert.equal(skirtBom.missingCount, 3);
    assert.equal(skirtBom.status, "INCOMPLETE_MISSING_PARTS");

    // Existing Dress project in DB
    const dressBom = await constructorService.getPatternPieceBOM("1e44eda7-21eb-4289-a7df-63c1367c0479");
    assert.equal(dressBom.totalRequired, 7, "Dress BOM must require 7 industrial pieces");
    assert.equal(dressBom.categoryLabel, "Платья и сарафаны");

    // Existing Pants project in DB
    const pantsBom = await constructorService.getPatternPieceBOM("bad12b17-e2e5-490f-8633-d557b515935f");
    assert.equal(pantsBom.totalRequired, 6, "Pants BOM must require 6 industrial pieces");
    assert.equal(pantsBom.categoryLabel, "Брюки и шорты");
  });

  await t.test("3. Arbitrary Pieces & Asymmetric Parts Handling (Second Pilot Garment: Skirt)", async () => {
    // Create new pilot project: «Юбка асимметричная со шлицей и притачным поясом»
    const createdProject = await prisma.garmentProject.create({
      data: {
        title: "Юбка асимметричная со шлицей и притачным поясом (Pilot Skirt)",
        slug: `pilot-skirt-asymmetric-${Date.now()}`,
        category: "WOMENS_SKIRT",
        constructionType: "ASYMMETRIC",
        baseSize: "44",
        baseHeight: "164-170",
        status: "DRAFT",
      },
    });
    skirtProjectId = createdProject.id;
    assert.ok(skirtProjectId, "Skirt project must be created successfully");

    // 1. Переднее полотнище юбки (со сгибом, симметричная)
    const frontPiece = await prisma.patternPiece.create({
      data: {
        projectId: skirtProjectId,
        name: "Переднее полотнище юбки",
        pieceCategory: "SKIRT_FRONT",
        quantity: 1,
        isSymmetric: true,
        materialName: "Костюмная шерсть (Верх)",
        displayOrder: 1,
        geometryJson: {
          points: [
            { x: 0, y: 0, id: "sf1", type: "CORNER" },
            { x: 260, y: 0, id: "sf2", type: "CORNER" },
            { x: 285, y: 650, id: "sf3", type: "SMOOTH" },
            { x: 0, y: 650, id: "sf4", type: "CORNER" },
          ],
          seamAllowanceMm: 15,
          notches: [
            { x: 130, y: 0, name: "Вытачка переда", type: "SINGLE" },
            { x: 266.9, y: 180, name: "Линия бёдер", type: "SINGLE" },
          ],
          grainline: { x1: 50, y1: 50, x2: 50, y2: 600 },
          internalLines: [
            {
              id: "dart_front",
              name: "Вытачка талиевая",
              points: [
                { x: 120, y: 0 },
                { x: 130, y: 100 },
                { x: 140, y: 0 },
              ],
            },
          ],
        },
        areaMm2: 177125.0,
        perimeterMm: 1835.0,
      },
    });

    // 2. Заднее левое полотнище со шлицей (асимметричная, выступ под шлицу 40 мм)
    const backLeftPiece = await prisma.patternPiece.create({
      data: {
        projectId: skirtProjectId,
        name: "Заднее левое полотнище со шлицей",
        pieceCategory: "SKIRT_BACK",
        quantity: 1,
        isSymmetric: false, // ASYMMETRIC
        materialName: "Костюмная шерсть (Верх)",
        displayOrder: 2,
        geometryJson: {
          points: [
            { x: 0, y: 0, id: "sbl1", type: "CORNER" },
            { x: 260, y: 0, id: "sbl2", type: "CORNER" },
            { x: 285, y: 650, id: "sbl3", type: "SMOOTH" },
            { x: 40, y: 650, id: "sbl4", type: "CORNER" }, // Slit 40mm
            { x: 40, y: 400, id: "sbl5", type: "CORNER" }, // Slit upper corner
            { x: 0, y: 400, id: "sbl6", type: "CORNER" },
          ],
          seamAllowanceMm: 15,
          notches: [
            { x: 130, y: 0, name: "Вытачка спинки", type: "SINGLE" },
            { x: 0, y: 200, name: "Конец молнии", type: "SINGLE" },
            { x: 0, y: 400, name: "Вершина шлицы", type: "DOUBLE" },
          ],
          grainline: { x1: 100, y1: 50, x2: 100, y2: 600 },
        },
        areaMm2: 169000.0,
        perimeterMm: 1910.0,
      },
    });

    // 3. Заднее правое полотнище (асимметричная, подзор шлицы)
    const backRightPiece = await prisma.patternPiece.create({
      data: {
        projectId: skirtProjectId,
        name: "Заднее правое полотнище",
        pieceCategory: "SKIRT_BACK",
        quantity: 1,
        isSymmetric: false, // ASYMMETRIC
        materialName: "Костюмная шерсть (Верх)",
        displayOrder: 3,
        geometryJson: {
          points: [
            { x: 0, y: 0, id: "sbr1", type: "CORNER" },
            { x: 260, y: 0, id: "sbr2", type: "CORNER" },
            { x: 285, y: 650, id: "sbr3", type: "SMOOTH" },
            { x: 0, y: 650, id: "sbr4", type: "CORNER" },
          ],
          seamAllowanceMm: 15,
          notches: [
            { x: 130, y: 0, name: "Вытачка спинки", type: "SINGLE" },
            { x: 0, y: 400, name: "Вершина шлицы", type: "DOUBLE" },
          ],
          grainline: { x1: 100, y1: 50, x2: 100, y2: 600 },
        },
        areaMm2: 177125.0,
        perimeterMm: 1835.0,
      },
    });

    // 4. Пояс притачной с переходом под пуговицу (асимметричная деталь)
    const waistbandPiece = await prisma.patternPiece.create({
      data: {
        projectId: skirtProjectId,
        name: "Пояс притачной с переходом под пуговицу",
        pieceCategory: "WAISTBAND",
        quantity: 1,
        isSymmetric: false,
        materialName: "Костюмная шерсть (Верх)",
        displayOrder: 4,
        geometryJson: {
          points: [
            { x: 0, y: 0, id: "wb1", type: "CORNER" },
            { x: 750, y: 0, id: "wb2", type: "CORNER" },
            { x: 750, y: 80, id: "wb3", type: "CORNER" },
            { x: 0, y: 80, id: "wb4", type: "CORNER" },
          ],
          seamAllowanceMm: 10,
          notches: [
            { x: 30, y: 0, name: "Заход под пуговицу", type: "SINGLE" },
            { x: 390, y: 0, name: "Середина переда", type: "SINGLE" },
          ],
          grainline: { x1: 50, y1: 40, x2: 700, y2: 40 },
        },
        areaMm2: 60000.0,
        perimeterMm: 1660.0,
      },
    });

    // Verify geometric engine audits on all 4 pieces
    const auditFront = PatternGeometryEngine.verifyBasePieceConstruction({
      id: frontPiece.id,
      name: frontPiece.name,
      pieceCategory: frontPiece.pieceCategory,
      geometryJson: frontPiece.geometryJson as any,
    });
    assert.equal(auditFront.status, "VALID", "Front skirt piece geometry must be VALID");
    assert.equal(auditFront.isClosedLoop, true);
    assert.equal(auditFront.isSelfIntersect, false);
    assert.equal(auditFront.notchesValid, true);
    assert.equal(auditFront.grainlineValid, true);

    const auditBackLeft = PatternGeometryEngine.verifyBasePieceConstruction({
      id: backLeftPiece.id,
      name: backLeftPiece.name,
      pieceCategory: backLeftPiece.pieceCategory,
      geometryJson: backLeftPiece.geometryJson as any,
    });
    assert.equal(auditBackLeft.status, "VALID", "Asymmetric Back Left piece must be VALID");

    const auditWaistband = PatternGeometryEngine.verifyBasePieceConstruction({
      id: waistbandPiece.id,
      name: waistbandPiece.name,
      pieceCategory: waistbandPiece.pieceCategory,
      geometryJson: waistbandPiece.geometryJson as any,
    });
    assert.equal(auditWaistband.status, "VALID", "Waistband piece must be VALID");

    // Check BOM for new Skirt project: 4 pieces present, 1 lining missing -> 80% complete
    const bomResult = await constructorService.getPatternPieceBOM(skirtProjectId);
    assert.equal(bomResult.totalRequired, 5, "Skirt must require 5 pieces");
    assert.equal(bomResult.presentInCad, 4, "4 pieces must be present in CAD");
    assert.equal(bomResult.missingCount, 1, "Only 1 piece (Lining) must be missing");
    assert.equal(bomResult.completenessPercentage, 80);
    assert.equal(bomResult.status, "INCOMPLETE_MISSING_PARTS");
    assert.deepEqual(bomResult.missingPiecesSummary, ["Подкладка юбки"]);
  });

  await t.test("4. Alternative Sizing Grids: Women's, Men's, and Kids Wear", async () => {
    // Check sizing grid configs
    assert.ok(SIZE_GRIDS.WOMENS_RU.includes("44"));
    assert.ok(SIZE_GRIDS.MENS_RU.includes("50"));
    assert.ok(SIZE_GRIDS.KIDS_HEIGHT_CM.includes("116"));
    assert.ok(SIZE_GRIDS.EU_STANDARD.includes("38"));
    assert.ok(SIZE_GRIDS.LETTER_SIZES.includes("M"));

    // Check Kids Wear category in matrix
    const kidsConfig = getGarmentCategoryConfig("KIDS_WEAR");
    assert.deepEqual(kidsConfig.defaultSizeGrid, ["104", "110", "116", "122", "128", "134"]);
    assert.deepEqual(kidsConfig.defaultHeightGroups, ["STANDARD"]);

    // Test matrix generation on Skirt project: SKU must NOT be CHOLPON
    const matrix = await constructorService.getProductionVariantMatrix(skirtProjectId!);
    assert.ok(matrix.variants.length > 0);
    for (const v of matrix.variants) {
      assert.ok(!v.sku.startsWith("CHOLPON-"), `Skirt SKU ${v.sku} must not start with CHOLPON-`);
      assert.ok(v.sku.includes("PILOT-SKIRT-ASYMMETRIC"), `Skirt SKU must be derived from project slug`);
      assert.equal(v.exportPermission, "BLOCKED_BY_CONSTRUCTOR");
    }
  });

  await t.test("5. Independent Grading: DEMO Grading Rules on Skirt Pieces & Strict Monotonicity", async () => {
    // Import DEMO grading rules for the Skirt project
    const pieces = await prisma.patternPiece.findMany({ where: { projectId: skirtProjectId! } });
    const frontPiece = pieces.find((p) => p.pieceCategory === "SKIRT_FRONT")!;
    const waistbandPiece = pieces.find((p) => p.pieceCategory === "WAISTBAND")!;

    const gradingImport = await constructorService.importGradingRulesTable(skirtProjectId!, {
      baseSize: "44",
      ruleSource: "DEMO_SKIRT_GRADING_TABLE",
      author: "Test Engineer",
      approvalStatus: "NOT_APPROVED", // DEMO
      rules: [
        {
          pieceId: frontPiece.id,
          pointId: "sf2",
          deltaX: 10.0, // +10mm width per size
          deltaY: 5.0,  // +5mm length per size
          approvalStatus: "NOT_APPROVED",
        },
        {
          pieceId: frontPiece.id,
          pointId: "sf3",
          deltaX: 12.0,
          deltaY: 5.0,
          approvalStatus: "NOT_APPROVED",
        },
        {
          pieceId: waistbandPiece.id,
          pointId: "wb2",
          deltaX: 20.0, // +20mm waist circumference per size
          deltaY: 0.0,  // waistband width remains 80mm
          approvalStatus: "NOT_APPROVED",
        },
        {
          pieceId: waistbandPiece.id,
          pointId: "wb3",
          deltaX: 20.0,
          deltaY: 0.0,
          approvalStatus: "NOT_APPROVED",
        },
      ],
    });

    assert.equal(gradingImport.rulesCount, 4);
    assert.equal(gradingImport.approvalStatus, "NOT_APPROVED");

    // Generate graded revisions for target size 46
    const createdRevs = await constructorService.generateGradedRevision(skirtProjectId!, {
      sizeCode: "46",
      heightCode: "164-170",
      allowDemo: true,
    });

    assert.ok(createdRevs.length >= 2, "Must create revisions for skirt pieces");

    // Monotonicity verification via CAD Engine on Front Piece
    const baseFront = pieces.find((p) => p.id === frontPiece.id)!;
    const revFront = createdRevs.find((r) => r.pieceId === frontPiece.id)!;

    const sequenceCheck = PatternGeometryEngine.verifyGradingSequence([
      { sizeCode: "44", areaMm2: baseFront.areaMm2, perimeterMm: baseFront.perimeterMm },
      { sizeCode: "46", areaMm2: revFront.areaMm2, perimeterMm: revFront.perimeterMm },
    ]);
    assert.equal(sequenceCheck.isMonotonic, true, "Grading sequence for front skirt must be strictly monotonic");
    assert.equal(sequenceCheck.violations.length, 0);
  });

  await t.test("6. Production Gatekeeper: Strictly Blocks Export when Rules are DEMO / NOT_APPROVED", async () => {
    // Attempting production export must throw HTTP 400
    await assert.rejects(
      async () => {
        await constructorService.exportProject(skirtProjectId!, {
          format: "PDF",
          sizeCode: "46",
          heightCode: "164-170",
          paperFormat: "A4",
          allowDemoExport: false, // Production export
        });
      },
      (err: any) => {
        const status = err.statusCode || (err.getStatus ? err.getStatus() : err.status);
        assert.equal(status, 400, "Must return HTTP 400 for unapproved export");
        return true;
      }
    );

    // Intake Status API must report BLOCKED_BY_CONSTRUCTOR
    const intakeStatus = await constructorService.getProjectIntakeStatus(skirtProjectId!);
    assert.equal(intakeStatus.readinessVerdict, "BLOCKED_BY_CONSTRUCTOR");
    assert.equal(intakeStatus.isStorefrontReady, false);
    assert.ok(
      intakeStatus.blockingReasons.some((r) => r.includes("неутверждённых правил") || r.includes("NOT_APPROVED")),
      "Must identify unapproved grading rules as a blocker"
    );
  });

  await t.test("7. Project Isolation Verification: Project A (Coat) vs Project B (Skirt)", async () => {
    // Create Project A
    const projA = await prisma.garmentProject.create({
      data: {
        title: "Isolation Test Project A (Coat)",
        slug: `iso-coat-${Date.now()}`,
        category: "WOMENS_COAT",
        constructionType: "BASE_CONSTRUCTION",
        baseSize: "44",
        baseHeight: "170-176",
      },
    });
    isolatedProjectAId = projA.id;

    // Create Project B
    const projB = await prisma.garmentProject.create({
      data: {
        title: "Isolation Test Project B (Skirt)",
        slug: `iso-skirt-${Date.now()}`,
        category: "WOMENS_SKIRT",
        constructionType: "BASE_CONSTRUCTION",
        baseSize: "42",
        baseHeight: "164-170",
      },
    });
    isolatedProjectBId = projB.id;

    // Add piece to A
    const pieceA = await prisma.patternPiece.create({
      data: {
        projectId: isolatedProjectAId,
        name: "Полочка пальто А",
        pieceCategory: "FRONT",
        geometryJson: { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }] },
      },
    });

    // Add piece to B
    const pieceB = await prisma.patternPiece.create({
      data: {
        projectId: isolatedProjectBId,
        name: "Полотнище юбки Б",
        pieceCategory: "SKIRT_FRONT",
        geometryJson: { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 200 }, { x: 0, y: 200 }] },
      },
    });

    // Add rule to A
    await prisma.gradingRule.create({
      data: {
        projectId: isolatedProjectAId,
        pieceId: pieceA.id,
        pointIndex: 0,
        baseSize: "44",
        targetSize: "46",
        heightGroup: "170-176",
        deltaXPerSize: 5.0,
        deltaYPerSize: 5.0,
        status: "APPROVED",
      },
    });

    // Verify isolation:
    // 1. Pieces query for A does NOT return piece from B
    const piecesInA = await prisma.patternPiece.findMany({ where: { projectId: isolatedProjectAId } });
    assert.equal(piecesInA.length, 1);
    assert.equal(piecesInA[0].id, pieceA.id);
    assert.notEqual(piecesInA[0].id, pieceB.id);

    const piecesInB = await prisma.patternPiece.findMany({ where: { projectId: isolatedProjectBId } });
    assert.equal(piecesInB.length, 1);
    assert.equal(piecesInB[0].id, pieceB.id);

    // 2. Rules query for B does NOT return rules from A
    const rulesInB = await prisma.gradingRule.findMany({ where: { projectId: isolatedProjectBId } });
    assert.equal(rulesInB.length, 0, "Project B must have 0 grading rules");

    const rulesInA = await prisma.gradingRule.findMany({ where: { projectId: isolatedProjectAId } });
    assert.equal(rulesInA.length, 1, "Project A must have 1 grading rule");

    // 3. Deleting rules in A does not affect B
    await prisma.gradingRule.deleteMany({ where: { projectId: isolatedProjectAId } });
    const rulesInAAfter = await prisma.gradingRule.findMany({ where: { projectId: isolatedProjectAId } });
    assert.equal(rulesInAAfter.length, 0);

    // 4. Size grids are independent
    assert.equal(projA.baseSize, "44");
    assert.equal(projA.baseHeight, "170-176");
    assert.equal(projB.baseSize, "42");
    assert.equal(projB.baseHeight, "164-170");
  });

  await t.test("8. Universal Exporters: DXF & PDF Generation for Skirt", async () => {
    // Test DXF export for Skirt (base size)
    const dxfResult = await constructorService.exportProject(skirtProjectId!, {
      format: "DXF",
      sizeCode: "44",
      heightCode: "164-170",
    });
    assert.ok(dxfResult.content, "DXF content must be generated");
    assert.equal(dxfResult.contentType, "application/dxf");
    assert.ok(dxfResult.content.includes("SECTION"), "DXF must contain standard DXF header");
    assert.ok(dxfResult.content.includes("ENTITIES"), "DXF must contain ENTITIES section");

    // Test PDF export for Skirt (base size)
    const pdfResult = await constructorService.exportProject(skirtProjectId!, {
      format: "PDF_A4",
      sizeCode: "44",
      heightCode: "164-170",
    });
    assert.equal(pdfResult.contentType, "application/pdf");
    assert.ok(pdfResult.base64, "PDF base64 must be generated");
    assert.ok((pdfResult.sizeBytes || 0) > 500, "PDF size must be greater than 500 bytes");
  });
});
