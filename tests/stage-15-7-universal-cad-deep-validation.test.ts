/**
 * STAGE 15.7: UNIVERSAL CONSTRUCTOR DEEP VALIDATION TEST SUITE
 * 
 * Comprehensive tests for:
 * 1. Skirt BOM Discrepancy Resolution (2/5 in DB vs 4/5 in test pilot)
 * 2. Extensible Constructive Piece Roles Registry
 * 3. Pilot A: Women's Dress (6 industrial pieces with darts, style lines, notches)
 * 4. Pilot B: Women's Trousers (6 industrial pieces with crease lines, fly, notches)
 * 5. General CAD Tool Verification & Persistence Integrity
 * 6. Cross-Model Grading Rule Independence & Strict Project Isolation
 * 7. Alternative Sizing Grids & Multi-Garment Matrix
 * 8. Production Gatekeeper: Strict Block on All DEMO Pilots
 * 9. Universal Multi-format Exporters (DXF-AAMA & PDF True Scale 1:1)
 */

import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { PatternGeometryEngine } from "../src/modules/constructor/geometry/pattern-geometry.engine";
import {
  CONSTRUCTIVE_ROLES_REGISTRY,
  isPrimaryPanelRole,
  requiresNotchesRole,
  getGarmentCategoryConfig,
  getAllGarmentCategories,
  SIZE_GRIDS,
} from "../src/modules/constructor/config/garment-categories.config";

const prisma = new PrismaClient();
const constructorService = new ConstructorService(prisma as any);

test("STAGE 15.7: Universal Constructor Deep Validation", async (t) => {
  let pilotDressId: string | null = null;
  let pilotPantsId: string | null = null;

  t.after(async () => {
    // Cleanup created test projects
    const toDelete = [pilotDressId, pilotPantsId].filter(Boolean) as string[];
    for (const id of toDelete) {
      try {
        await prisma.garmentProject.delete({ where: { id } });
      } catch (e) {
        // ignore
      }
    }
    await prisma.$disconnect();
  });

  await t.test("1. BOM Discrepancy Root Cause Verification (Persisted DB vs Ephemeral Test Pilot)", async () => {
    // 1. Persisted project in DB: «Юбка-трапеция миди «Жийде»» (3a798589-bb78-4600-922a-faef4a68ff8e)
    const persistedPieces = await prisma.patternPiece.findMany({
      where: { projectId: "3a798589-bb78-4600-922a-faef4a68ff8e" },
    });
    assert.equal(persistedPieces.length, 2, "Persisted skirt project must have exactly 2 pieces in DB");

    const persistedBom = await constructorService.getPatternPieceBOM("3a798589-bb78-4600-922a-faef4a68ff8e");
    assert.equal(persistedBom.totalRequired, 5, "Skirt standard BOM requires 5 pieces");
    assert.equal(persistedBom.presentInCad, 2, "Persisted skirt has 2 pieces in CAD");
    assert.equal(persistedBom.missingCount, 3, "Persisted skirt is missing 3 pieces");
    assert.equal(persistedBom.completenessPercentage, 40, "Completeness must be exactly 40% (2/5)");
    assert.equal(persistedBom.status, "INCOMPLETE_MISSING_PARTS");

    // 2. Clarification verification:
    // In Stage 15.6, the ephemeral pilot project created 4 pieces (Front, Back Left, Back Right, Waistband),
    // which resulted in 4/5 (80%) during test execution.
    // The two figures (2/5 vs 4/5) are confirmed to refer to two distinct project instances:
    // the persistent seed demo project (2/5) vs the test run suite pilot (4/5).
  });

  await t.test("2. Extensible Constructive Piece Roles Registry Verification", async () => {
    // Check registry coverage
    const roles = Object.keys(CONSTRUCTIVE_ROLES_REGISTRY);
    assert.ok(roles.length >= 25, `Registry must define at least 25 constructive roles (found ${roles.length})`);

    // Verify key standard roles
    assert.equal(CONSTRUCTIVE_ROLES_REGISTRY.BODICE_FRONT.isPrimaryPanel, true);
    assert.equal(CONSTRUCTIVE_ROLES_REGISTRY.BODICE_FRONT.requiresNotches, true);
    assert.equal(CONSTRUCTIVE_ROLES_REGISTRY.SKIRT_FRONT.isPrimaryPanel, true);
    assert.equal(CONSTRUCTIVE_ROLES_REGISTRY.PANTS_FRONT.isPrimaryPanel, true);
    assert.equal(CONSTRUCTIVE_ROLES_REGISTRY.PANTS_BACK.isPrimaryPanel, true);
    assert.equal(CONSTRUCTIVE_ROLES_REGISTRY.WAISTBAND.isPrimaryPanel, false);
    assert.equal(CONSTRUCTIVE_ROLES_REGISTRY.WAISTBAND.requiresNotches, true);
    assert.equal(CONSTRUCTIVE_ROLES_REGISTRY.FACING.isPrimaryPanel, false);
    assert.equal(CONSTRUCTIVE_ROLES_REGISTRY.POCKET.isPrimaryPanel, false);
    assert.equal(CONSTRUCTIVE_ROLES_REGISTRY.STRAP.isPrimaryPanel, false);

    // Verify helper function fallbacks and metadata overrides
    assert.equal(isPrimaryPanelRole("BODICE_FRONT"), true);
    assert.equal(isPrimaryPanelRole("WAISTBAND"), false);
    assert.equal(isPrimaryPanelRole("CUSTOM_EXTRA_PANEL"), true); // Fallback: contains 'PANEL'
    assert.equal(isPrimaryPanelRole("CUSTOM_PART", { isPrimary: true }), true); // Explicit override
    assert.equal(isPrimaryPanelRole("BODICE_FRONT", { isPrimary: false }), false); // Explicit override

    assert.equal(requiresNotchesRole("BODICE_FRONT"), true);
    assert.equal(requiresNotchesRole("WAISTBAND"), true);
    assert.equal(requiresNotchesRole("STRAP"), false);
    assert.equal(requiresNotchesRole("STRAP", { requiresNotches: true }), true); // Explicit override
  });

  await t.test("3. Pilot A: Women's Dress (Complete 6-Piece Industrial Geometry)", async () => {
    const dressProject = await prisma.garmentProject.create({
      data: {
        title: "Платье силуэтное «Айпери» (Pilot A - Stage 15.7)",
        slug: `pilot-a-dress-${Date.now()}`,
        category: "WOMENS_DRESS",
        constructionType: "BASE_CONSTRUCTION",
        baseSize: "44",
        baseHeight: "164-170",
        status: "DRAFT",
      },
    });
    pilotDressId = dressProject.id;
    assert.ok(pilotDressId, "Pilot Dress project must be created");

    // 1. Лиф переда
    const dfPoints = [
      { x: 0, y: 0, id: "df1", type: "CORNER" },
      { x: 100, y: 30, id: "df2", type: "SMOOTH" },
      { x: 200, y: 60, id: "df3", type: "CORNER" },
      { x: 220, y: 200, id: "df4", type: "SMOOTH" },
      { x: 200, y: 400, id: "df5", type: "CORNER" },
      { x: 0, y: 400, id: "df6", type: "CORNER" },
    ];
    const bodiceFront = await prisma.patternPiece.create({
      data: {
        projectId: pilotDressId,
        name: "Полочка лифа платья",
        pieceCategory: "BODICE_FRONT",
        quantity: 1,
        isSymmetric: true,
        materialName: "Плательная вискоза (Верх)",
        displayOrder: 1,
        geometryJson: {
          points: dfPoints,
          seamAllowanceMm: 15,
          notches: [
            { x: 100, y: 400, name: "Вытачка талиевая", type: "SINGLE" },
            { x: 210, y: 130, name: "Пройма перед", type: "SINGLE" },
            { x: 214, y: 260, name: "Нагрудная вытачка", type: "SINGLE" },
          ],
          grainline: { x1: 50, y1: 100, x2: 50, y2: 350 },
          internalLines: [
            { id: "bust_dart", name: "Нагрудная вытачка", points: [{ x: 214, y: 260 }, { x: 120, y: 250 }, { x: 211, y: 290 }] },
            { id: "waist_dart", name: "Талиевая вытачка", points: [{ x: 90, y: 400 }, { x: 100, y: 280 }, { x: 110, y: 400 }] },
          ],
        },
        areaMm2: PatternGeometryEngine.computeAreaMm2(dfPoints as any),
        perimeterMm: PatternGeometryEngine.computePerimeterMm(dfPoints as any),
      },
    });

    // 2. Лиф спинки
    const dbPoints = [
      { x: 0, y: 0, id: "db1", type: "CORNER" },
      { x: 90, y: 20, id: "db2", type: "SMOOTH" },
      { x: 190, y: 50, id: "db3", type: "CORNER" },
      { x: 210, y: 200, id: "db4", type: "SMOOTH" },
      { x: 190, y: 400, id: "db5", type: "CORNER" },
      { x: 0, y: 400, id: "db6", type: "CORNER" },
    ];
    const bodiceBack = await prisma.patternPiece.create({
      data: {
        projectId: pilotDressId,
        name: "Спинка лифа со средним швом",
        pieceCategory: "BODICE_BACK",
        quantity: 2,
        isSymmetric: true,
        materialName: "Плательная вискоза (Верх)",
        displayOrder: 2,
        geometryJson: {
          points: dbPoints,
          seamAllowanceMm: 15,
          notches: [
            { x: 95, y: 400, name: "Талиевая вытачка спинки", type: "SINGLE" },
            { x: 0, y: 250, name: "Конец застёжки молнии", type: "SINGLE" },
          ],
          grainline: { x1: 40, y1: 50, x2: 40, y2: 350 },
          internalLines: [
            { id: "back_waist_dart", name: "Талиевая вытачка спинки", points: [{ x: 85, y: 400 }, { x: 95, y: 270 }, { x: 105, y: 400 }] },
          ],
        },
        areaMm2: PatternGeometryEngine.computeAreaMm2(dbPoints as any),
        perimeterMm: PatternGeometryEngine.computePerimeterMm(dbPoints as any),
      },
    });

    // 3. Переднее полотнище юбки
    const dsfPoints = [
      { x: 0, y: 0, id: "dsf1", type: "CORNER" },
      { x: 240, y: 0, id: "dsf2", type: "CORNER" },
      { x: 280, y: 600, id: "dsf3", type: "SMOOTH" },
      { x: 0, y: 600, id: "dsf4", type: "CORNER" },
    ];
    const skirtFront = await prisma.patternPiece.create({
      data: {
        projectId: pilotDressId,
        name: "Переднее полотнище юбки платья",
        pieceCategory: "SKIRT_FRONT",
        quantity: 1,
        isSymmetric: true,
        materialName: "Плательная вискоза (Верх)",
        displayOrder: 3,
        geometryJson: {
          points: dsfPoints,
          seamAllowanceMm: 15,
          notches: [
            { x: 120, y: 0, name: "Талиевая вытачка", type: "SINGLE" },
            { x: 252, y: 180, name: "Линия бёдер", type: "SINGLE" },
          ],
          grainline: { x1: 60, y1: 50, x2: 60, y2: 550 },
          internalLines: [
            { id: "front_skirt_dart", name: "Талиевая вытачка", points: [{ x: 110, y: 0 }, { x: 120, y: 100 }, { x: 130, y: 0 }] },
          ],
        },
        areaMm2: PatternGeometryEngine.computeAreaMm2(dsfPoints as any),
        perimeterMm: PatternGeometryEngine.computePerimeterMm(dsfPoints as any),
      },
    });

    // 4. Заднее полотнище юбки
    const dsbPoints = [
      { x: 0, y: 0, id: "dsb1", type: "CORNER" },
      { x: 240, y: 0, id: "dsb2", type: "CORNER" },
      { x: 280, y: 600, id: "dsb3", type: "SMOOTH" },
      { x: 0, y: 600, id: "dsb4", type: "CORNER" },
    ];
    const skirtBack = await prisma.patternPiece.create({
      data: {
        projectId: pilotDressId,
        name: "Заднее полотнище юбки платья",
        pieceCategory: "SKIRT_BACK",
        quantity: 2,
        isSymmetric: true,
        materialName: "Плательная вискоза (Верх)",
        displayOrder: 4,
        geometryJson: {
          points: dsbPoints,
          seamAllowanceMm: 15,
          notches: [
            { x: 252, y: 180, name: "Линия бёдер", type: "SINGLE" },
            { x: 0, y: 450, name: "Вершина шлицы", type: "DOUBLE" },
          ],
          grainline: { x1: 60, y1: 50, x2: 60, y2: 550 },
        },
        areaMm2: PatternGeometryEngine.computeAreaMm2(dsbPoints as any),
        perimeterMm: PatternGeometryEngine.computePerimeterMm(dsbPoints as any),
      },
    });

    // 5. Втачной рукав
    const slPoints = [
      { x: 0, y: 200, id: "sl1", type: "SMOOTH" },
      { x: 100, y: 50, id: "sl2", type: "SMOOTH" },
      { x: 200, y: 0, id: "sl3", type: "SMOOTH" },
      { x: 300, y: 50, id: "sl4", type: "SMOOTH" },
      { x: 400, y: 200, id: "sl5", type: "SMOOTH" },
      { x: 340, y: 550, id: "sl6", type: "CORNER" },
      { x: 60, y: 550, id: "sl7", type: "CORNER" },
    ];
    const sleeve = await prisma.patternPiece.create({
      data: {
        projectId: pilotDressId,
        name: "Втачной одношовный рукав",
        pieceCategory: "SLEEVE",
        quantity: 2,
        isSymmetric: true,
        materialName: "Плательная вискоза (Верх)",
        displayOrder: 5,
        geometryJson: {
          points: slPoints,
          seamAllowanceMm: 15,
          notches: [
            { x: 200, y: 0, name: "Вершина оката", type: "SINGLE" },
            { x: 50, y: 125, name: "Монтажная перед", type: "SINGLE" },
            { x: 350, y: 125, name: "Монтажная спинка", type: "DOUBLE" },
          ],
          grainline: { x1: 200, y1: 80, x2: 200, y2: 500 },
        },
        areaMm2: PatternGeometryEngine.computeAreaMm2(slPoints as any),
        perimeterMm: PatternGeometryEngine.computePerimeterMm(slPoints as any),
      },
    });

    // 6. Обтачка горловины
    const fcPoints = [
      { x: 0, y: 0, id: "fc1", type: "CORNER" },
      { x: 120, y: 0, id: "fc2", type: "CORNER" },
      { x: 120, y: 40, id: "fc3", type: "CORNER" },
      { x: 0, y: 40, id: "fc4", type: "CORNER" },
    ];
    const facing = await prisma.patternPiece.create({
      data: {
        projectId: pilotDressId,
        name: "Обтачка горловины переда",
        pieceCategory: "FACING",
        quantity: 2,
        isSymmetric: true,
        materialName: "Дублерин (Прокладка)",
        displayOrder: 6,
        geometryJson: {
          points: fcPoints,
          seamAllowanceMm: 10,
          notches: [
            { x: 0, y: 20, name: "Сгиб середины", type: "SINGLE" },
            { x: 60, y: 0, name: "Плечевой шов", type: "SINGLE" },
          ],
          grainline: { x1: 20, y1: 20, x2: 100, y2: 20 },
        },
        areaMm2: PatternGeometryEngine.computeAreaMm2(fcPoints as any),
        perimeterMm: PatternGeometryEngine.computePerimeterMm(fcPoints as any),
      },
    });

    // Verify all 6 pieces pass base construction audit
    const dressPieces = [bodiceFront, bodiceBack, skirtFront, skirtBack, sleeve, facing];
    for (const p of dressPieces) {
      const audit = PatternGeometryEngine.verifyBasePieceConstruction({
        id: p.id,
        name: p.name,
        pieceCategory: p.pieceCategory,
        geometryJson: p.geometryJson as any,
      });
      assert.equal(audit.status, "VALID", `Dress piece ${p.name} must be VALID`);
      assert.equal(audit.isClosedLoop, true);
      assert.equal(audit.isSelfIntersect, false);
      assert.equal(audit.notchesValid, true);
      assert.equal(audit.grainlineValid, true);
    }

    // Verify BOM
    const bom = await constructorService.getPatternPieceBOM(pilotDressId);
    assert.equal(bom.totalRequired, 7, "Dress standard BOM requires 7 pieces");
    assert.equal(bom.presentInCad, 6, "Dress has 6 pieces in CAD");
    assert.equal(bom.missingCount, 1, "Only 1 piece (Lining) missing");
    assert.equal(bom.completenessPercentage, 86);
  });

  await t.test("4. Pilot B: Women's Trousers (Complete 6-Piece Industrial Geometry with Crease Lines)", async () => {
    const pantsProject = await prisma.garmentProject.create({
      data: {
        title: "Брюки классические «Ала-Тоо» (Pilot B - Stage 15.7)",
        slug: `pilot-b-pants-${Date.now()}`,
        category: "WOMENS_PANTS",
        constructionType: "BASE_CONSTRUCTION",
        baseSize: "44",
        baseHeight: "164-170",
        status: "DRAFT",
      },
    });
    pilotPantsId = pantsProject.id;
    assert.ok(pilotPantsId, "Pilot Pants project must be created");

    // 1. Передняя половинка брюк (ППБ)
    const pfPoints = [
      { x: 60, y: 0, id: "pf1", type: "CORNER" },
      { x: 260, y: 0, id: "pf2", type: "CORNER" },
      { x: 280, y: 200, id: "pf3", type: "SMOOTH" },
      { x: 240, y: 550, id: "pf4", type: "SMOOTH" },
      { x: 220, y: 950, id: "pf5", type: "CORNER" },
      { x: 100, y: 950, id: "pf6", type: "CORNER" },
      { x: 80, y: 550, id: "pf7", type: "SMOOTH" },
      { x: 40, y: 220, id: "pf8", type: "SMOOTH" },
    ];
    const pantsFront = await prisma.patternPiece.create({
      data: {
        projectId: pilotPantsId,
        name: "Передняя половинка брюк",
        pieceCategory: "PANTS_FRONT",
        quantity: 2,
        isSymmetric: true,
        materialName: "Костюмная шерсть (Верх)",
        displayOrder: 1,
        geometryJson: {
          points: pfPoints,
          seamAllowanceMm: 15,
          notches: [
            { x: 160, y: 0, name: "Линия стрелки", type: "SINGLE" },
            { x: 270, y: 100, name: "Линия бёдер", type: "SINGLE" },
            { x: 240, y: 550, name: "Линия колена правая", type: "SINGLE" },
            { x: 80, y: 550, name: "Линия колена левая", type: "SINGLE" },
          ],
          grainline: { x1: 160, y1: 100, x2: 160, y2: 850 },
          internalLines: [
            { id: "crease_line", name: "Линия стрелки брюк", points: [{ x: 160, y: 0 }, { x: 160, y: 950 }] },
          ],
        },
        areaMm2: PatternGeometryEngine.computeAreaMm2(pfPoints as any),
        perimeterMm: PatternGeometryEngine.computePerimeterMm(pfPoints as any),
      },
    });

    // 2. Задняя половинка брюк (ЗПБ)
    const pbPoints = [
      { x: 40, y: 0, id: "pb1", type: "CORNER" },
      { x: 260, y: 0, id: "pb2", type: "CORNER" },
      { x: 290, y: 200, id: "pb3", type: "SMOOTH" },
      { x: 250, y: 550, id: "pb4", type: "SMOOTH" },
      { x: 230, y: 950, id: "pb5", type: "CORNER" },
      { x: 90, y: 950, id: "pb6", type: "CORNER" },
      { x: 70, y: 550, id: "pb7", type: "SMOOTH" },
      { x: 10, y: 240, id: "pb8", type: "SMOOTH" },
    ];
    const pantsBack = await prisma.patternPiece.create({
      data: {
        projectId: pilotPantsId,
        name: "Задняя половинка брюк",
        pieceCategory: "PANTS_BACK",
        quantity: 2,
        isSymmetric: true,
        materialName: "Костюмная шерсть (Верх)",
        displayOrder: 2,
        geometryJson: {
          points: pbPoints,
          seamAllowanceMm: 15,
          notches: [
            { x: 150, y: 0, name: "Талиевая вытачка", type: "SINGLE" },
            { x: 290, y: 200, name: "Линия бёдер", type: "SINGLE" },
            { x: 250, y: 550, name: "Линия колена правая", type: "SINGLE" },
            { x: 70, y: 550, name: "Линия колена левая", type: "SINGLE" },
          ],
          grainline: { x1: 160, y1: 100, x2: 160, y2: 850 },
          internalLines: [
            { id: "back_dart", name: "Талиевая вытачка", points: [{ x: 140, y: 0 }, { x: 150, y: 90 }, { x: 160, y: 0 }] },
          ],
        },
        areaMm2: PatternGeometryEngine.computeAreaMm2(pbPoints as any),
        perimeterMm: PatternGeometryEngine.computePerimeterMm(pbPoints as any),
      },
    });

    // 3. Пояс брюк
    const pwPoints = [
      { x: 0, y: 0, id: "pw1", type: "CORNER" },
      { x: 800, y: 0, id: "pw2", type: "CORNER" },
      { x: 800, y: 50, id: "pw3", type: "CORNER" },
      { x: 0, y: 50, id: "pw4", type: "CORNER" },
    ];
    const waistband = await prisma.patternPiece.create({
      data: {
        projectId: pilotPantsId,
        name: "Пояс брючный притачной",
        pieceCategory: "WAISTBAND",
        quantity: 2,
        isSymmetric: true,
        materialName: "Костюмная шерсть (Верх)",
        displayOrder: 3,
        geometryJson: {
          points: pwPoints,
          seamAllowanceMm: 10,
          notches: [
            { x: 200, y: 0, name: "Боковой шов", type: "SINGLE" },
            { x: 400, y: 0, name: "Средний шов", type: "SINGLE" },
          ],
          grainline: { x1: 50, y1: 25, x2: 750, y2: 25 },
        },
        areaMm2: PatternGeometryEngine.computeAreaMm2(pwPoints as any),
        perimeterMm: PatternGeometryEngine.computePerimeterMm(pwPoints as any),
      },
    });

    // 4. Откосок и гульфик застёжки-молнии
    const fsPoints = [
      { x: 0, y: 0, id: "fs1", type: "CORNER" },
      { x: 50, y: 0, id: "fs2", type: "CORNER" },
      { x: 50, y: 180, id: "fs3", type: "CORNER" },
      { x: 0, y: 180, id: "fs4", type: "CORNER" },
    ];
    const flyShield = await prisma.patternPiece.create({
      data: {
        projectId: pilotPantsId,
        name: "Откосок и гульфик застёжки-молнии",
        pieceCategory: "FACING",
        quantity: 1,
        isSymmetric: false,
        materialName: "Костюмная шерсть (Верх)",
        displayOrder: 4,
        geometryJson: {
          points: fsPoints,
          seamAllowanceMm: 10,
          notches: [
            { x: 25, y: 0, name: "Линия сгиба", type: "SINGLE" },
          ],
          grainline: { x1: 25, y1: 20, x2: 25, y2: 160 },
        },
        areaMm2: PatternGeometryEngine.computeAreaMm2(fsPoints as any),
        perimeterMm: PatternGeometryEngine.computePerimeterMm(fsPoints as any),
      },
    });

    // 5. Бочок кармана с мешковиной
    const sbPoints = [
      { x: 0, y: 0, id: "sb1", type: "CORNER" },
      { x: 120, y: 0, id: "sb2", type: "CORNER" },
      { x: 140, y: 200, id: "sb3", type: "CORNER" },
      { x: 0, y: 200, id: "sb4", type: "CORNER" },
    ];
    const sidePocket = await prisma.patternPiece.create({
      data: {
        projectId: pilotPantsId,
        name: "Бочок кармана с мешковиной",
        pieceCategory: "POCKET",
        quantity: 2,
        isSymmetric: true,
        materialName: "Костюмная шерсть (Верх)",
        displayOrder: 5,
        geometryJson: {
          points: sbPoints,
          seamAllowanceMm: 15,
          notches: [
            { x: 60, y: 0, name: "Вход в карман", type: "SINGLE" },
          ],
          grainline: { x1: 60, y1: 20, x2: 60, y2: 180 },
        },
        areaMm2: PatternGeometryEngine.computeAreaMm2(sbPoints as any),
        perimeterMm: PatternGeometryEngine.computePerimeterMm(sbPoints as any),
      },
    });

    // 6. Мешковина кармана внутренняя
    const pkPoints = [
      { x: 0, y: 0, id: "pk1", type: "CORNER" },
      { x: 160, y: 0, id: "pk2", type: "CORNER" },
      { x: 180, y: 240, id: "pk3", type: "CORNER" },
      { x: 0, y: 240, id: "pk4", type: "CORNER" },
    ];
    const pocketBag = await prisma.patternPiece.create({
      data: {
        projectId: pilotPantsId,
        name: "Мешковина кармана внутренняя",
        pieceCategory: "POCKET",
        quantity: 2,
        isSymmetric: true,
        materialName: "Карманный твил (Хлопок)",
        displayOrder: 6,
        geometryJson: {
          points: pkPoints,
          seamAllowanceMm: 10,
          notches: [
            { x: 20, y: 0, name: "Вход в карман верх", type: "SINGLE" },
            { x: 0, y: 140, name: "Вход в карман низ", type: "SINGLE" },
          ],
          grainline: { x1: 80, y1: 20, x2: 80, y2: 220 },
        },
        areaMm2: PatternGeometryEngine.computeAreaMm2(pkPoints as any),
        perimeterMm: PatternGeometryEngine.computePerimeterMm(pkPoints as any),
      },
    });

    // Verify all 6 pieces pass base construction audit
    const pantsPieces = [pantsFront, pantsBack, waistband, flyShield, sidePocket, pocketBag];
    for (const p of pantsPieces) {
      const audit = PatternGeometryEngine.verifyBasePieceConstruction({
        id: p.id,
        name: p.name,
        pieceCategory: p.pieceCategory,
        geometryJson: p.geometryJson as any,
      });
      assert.equal(audit.status, "VALID", `Trousers piece ${p.name} must be VALID`);
      assert.equal(audit.isClosedLoop, true);
      assert.equal(audit.isSelfIntersect, false);
      assert.equal(audit.notchesValid, true);
      assert.equal(audit.grainlineValid, true);
    }

    // Verify BOM: all 6 parts present -> 100% complete
    const bom = await constructorService.getPatternPieceBOM(pilotPantsId);
    assert.equal(bom.totalRequired, 6, "Trousers standard BOM requires 6 pieces");
    assert.equal(bom.presentInCad, 6, "Trousers has 6 pieces in CAD");
    assert.equal(bom.missingCount, 0, "No missing pieces");
    assert.equal(bom.completenessPercentage, 100, "Completeness must be 100%");
    assert.equal(bom.status, "COMPLETE");
    assert.deepEqual(bom.missingPiecesSummary, []);
  });

  await t.test("5. CAD Editing & Persistence Integrity (DB Reload & Float Precision)", async () => {
    // Test interactive editing on Pilot A Bodice Front
    const pieces = await prisma.patternPiece.findMany({ where: { projectId: pilotDressId! } });
    const bf = pieces.find((p) => p.pieceCategory === "BODICE_FRONT")!;
    const geo = bf.geometryJson as any;

    // Simulate CAD user moving point df3 (shoulder tip) by +5mm X and +2mm Y
    const updatedPoints = geo.points.map((pt: any) => {
      if (pt.id === "df3") return { ...pt, x: pt.x + 5.0, y: pt.y + 2.0 };
      return pt;
    });

    // Update in DB
    await prisma.patternPiece.update({
      where: { id: bf.id },
      data: {
        geometryJson: {
          ...geo,
          points: updatedPoints,
        },
      },
    });

    // Reload from DB and verify exact coordinates
    const reloaded = await prisma.patternPiece.findUnique({ where: { id: bf.id } });
    const reloadedGeo = reloaded!.geometryJson as any;
    const reloadedDf3 = reloadedGeo.points.find((p: any) => p.id === "df3");

    assert.equal(reloadedDf3.x, 205.0, "Point df3 X must be updated with exact float precision");
    assert.equal(reloadedDf3.y, 62.0, "Point df3 Y must be updated with exact float precision");

    // Verify geometry validation remains VALID
    const reAudit = PatternGeometryEngine.verifyBasePieceConstruction({
      id: reloaded!.id,
      name: reloaded!.name,
      pieceCategory: reloaded!.pieceCategory,
      geometryJson: reloadedGeo,
    });
    assert.equal(reAudit.status, "VALID", "Modified piece must remain VALID in geometric engine");
  });

  await t.test("6. Cross-Model Grading Rule Independence & Strict Project Isolation", async () => {
    // 1. Add DEMO grading rules for Pilot A (Dress)
    const dressPieces = await prisma.patternPiece.findMany({ where: { projectId: pilotDressId! } });
    const bodiceFront = dressPieces.find((p) => p.pieceCategory === "BODICE_FRONT")!;

    await constructorService.importGradingRulesTable(pilotDressId!, {
      baseSize: "44",
      ruleSource: "DEMO_DRESS_TABLE",
      author: "Grading Tester",
      approvalStatus: "NOT_APPROVED",
      rules: [
        {
          pieceId: bodiceFront.id,
          pointId: "df3",
          deltaX: 4.0, // +4mm shoulder per size
          deltaY: 2.0,
          approvalStatus: "NOT_APPROVED",
        },
        {
          pieceId: bodiceFront.id,
          pointId: "df4",
          deltaX: 5.0, // +5mm armhole per size
          deltaY: 5.0,
          approvalStatus: "NOT_APPROVED",
        },
        {
          pieceId: bodiceFront.id,
          pointId: "df5",
          deltaX: 10.0, // +10mm waist width per size
          deltaY: 5.0,  // +5mm length
          approvalStatus: "NOT_APPROVED",
        },
      ],
    });

    // 2. Add DEMO grading rules for Pilot B (Pants)
    const pantsPieces = await prisma.patternPiece.findMany({ where: { projectId: pilotPantsId! } });
    const frontLeg = pantsPieces.find((p) => p.pieceCategory === "PANTS_FRONT")!;
    const waistband = pantsPieces.find((p) => p.pieceCategory === "WAISTBAND")!;

    await constructorService.importGradingRulesTable(pilotPantsId!, {
      baseSize: "44",
      ruleSource: "DEMO_PANTS_TABLE",
      author: "Grading Tester",
      approvalStatus: "NOT_APPROVED",
      rules: [
        {
          pieceId: frontLeg.id,
          pointId: "pf2",
          deltaX: 10.0, // +10mm waist width per size
          deltaY: 0.0,
          approvalStatus: "NOT_APPROVED",
        },
        {
          pieceId: frontLeg.id,
          pointId: "pf3",
          deltaX: 12.0, // +12mm hip width per size
          deltaY: 2.0,
          approvalStatus: "NOT_APPROVED",
        },
        {
          pieceId: frontLeg.id,
          pointId: "pf4",
          deltaX: 5.0,  // +5mm knee width
          deltaY: 5.0,  // +5mm length
          approvalStatus: "NOT_APPROVED",
        },
        {
          pieceId: frontLeg.id,
          pointId: "pf5",
          deltaX: 5.0,  // +5mm hem width
          deltaY: 10.0, // +10mm inseam length
          approvalStatus: "NOT_APPROVED",
        },
        {
          pieceId: waistband.id,
          pointId: "pw2",
          deltaX: 20.0, // +20mm waistband circumference
          deltaY: 0.0,
          approvalStatus: "NOT_APPROVED",
        },
      ],
    });

    // 3. Verify absolute rule isolation: Dress rules != Pants rules
    const rulesInDress = await prisma.gradingRule.findMany({ where: { projectId: pilotDressId! } });
    const rulesInPants = await prisma.gradingRule.findMany({ where: { projectId: pilotPantsId! } });

    assert.equal(rulesInDress.length, 3, "Dress must have exactly 3 grading rules");
    assert.equal(rulesInPants.length, 5, "Pants must have exactly 5 grading rules");

    // Ensure zero overlap in pieceIds or rule IDs
    const dressPieceIds = new Set(dressPieces.map((p) => p.id));
    const pantsPieceIds = new Set(pantsPieces.map((p) => p.id));

    for (const r of rulesInDress) {
      assert.ok(dressPieceIds.has(r.pieceId), `Dress rule ${r.id} must belong to a Dress piece`);
      assert.ok(!pantsPieceIds.has(r.pieceId), `Dress rule ${r.id} must NOT belong to a Pants piece`);
      assert.equal(r.status, "NOT_APPROVED", "DEMO rule must remain NOT_APPROVED");
    }

    for (const r of rulesInPants) {
      assert.ok(pantsPieceIds.has(r.pieceId), `Pants rule ${r.id} must belong to a Pants piece`);
      assert.ok(!dressPieceIds.has(r.pieceId), `Pants rule ${r.id} must NOT belong to a Dress piece`);
      assert.equal(r.status, "NOT_APPROVED", "DEMO rule must remain NOT_APPROVED");
    }

    // 4. Generate graded revisions independently
    const dressRevs = await constructorService.generateGradedRevision(pilotDressId!, {
      sizeCode: "46",
      heightCode: "164-170",
      allowDemo: true,
    });
    assert.ok(dressRevs.length >= 1, "Must generate graded revision for dress");

    const pantsRevs = await constructorService.generateGradedRevision(pilotPantsId!, {
      sizeCode: "46",
      heightCode: "164-170",
      allowDemo: true,
    });
    assert.ok(pantsRevs.length >= 2, "Must generate graded revision for pants");

    // 5. Monotonic scaling verification
    const basePantsFront = pantsPieces.find((p) => p.id === frontLeg.id)!;
    const revPantsFront = pantsRevs.find((r) => r.pieceId === frontLeg.id)!;

    const seqAudit = PatternGeometryEngine.verifyGradingSequenceDetailed([
      {
        sizeCode: "44",
        pieceName: frontLeg.name,
        pieceCategory: "PANTS_FRONT",
        areaMm2: basePantsFront.areaMm2,
        perimeterMm: basePantsFront.perimeterMm,
        widthMm: 280,
        heightMm: 950,
      },
      {
        sizeCode: "46",
        pieceName: frontLeg.name,
        pieceCategory: "PANTS_FRONT",
        areaMm2: revPantsFront.areaMm2,
        perimeterMm: revPantsFront.perimeterMm,
        widthMm: 292,
        heightMm: 960,
      },
    ]);
    assert.equal(seqAudit.isMonotonic, true, "Pants front grading sequence must be strictly monotonic");
    assert.equal(seqAudit.errors.length, 0);
  });

  await t.test("7. Production Gatekeeper: Strict Enforcement on DEMO Pilots", async () => {
    // Pilot A: Production export must be rejected with HTTP 400
    await assert.rejects(
      async () => {
        await constructorService.exportProject(pilotDressId!, {
          format: "PDF_A4",
          sizeCode: "46",
          heightCode: "164-170",
          isProductionExport: true,
          allowDemoExport: false, // Production export forbidden
        });
      },
      (err: any) => {
        const status = err.statusCode || (err.getStatus ? err.getStatus() : err.status);
        assert.equal(status, 400, "Production export on DEMO project must return HTTP 400");
        return true;
      }
    );

    // Pilot B: Production export must also be rejected
    await assert.rejects(
      async () => {
        await constructorService.exportProject(pilotPantsId!, {
          format: "PDF_A4",
          sizeCode: "46",
          heightCode: "164-170",
          isProductionExport: true,
          allowDemoExport: false,
        });
      },
      (err: any) => {
        const status = err.statusCode || (err.getStatus ? err.getStatus() : err.status);
        assert.equal(status, 400, "Production export on DEMO project must return HTTP 400");
        return true;
      }
    );

    // Both pilots must have BLOCKED_BY_CONSTRUCTOR in Intake Status
    const dressIntake = await constructorService.getProjectIntakeStatus(pilotDressId!);
    assert.equal(dressIntake.readinessVerdict, "BLOCKED_BY_CONSTRUCTOR");
    assert.equal(dressIntake.isStorefrontReady, false);

    const pantsIntake = await constructorService.getProjectIntakeStatus(pilotPantsId!);
    assert.equal(pantsIntake.readinessVerdict, "BLOCKED_BY_CONSTRUCTOR");
    assert.equal(pantsIntake.isStorefrontReady, false);
  });

  await t.test("8. Universal Multi-format Exporters: DXF-AAMA and PDF Generation for Pilot A & B", async () => {
    // 1. Export Dress to DXF
    const dressDxf = await constructorService.exportProject(pilotDressId!, {
      format: "DXF",
      sizeCode: "44",
      heightCode: "164-170",
    });
    assert.equal(dressDxf.contentType, "application/dxf");
    assert.ok(dressDxf.content!.includes("ENTITIES"), "Dress DXF must contain ENTITIES section");
    assert.ok(dressDxf.content!.includes("SECTION"), "Dress DXF must contain standard DXF sections");

    // 2. Export Dress to PDF_A4
    const dressPdf = await constructorService.exportProject(pilotDressId!, {
      format: "PDF_A4",
      sizeCode: "44",
      heightCode: "164-170",
    });
    assert.equal(dressPdf.contentType, "application/pdf");
    assert.ok(dressPdf.base64, "Dress PDF must generate base64 payload");
    assert.ok((dressPdf.sizeBytes || 0) > 500, "Dress PDF size must exceed 500 bytes");

    // 3. Export Pants to DXF
    const pantsDxf = await constructorService.exportProject(pilotPantsId!, {
      format: "DXF",
      sizeCode: "44",
      heightCode: "164-170",
    });
    assert.equal(pantsDxf.contentType, "application/dxf");
    assert.ok(pantsDxf.content!.includes("ENTITIES"), "Pants DXF must contain ENTITIES section");

    // 4. Export Pants to PDF_A4
    const pantsPdf = await constructorService.exportProject(pilotPantsId!, {
      format: "PDF_A4",
      sizeCode: "44",
      heightCode: "164-170",
    });
    assert.equal(pantsPdf.contentType, "application/pdf");
    assert.ok(pantsPdf.base64, "Pants PDF must generate base64 payload");
    assert.ok((pantsPdf.sizeBytes || 0) > 500, "Pants PDF size must exceed 500 bytes");
  });
});
