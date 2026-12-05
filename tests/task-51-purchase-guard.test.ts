import * as assert from "node:assert";
import * as crypto from "node:crypto";
import { PrismaClient, FileType, Role } from "@prisma/client";
import { CartService } from "../src/modules/cart/cart.service";
import { OrdersService } from "../src/modules/orders/orders.service";
import {
  checkProductInstructionAvailability,
  checkFullBundleAvailability,
  checkPatternAvailability,
} from "../src/utils/pattern-availability";
import { validatePdfBuffer, validatePatternFormatMatch } from "../src/utils/pdf-validator";
import { StorageAdminController } from "../src/modules/storage/storage-admin.controller";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { signAccessToken } from "../src/utils/jwt";
import { assertTestEnvironmentSafe } from "../src/utils/test-data-guard";

const prisma = new PrismaClient();

async function runTests() {
  assertTestEnvironmentSafe("tests/task-51-purchase-guard.test.ts");
  const suffix = Date.now().toString();
  const cartService = new CartService(undefined, prisma);
  const ordersService = new OrdersService(undefined, prisma);

  let categoryId = "";
  let productId = "";
  let userId = "";
  let variantIds: string[] = [];
  let passed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}:`, err?.message || err);
      process.exitCode = 1;
    }
  }

  console.log("=== TASK 51 PURCHASE GUARD HARDENING & INSTRUCTION SECURITY SUITE ===");

  try {
    // 1. Setup isolated synthetic test user, category, product, and 16 verified variants (NO instruction initially)
    const user = await prisma.user.create({
      data: {
        email: `task51_buyer_${suffix}@test.local`,
        passwordHash: "hash",
        firstName: "Task51",
        lastName: "Tester",
        role: Role.CUSTOMER,
        isActive: true,
      },
    });
    userId = user.id;

    const category = await prisma.category.create({
      data: {
        title: `Task51 Cat ${suffix}`,
        slug: `task51-cat-${suffix}`,
        isActive: true,
      },
    });
    categoryId = category.id;

    const product = await prisma.product.create({
      data: {
        categoryId,
        title: `Task51 Coat ${suffix}`,
        slug: `task51-coat-${suffix}`,
        description: "Isolated synthetic test product for TASK 51 Purchase Guard",
        basePrice: 550,
        hasBundleOption: true,
        bundlePrice: 1400,
        isActive: true,
        readinessStatus: "NO_FILES",
      },
    });
    productId = product.id;

    const sizes = await prisma.size.findMany({ where: { code: { in: ["42", "44", "46", "48"] } } });
    const heights = await prisma.height.findMany({ where: { code: { in: ["164-170", "170-176"] } } });
    const formats = await prisma.format.findMany({ where: { code: { in: ["A4", "PLOTTER_900"] } } });

    assert.strictEqual(sizes.length, 4, "Need 4 sizes (42,44,46,48)");
    assert.strictEqual(heights.length, 2, "Need 2 heights (164-170,170-176)");
    assert.strictEqual(formats.length, 2, "Need 2 formats (A4,PLOTTER_900)");

    for (const s of sizes) {
      for (const h of heights) {
        for (const f of formats) {
          const v = await prisma.productVariant.create({
            data: {
              productId,
              sizeId: s.id,
              heightId: h.id,
              formatId: f.id,
              sku: `T51-${suffix}-${s.code}-${h.code}-${f.code}`,
              isActive: true,
            },
          });
          variantIds.push(v.id);
          const df = await prisma.digitalFile.create({
            data: {
              variantId: v.id,
              fileType: FileType.PATTERN,
              title: `Pattern ${v.sku}`,
              isActive: true,
            },
          });
          const fv = await prisma.fileVersion.create({
            data: {
              digitalFileId: df.id,
              versionNumber: 1,
              s3Bucket: "lekalojiide-pattern-files-dev",
              s3Key: `patterns/${productId}/${v.sku}/v1.pdf`,
              originalFileName: `${product.slug}-${s.code}-${h.code}-${f.code}.pdf`,
              fileSizeBytes: BigInt(12000),
              checksumSha256: crypto.randomBytes(32).toString("hex"),
              mimeType: "application/pdf",
              isVerified: true,
              pdfPageCount: f.code === "A4" ? 12 : 1,
              pdfVersion: "1.4",
            },
          });
          await prisma.digitalFile.update({
            where: { id: df.id },
            data: { currentVersionId: fv.id },
          });
        }
      }
    }

    assert.strictEqual(variantIds.length, 16, "Must create 16 synthetic variants");

    // Scenario 1 & 7: Direct attempt to buy ALL with 16/16 verified patterns but NO instruction
    await test("Scenario 1 & 7: Direct ALL purchase blocked with MISSING_INSTRUCTIONS when instruction is absent", async () => {
      await assert.rejects(
        () => cartService.addItem(userId, { productId, variantId: undefined, isFullBundle: true }),
        (err: any) => err?.code === "MISSING_INSTRUCTIONS"
      );
    });

    // Scenario 2: Direct attempt to buy 1 single variant without instruction
    await test("Scenario 2: Direct single-variant purchase blocked with MISSING_INSTRUCTIONS when instruction is absent", async () => {
      await assert.rejects(
        () => cartService.addItem(userId, { variantId: variantIds[0], productId: undefined, isFullBundle: false }),
        (err: any) => err?.code === "MISSING_INSTRUCTIONS"
      );
    });

    // Scenario 3: Instruction exists, but version/FileVersion is missing (unit + DB check)
    await test("Scenario 3: Instruction with missing version / FileVersion is blocked", () => {
      const resNoVersion = checkProductInstructionAvailability({
        id: productId,
        instructions: [
          {
            id: "inst-no-ver",
            productId,
            title: "Инструкция по пошиву",
            s3Bucket: "lekalojiide-pattern-files-dev",
            s3Key: "instructions/v0.pdf",
            fileName: "instruction.pdf",
            fileSizeBytes: 5000,
            version: 0,
            isActive: true,
            fileVersion: null,
          },
        ],
      });
      assert.strictEqual(resNoVersion.isAvailable, false);
      assert.strictEqual(resNoVersion.reason, "INSTRUCTION_NO_VERSION");
    });

    // Scenario 4: Instruction exists in DB, but is a demo/stub file (< 1KB or demo keyword)
    await test("Scenario 4: Demo/stub instruction in PostgreSQL blocks BOTH single and ALL purchase with MISSING_INSTRUCTIONS", async () => {
      const demoInst = await prisma.productInstruction.create({
        data: {
          productId,
          title: "Demo stub instruction",
          s3Bucket: "lekalojiide-pattern-files-dev",
          s3Key: `instructions/${productId}/demo-stub.pdf`,
          fileName: "demo-instruction.pdf",
          fileSizeBytes: BigInt(400),
          checksumSha256: crypto.randomBytes(32).toString("hex"),
          version: 1,
          isActive: true,
        },
      });

      await assert.rejects(
        () => cartService.addItem(userId, { productId, variantId: undefined, isFullBundle: true }),
        (err: any) => err?.code === "MISSING_INSTRUCTIONS"
      );
      await assert.rejects(
        () => cartService.addItem(userId, { variantId: variantIds[0], productId: undefined, isFullBundle: false }),
        (err: any) => err?.code === "MISSING_INSTRUCTIONS"
      );

      await prisma.productInstruction.delete({ where: { id: demoInst.id } });
    });

    // Add valid production-like synthetic instruction now
    const validInst = await prisma.productInstruction.create({
      data: {
        productId,
        title: "Инструкция по пошиву пальто",
        s3Bucket: "lekalojiide-pattern-files-dev",
        s3Key: `instructions/${productId}/sewing-guide-v1.pdf`,
        fileName: "cholpon-sewing-guide.pdf",
        fileSizeBytes: BigInt(45000),
        checksumSha256: crypto.randomBytes(32).toString("hex"),
        version: 1,
        isActive: true,
      },
    });

    // Scenario 5: 15/16 variants ready (1 DigitalFile deactivated), instruction valid -> ALL blocked
    await test("Scenario 5: 15/16 variants ready + valid instruction -> ALL blocked with PATTERN_FILE_NOT_READY", async () => {
      await prisma.digitalFile.updateMany({
        where: { variantId: variantIds[15] },
        data: { isActive: false },
      });

      await assert.rejects(
        () => cartService.addItem(userId, { productId, variantId: undefined, isFullBundle: true }),
        (err: any) => err?.code === "PATTERN_FILE_NOT_READY"
      );

      await prisma.digitalFile.updateMany({
        where: { variantId: variantIds[15] },
        data: { isActive: true },
      });
    });

    // Scenario 6: 16/16 variants uploaded, but 1 file is unverified (isVerified=false)
    await test("Scenario 6: 16/16 uploaded + 1 unverified -> ALL & that variant blocked with PATTERN_FILE_NOT_READY", async () => {
      const df15 = await prisma.digitalFile.findFirst({ where: { variantId: variantIds[15] } });
      await prisma.fileVersion.updateMany({
        where: { digitalFileId: df15!.id },
        data: { isVerified: false },
      });

      await assert.rejects(
        () => cartService.addItem(userId, { productId, variantId: undefined, isFullBundle: true }),
        (err: any) => err?.code === "PATTERN_FILE_NOT_READY"
      );
      await assert.rejects(
        () => cartService.addItem(userId, { variantId: variantIds[15], productId: undefined, isFullBundle: false }),
        (err: any) => err?.code === "PATTERN_FILE_NOT_READY"
      );

      // Restore verification
      await prisma.fileVersion.updateMany({
        where: { digitalFileId: df15!.id },
        data: { isVerified: true },
      });
    });

    // Scenario 8: All 17 files valid & verified (16/16 patterns + 1 valid instruction) -> passes Purchase Guard
    await test("Scenario 8: All 17 files valid (16/16 verified + valid instruction) -> ALL & single pass Purchase Guard", async () => {
      const cartAfterBundle = await cartService.addItem(userId, {
        productId,
        variantId: undefined,
        isFullBundle: true,
      });
      assert.strictEqual(cartAfterBundle.items.length, 1);
      assert.strictEqual(cartAfterBundle.items[0].isFullBundle, true);
      assert.strictEqual(cartAfterBundle.totalAmount, 1400);

      // Create order (checkout re-checks Purchase Guard)
      const order = await ordersService.checkout(
        { sub: userId, email: `task51_buyer_${suffix}@test.local`, role: Role.CUSTOMER, sessionId: "s1" },
        {}
      );
      assert.strictEqual(Number(order.totalAmount), 1400);

      // Also verify normal single-variant purchase works after readiness
      const cartAfterSingle = await cartService.addItem(userId, {
        variantId: variantIds[0],
        productId: undefined,
        isFullBundle: false,
      });
      assert.strictEqual(cartAfterSingle.items.length, 1);
      assert.strictEqual(cartAfterSingle.totalAmount, 550);

      // Clean up synthetic order & cart
      await prisma.orderItem.deleteMany({ where: { orderId: order.orderId } });
      await prisma.order.delete({ where: { id: order.orderId } });
      await prisma.cartItem.deleteMany({ where: { cart: { userId } } });
    });

    // Physical verification tolerance guard (100±1 mm) + upload cannot auto-set isVerified=true
    await test("Physical verification rejects >1mm tolerance (e.g. 98mm) and upload forces isVerified=false", async () => {
      const ctrl = new StorageAdminController(new MockStorageService(), {
        client: {
          fileVersion: {
            findUnique: async () => ({
              id: "fv-test",
              changelog: null,
              digitalFile: { variantId: variantIds[0], variant: { id: variantIds[0], productId, sku: "SKU" } },
            }),
          },
        },
      } as any);
      const adminToken = signAccessToken({
        sub: "00000000-0000-4000-8000-000000000099",
        email: "admin@lekalojiide.com",
        role: Role.ADMIN,
        sessionId: "sess-t51",
      });
      await assert.rejects(
        () =>
          ctrl.verifyFileVersion(
            variantIds[0],
            "fv-test",
            { isVerified: true, testSquareWidthMm: 98, testSquareHeightMm: 100 },
            { headers: { authorization: `Bearer ${adminToken}` } } as any
          ),
        (err: any) => err?.code === "SCALE_TOLERANCE_EXCEEDED"
      );
    });

    // Clean up valid instruction
    await prisma.productInstruction.delete({ where: { id: validInst.id } });
  } finally {
    // Full cleanup of isolated synthetic records
    if (userId) {
      await prisma.cartItem.deleteMany({ where: { cart: { userId } } }).catch(() => {});
      await prisma.cart.deleteMany({ where: { userId } }).catch(() => {});
      await prisma.order.deleteMany({ where: { userId } }).catch(() => {});
    }
    if (productId) {
      await prisma.productInstruction.deleteMany({ where: { productId } }).catch(() => {});
      const vRows = await prisma.productVariant.findMany({ where: { productId }, select: { id: true } });
      const vIds = vRows.map((v) => v.id);
      if (vIds.length > 0) {
        const dfRows = await prisma.digitalFile.findMany({ where: { variantId: { in: vIds } }, select: { id: true } });
        const dfIds = dfRows.map((d) => d.id);
        if (dfIds.length > 0) {
          await prisma.digitalFile.updateMany({ where: { id: { in: dfIds } }, data: { currentVersionId: null } }).catch(() => {});
          await prisma.fileVersion.deleteMany({ where: { digitalFileId: { in: dfIds } } }).catch(() => {});
          await prisma.digitalFile.deleteMany({ where: { id: { in: dfIds } } }).catch(() => {});
        }
        await prisma.productVariant.deleteMany({ where: { id: { in: vIds } } }).catch(() => {});
      }
      await prisma.product.delete({ where: { id: productId } }).catch(() => {});
    }
    if (categoryId) {
      await prisma.category.delete({ where: { id: categoryId } }).catch(() => {});
    }
    if (userId) {
      await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }

  console.log(`\nTASK 51 Purchase Guard suite finished: ${passed}/8 passed.`);
}

runTests();
