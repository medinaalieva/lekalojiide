import { strict as assert } from "assert";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { TechPackService } from "../src/modules/constructor/tech-pack/tech-pack.service";
import { prisma } from "../src/lib/prisma";

async function main() {
  const constructorService = new ConstructorService();
  const techPackService = new TechPackService(prisma);

  let projectId: string | null = null;
  let createdCategoryId: string | null = null;
  let createdProductId: string | null = null;

  const tests: Array<{ name: string; fn: () => Promise<void> }> = [
    {
      name: "1. Tech Pack assembly (15 sections), 5-page PDF 1.4 generation & size spec 40-54 CSV",
      fn: async () => {
        const project = await constructorService.createProject({
          title: "Stage 24 Classic Skirt TechPack Test",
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

        const tp = await techPackService.assembleTechPack(project.id);
        assert.equal(tp.productionStatus, "ALGORITHMIC_VERIFIED", "Valid geometry alone -> ALGORITHMIC_VERIFIED");
        assert.ok(tp.cutPieces.length >= 3, "Must include cut pieces");
        assert.ok(tp.technicalSketch.frontOutlines.length >= 1, "Must include front sketch outline");
        assert.ok(tp.technicalSketch.backOutlines.length >= 1, "Must include back sketch outline");
        assert.equal(tp.sizeSpecification.rows.length, 8, "Must generate 8 sizes (40-54)");
        assert.ok(tp.sewingSequence.length >= 5, "Must include sewing sequence");
        assert.ok(tp.qualityControlChecklist.length >= 4, "Must include QC checklist");

        // PDF generation check
        const pdfRes = await techPackService.generateTechPackPdf(project.id);
        const pdfText = pdfRes.pdfBuffer.toString("latin1");
        assert.ok(pdfText.startsWith("%PDF-1.4"), "Valid PDF 1.4 header");
        assert.ok(pdfText.includes("/Count 5"), "Must contain 5 structured Tech Pack pages");
        assert.ok(pdfText.trimEnd().endsWith("%%EOF"), "Valid PDF EOF marker");
        assert.equal(pdfRes.sha256.length, 64, "SHA-256 checksum generated");

        // Size spec CSV export
        const csvRes = await techPackService.exportSizeSpecCsv(project.id);
        assert.ok(csvRes.csv.includes("Size,Bust_mm,Waist_mm,Hips_mm"), "CSV header present");
        assert.ok(csvRes.csv.includes("\n40,") && csvRes.csv.includes("\n54,"), "Sizes 40 through 54 in CSV");
      },
    },
    {
      name: "2. BOM persistence preserves NULL consumption/cost (never fabricates unknown data)",
      fn: async () => {
        assert.ok(projectId);
        const saved = await techPackService.saveBom(projectId, [
          {
            id: "b1",
            type: "MAIN_FABRIC",
            name: "Костюмная шерсть 260 г/м²",
            articleCode: "WL-260-BLK",
            unit: "м",
            consumption: 1.35,
            supplier: "Bishkek Textile",
            unitCost: null, // intentionally unknown
            currency: "KGS",
            notes: "Ширина 150 см",
          },
          {
            id: "b2",
            type: "ZIPPER",
            name: "Молния потайная 20 см",
            articleCode: "YKK-20-BLK",
            unit: "шт",
            consumption: null, // intentionally unknown
            supplier: null,
            unitCost: null,
            currency: "KGS",
            notes: null,
          },
        ]);

        assert.equal(saved.length, 2);
        assert.equal(saved[0].unitCost, null, "Unknown unitCost must remain null");
        assert.equal(saved[1].consumption, null, "Unknown consumption must remain null");

        const tp = await techPackService.assembleTechPack(projectId);
        assert.equal(tp.bom.length, 2);
        assert.equal(tp.hardwareAndTrims.length, 1, "Zipper must appear in hardwareAndTrims");
        assert.equal(tp.hardwareAndTrims[0].type, "ZIPPER");
      },
    },
    {
      name: "3. Lifecycle statuses & Gatekeeper: 3D simulation -> DIGITALLY_SIMULATED (NOT PHYSICALLY_VERIFIED)",
      fn: async () => {
        assert.ok(projectId);
        await constructorService.runSimulation(projectId, {
          enginePreference: "XPBD_CLOTH_SOLVER",
          materialCode: "WOOL",
          quality: "LOW",
          frames: 16,
          substeps: 3,
        });

        const tp = await techPackService.assembleTechPack(projectId);
        assert.equal(tp.productionStatus, "DIGITALLY_SIMULATED", "XPBD simulation -> DIGITALLY_SIMULATED");
        assert.equal(tp.statusBreakdown.hasPhysicalVerification, false, "3D sim must NEVER grant PHYSICALLY_VERIFIED");

        // Attempting PRODUCTION_APPROVED before physical verification MUST fail
        await assert.rejects(
          () => techPackService.approveForProduction(projectId!),
          /PHYSICALLY_VERIFIED/i,
          "Must reject PRODUCTION_APPROVED without physical verification"
        );
      },
    },
    {
      name: "4. Store Bridge Gatekeeper blocks active publish of unverified garment, allows draft, prevents duplicates",
      fn: async () => {
        assert.ok(projectId);
        // Ensure a store category exists
        let cat = await prisma.category.findFirst({ where: { isActive: true } });
        if (!cat) {
          cat = await prisma.category.create({
            data: {
              title: "Stage 24 Test Category",
              slug: `stage24-cat-${Date.now()}`,
              isActive: true,
            },
          });
          createdCategoryId = cat.id;
        }

        // Active publication MUST be blocked by Production Gatekeeper when only DIGITALLY_SIMULATED
        await assert.rejects(
          () =>
            techPackService.publishToStore(projectId!, {
              categoryId: cat!.id,
              title: "Stage 24 Test Skirt Product",
              description: "Описание тестовой юбки Stage 24",
              basePrice: 750,
              sizeCodes: ["42", "44", "46"],
              publishAsActive: true,
              confirmPublish: true,
            }),
          /Production Gatekeeper|PHYSICALLY_VERIFIED/i,
          "Gatekeeper must block active publishing without physical verification"
        );

        // Draft staging (publishAsActive: false) succeeds honestly with DRAFT_UNVERIFIED
        const draftPub = await techPackService.publishToStore(projectId!, {
          categoryId: cat!.id,
          title: "Stage 24 Test Skirt Product",
          description: "Описание тестовой юбки Stage 24",
          basePrice: 750,
          sizeCodes: ["42", "44", "46"],
          publishAsActive: false,
          confirmPublish: true,
        });
        createdProductId = draftPub.product.id;
        assert.equal(draftPub.actionType, "CREATED");
        assert.equal(draftPub.product.isActive, false);
        assert.equal(draftPub.product.readinessStatus, "DRAFT_UNVERIFIED");

        // Record explicit Physical Verification Protocol -> PHYSICALLY_VERIFIED -> PRODUCTION_APPROVED
        await techPackService.recordPhysicalVerification(projectId!, {
          specialistName: "Алиева Медина (Главный конструктор)",
          protocolNumber: "PV-2026-S24",
          testNotes: "Отшит макет размера 44 из костюмной шерсти. Посадка, баланс и контрольный квадрат 100х100 мм подтверждены.",
        });
        const approvedTp = await techPackService.approveForProduction(projectId!);
        assert.equal(approvedTp.productionStatus, "PRODUCTION_APPROVED");

        // Re-publish as active -> MUST UPDATE existing Product (zero duplicate!), set READY_FOR_SALE & isActive=true
        const activePub = await techPackService.publishToStore(projectId!, {
          categoryId: cat!.id,
          title: "Stage 24 Test Skirt Product (Verified)",
          description: "Описание проверенной юбки Stage 24",
          basePrice: 850,
          sizeCodes: ["42", "44", "46", "48"],
          publishAsActive: true,
          confirmPublish: true,
        });
        assert.equal(activePub.actionType, "UPDATED", "Re-publish must UPDATE linked product, never duplicate");
        assert.equal(activePub.product.id, createdProductId, "Product ID must remain identical (no duplicate)");
        assert.equal(activePub.product.isActive, true);
        assert.equal(activePub.product.readinessStatus, "READY_FOR_SALE");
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
    // Cleanup test records cleanly
    if (projectId) {
      await prisma.simulationRun.deleteMany({ where: { projectId } });
      await prisma.patternPiece.deleteMany({ where: { projectId } });
      await prisma.constructorAuditLog.deleteMany({ where: { projectId } });
      await prisma.garmentProject.delete({ where: { id: projectId } }).catch(() => {});
    }
    if (createdProductId) {
      await prisma.productVariant.deleteMany({ where: { productId: createdProductId } });
      await prisma.productImage.deleteMany({ where: { productId: createdProductId } });
      await prisma.product.delete({ where: { id: createdProductId } }).catch(() => {});
    }
    if (createdCategoryId) {
      await prisma.category.delete({ where: { id: createdCategoryId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }

  console.log(`\nStage 24 Tech Pack & Store Bridge Suite: ${passed}/${tests.length} passed.`);
  if (passed !== tests.length) process.exit(1);
}

main();
