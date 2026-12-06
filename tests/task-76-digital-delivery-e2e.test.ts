import test from "node:test";
import assert from "node:assert/strict";
import {
  PrismaClient,
  Role,
  FileType,
  OrderStatus,
  EntitlementStatus,
} from "@prisma/client";
import { CartService } from "../src/modules/cart/cart.service";
import { OrdersService } from "../src/modules/orders/orders.service";
import { PaymentsService } from "../src/modules/payments/payments.service";
import { CabinetService } from "../src/modules/cabinet/cabinet.service";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { R2StorageService } from "../src/modules/storage/r2-storage.service";
import { MockPaymentGateway } from "../src/modules/payments/gateways/mock-payment.gateway";
import { assertTestEnvironmentSafe } from "../src/utils/test-data-guard";

assertTestEnvironmentSafe("TASK 76 Digital Delivery E2E Test");

const prisma = new PrismaClient();
const storage = new MockStorageService();
const mockGateway = new MockPaymentGateway();
const cartService = new CartService(undefined, prisma);
const ordersService = new OrdersService(undefined, prisma);
const paymentsService = new PaymentsService(mockGateway, { client: prisma } as any, prisma);
const cabinetService = new CabinetService(storage, undefined, prisma);

const RUN_TAG = `t76_${Date.now()}`;

test("TASK 76 — LOCAL-3: Full Digital Delivery E2E (Checkout -> Webhook -> Entitlements -> Download -> Revoke/Refund/IDOR/Expiry)", async (t) => {
  const productsBefore = await prisma.product.count();

  const category = await prisma.category.create({
    data: {
      title: `Task76 Cat ${RUN_TAG}`,
      slug: `task76-cat-${RUN_TAG}`,
      isActive: true,
    },
  });

  const user1 = await prisma.user.create({
    data: {
      email: `buyer1_${RUN_TAG}@test.local`,
      passwordHash: "hash_dummy_not_used",
      firstName: "Aiperi",
      lastName: "Delivery",
      role: Role.CUSTOMER,
      isActive: true,
    },
  });

  const user2 = await prisma.user.create({
    data: {
      email: `buyer2_${RUN_TAG}@test.local`,
      passwordHash: "hash_dummy_not_used",
      firstName: "Attacker",
      lastName: "IDOR",
      role: Role.CUSTOMER,
      isActive: true,
    },
  });

  const product = await prisma.product.create({
    data: {
      title: `Пальто Тест Доставка ${RUN_TAG}`,
      slug: `palto-delivery-${RUN_TAG}`,
      description: "Синтетический локальный тест E2E доставки цифровых товаров.",
      categoryId: category.id,
      basePrice: 550,
      bundlePrice: 1400,
      hasBundleOption: true,
      isActive: true,
    },
  });

  const instruction = await prisma.productInstruction.create({
    data: {
      productId: product.id,
      title: "Инструкция по пошиву (тест)",
      s3Bucket: "lekalojiide-pattern-files-dev",
      s3Key: `instructions/${product.id}/instruction-v1.pdf`,
      fileName: "palto-oversayz-cholpon_instruction.pdf",
      fileSizeBytes: BigInt(42_000),
      checksumSha256: "a".repeat(64),
      version: 1,
      isActive: true,
    },
  });

  const sizes = await prisma.size.findMany({ where: { code: { in: ["42", "44", "46", "48"] } } });
  const heights = await prisma.height.findMany({ where: { code: { in: ["164-170", "170-176"] } } });
  const formats = await prisma.format.findMany({ where: { code: { in: ["A4", "PLOTTER_900"] } } });

  assert.equal(sizes.length, 4);
  assert.equal(heights.length, 2);
  assert.equal(formats.length, 2);

  const createdVariants: Array<{ id: string; sku: string }> = [];
  const createdDigitalFiles: Array<{ id: string }> = [];

  for (const s of sizes) {
    for (const h of heights) {
      for (const f of formats) {
        const v = await prisma.productVariant.create({
          data: {
            productId: product.id,
            sizeId: s.id,
            heightId: h.id,
            formatId: f.id,
            sku: `T76-${RUN_TAG}-${s.code}-${h.code}-${f.code}`,
            isActive: true,
          },
        });
        createdVariants.push({ id: v.id, sku: v.sku });

        const df = await prisma.digitalFile.create({
          data: {
            variantId: v.id,
            fileType: FileType.PATTERN,
            title: `Pattern ${v.sku}`,
            isActive: true,
          },
        });
        const ver = await prisma.fileVersion.create({
          data: {
            digitalFileId: df.id,
            versionNumber: 1,
            s3Bucket: "lekalojiide-pattern-files-dev",
            s3Key: `patterns/${product.id}/${v.sku}_v1.pdf`,
            originalFileName: `${v.sku}.pdf`,
            mimeType: "application/pdf",
            fileSizeBytes: BigInt(180_000),
            checksumSha256: "b".repeat(64),
            isVerified: true,
          },
        });
        await prisma.digitalFile.update({
          where: { id: df.id },
          data: { currentVersionId: ver.id },
        });
        createdDigitalFiles.push({ id: df.id });
      }
    }
  }

  const user1Auth = { sub: user1.id, email: user1.email, role: Role.CUSTOMER, sessionId: `s1_${RUN_TAG}` };
  const user2Auth = { sub: user2.id, email: user2.email, role: Role.CUSTOMER, sessionId: `s2_${RUN_TAG}` };

  const createdOrderIds: string[] = [];

  try {
    // 1. Checkout with acceptedLegalTerms=false is rejected
    await t.test("1. Checkout rejects acceptedLegalTerms: false", async () => {
      await cartService.addItem(user1.id, {
        variantId: createdVariants[0].id,
        productId: undefined,
        isFullBundle: false,
      });

      await assert.rejects(
        () =>
          ordersService.checkout(user1Auth, {
            customerName: "Aiperi Delivery",
            customerEmail: user1.email,
            acceptedLegalTerms: false as any,
          }),
        (err: any) => err?.code === "LEGAL_CONSENT_REQUIRED" || err?.statusCode === 400
      );
    });

    // 2. Single Purchase with acceptedLegalTerms: true -> Webhook -> 1 Entitlement
    let singleOrderId = "";
    let singleEntitlementId = "";

    await t.test("2. Single Purchase -> signed webhook -> Order.PAID + 1 Entitlement", async () => {
      const order = await ordersService.checkout(user1Auth, {
        customerName: "Aiperi Delivery",
        customerEmail: user1.email,
        acceptedLegalTerms: true,
      });
      singleOrderId = order.orderId;
      createdOrderIds.push(singleOrderId);

      assert.equal(order.totalAmount, 550);
      assert.equal(order.status, OrderStatus.PENDING);

      // Before payment: 0 entitlements
      assert.equal((await cabinetService.getLibrary(user1Auth)).length, 0);

      const payment = await paymentsService.initiatePayment(user1Auth, singleOrderId);
      const webhookPayload = {
        eventType: "payment.succeeded",
        orderId: singleOrderId,
        paymentId: payment.paymentId,
        externalId: `ext_single_${RUN_TAG}`,
        status: "SUCCEEDED",
        amount: 550,
        currency: "KGS",
      };
      const signature = mockGateway.generateSignature(webhookPayload);

      // Invalid signature rejected with 401
      await assert.rejects(
        () =>
          paymentsService.handleWebhook(
            "mock",
            { "x-mock-signature": "0".repeat(64) },
            webhookPayload
          ),
        (err: any) => err?.code === "SIGNATURE_VERIFICATION_FAILED" || err?.statusCode === 401
      );

      // Valid signed webhook succeeds
      const webhookRes = await paymentsService.handleWebhook(
        "mock",
        { "x-mock-signature": signature },
        webhookPayload
      );
      assert.equal(webhookRes.status, OrderStatus.PAID);

      // Duplicate webhook is idempotent (no duplicate entitlements)
      await paymentsService.handleWebhook(
        "mock",
        { "x-mock-signature": signature },
        webhookPayload
      );

      const lib = await cabinetService.getLibrary(user1Auth);
      assert.equal(lib.length, 1);
      singleEntitlementId = lib[0].entitlementId;
    });

    // 3. Presigned Download + Repeated Downloads + No Secrets/Private Bucket Leakage + IDOR 403
    await t.test("3. Presigned Download, Repeated Downloads, No Secret Leakage, IDOR=403", async () => {
      const dl1 = await cabinetService.getDownloadUrl(user1Auth, singleEntitlementId);
      assert.ok(dl1.downloadUrl.startsWith("https://"));
      assert.ok(dl1.expiresInSeconds >= 60 && dl1.expiresInSeconds <= 900);
      assert.equal(storage.verifyPresignedUrl(dl1.downloadUrl).valid, true);

      // Ensure no secrets or raw internal bucket/key leak in response
      const serialized = JSON.stringify(dl1);
      assert.ok(!serialized.includes("lekalojiide-pattern-files-dev"), "Private bucket must not leak");
      assert.ok(!serialized.includes("patterns/"), "Private s3Key must not leak");
      assert.ok(!serialized.includes("signing-secret"), "Signing secret must not leak");

      // Repeated download succeeds and increments downloadCount
      const dl2 = await cabinetService.getDownloadUrl(user1Auth, singleEntitlementId);
      assert.ok(dl2.downloadUrl.startsWith("https://"));
      const entAfter = await prisma.purchaseEntitlement.findUnique({ where: { id: singleEntitlementId } });
      assert.equal(entAfter?.downloadCount, 2);

      // Instruction download for owner works
      const instrDl = await cabinetService.getInstructionDownloadUrl(user1Auth, instruction.id);
      assert.ok(instrDl.downloadUrl.startsWith("https://"));

      // IDOR: User 2 cannot download User 1's file or instruction
      await assert.rejects(
        () => cabinetService.getDownloadUrl(user2Auth, singleEntitlementId),
        (err: any) => err?.code === "FORBIDDEN" || err?.statusCode === 403
      );
      await assert.rejects(
        () => cabinetService.getInstructionDownloadUrl(user2Auth, instruction.id),
        (err: any) => err?.code === "FORBIDDEN" || err?.statusCode === 403
      );
    });

    // 4. R2 Presigned URL enforces ResponseCacheControl: private, no-store, max-age=0
    await t.test("4. R2StorageService embeds ResponseCacheControl=private, no-store, max-age=0", async () => {
      const prevEnv = {
        R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
        R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
        R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
        R2_ENDPOINT: process.env.R2_ENDPOINT,
        R2_BUCKET_PATTERNS: process.env.R2_BUCKET_PATTERNS,
        R2_BUCKET_IMAGES: process.env.R2_BUCKET_IMAGES,
      };
      try {
        process.env.R2_ACCOUNT_ID = "test-account-id";
        process.env.R2_ACCESS_KEY_ID = "test-access-key";
        process.env.R2_SECRET_ACCESS_KEY = "test-secret-key";
        process.env.R2_ENDPOINT = "https://test-account-id.r2.cloudflarestorage.com";
        process.env.R2_BUCKET_PATTERNS = "private-patterns-bucket";
        process.env.R2_BUCKET_IMAGES = "public-images-bucket";

        const r2 = new R2StorageService();
        const res = await r2.generatePresignedGetUrl({
          s3Bucket: "private-patterns-bucket",
          s3Key: "patterns/test/cholpon.pdf",
          fileName: "palto-oversayz-cholpon_42_164-170_A4.pdf",
          expiresInSeconds: 300,
        });
        const parsed = new URL(res.downloadUrl);
        assert.equal(
          parsed.searchParams.get("response-cache-control"),
          "private, no-store, max-age=0"
        );
        assert.ok(parsed.searchParams.get("X-Amz-Signature"));
        assert.ok(!res.downloadUrl.includes("test-secret-key"), "Secret key must never appear in URL");
      } finally {
        for (const [k, v] of Object.entries(prevEnv)) {
          if (v === undefined) delete process.env[k];
          else process.env[k] = v;
        }
      }
    });

    // 5. Expired Link & Expired Entitlement -> 403
    await t.test("5. Expired link fails verification and EXPIRED entitlement returns 403", async () => {
      const expiredUrl =
        "https://storage.lekalozhiide.local/mock-s3/download?fileId=abc&fileName=test.pdf&expires=1000&signature=" +
        "a".repeat(64);
      const check = storage.verifyPresignedUrl(expiredUrl);
      assert.equal(check.valid, false);
      assert.equal(check.reason, "EXPIRED");

      await prisma.purchaseEntitlement.update({
        where: { id: singleEntitlementId },
        data: { status: EntitlementStatus.EXPIRED },
      });

      await assert.rejects(
        () => cabinetService.getDownloadUrl(user1Auth, singleEntitlementId),
        (err: any) => err?.code === "ENTITLEMENT_EXPIRED" || err?.statusCode === 403
      );
    });

    // 6. Revoke Entitlement & Refund -> 403 + Delayed PAID Webhook Ignored
    await t.test("6. Revoke entitlement & Refund block downloads (403) and ignore delayed PAID webhook", async () => {
      await prisma.$transaction([
        prisma.order.update({
          where: { id: singleOrderId },
          data: { status: OrderStatus.REFUNDED },
        }),
        prisma.purchaseEntitlement.update({
          where: { id: singleEntitlementId },
          data: { status: EntitlementStatus.REVOKED },
        }),
      ]);

      await assert.rejects(
        () => cabinetService.getDownloadUrl(user1Auth, singleEntitlementId),
        (err: any) => err?.code === "ENTITLEMENT_REVOKED" || err?.statusCode === 403
      );

      // Delayed PAID webhook on REFUNDED order must be ignored and must NOT re-grant entitlement
      const delayedPayload = {
        eventType: "payment.succeeded",
        orderId: singleOrderId,
        externalId: `ext_delayed_${RUN_TAG}`,
        status: "SUCCEEDED",
        amount: 550,
        currency: "KGS",
      };
      const sig = mockGateway.generateSignature(delayedPayload);
      const res = await paymentsService.handleWebhook("mock", { "x-mock-signature": sig }, delayedPayload);
      assert.equal((res as any).ignored, true);
      assert.equal((res as any).reason, "ORDER_REFUNDED");

      const entAfter = await prisma.purchaseEntitlement.findUnique({ where: { id: singleEntitlementId } });
      assert.equal(entAfter?.status, EntitlementStatus.REVOKED);
    });

    // 7. Bundle ALL Purchase (1400 KGS) -> 16 Entitlements + Idempotent Duplicate Webhook
    await t.test("7. Bundle ALL (1400 KGS) -> acceptedLegalTerms=true -> 16 Entitlements + Idempotency", async () => {
      await cartService.addItem(user2.id, {
        variantId: undefined,
        productId: product.id,
        isFullBundle: true,
      });

      const bundleOrder = await ordersService.checkout(user2Auth, {
        customerName: "Bundle Buyer",
        customerEmail: user2.email,
        acceptedLegalTerms: true,
      });
      createdOrderIds.push(bundleOrder.orderId);
      assert.equal(bundleOrder.totalAmount, 1400);

      const payment = await paymentsService.initiatePayment(user2Auth, bundleOrder.orderId);
      const payload = {
        eventType: "payment.succeeded",
        orderId: bundleOrder.orderId,
        paymentId: payment.paymentId,
        externalId: `ext_bundle_${RUN_TAG}`,
        status: "SUCCEEDED",
        amount: 1400,
        currency: "KGS",
      };
      const sig = mockGateway.generateSignature(payload);

      await paymentsService.handleWebhook("mock", { "x-mock-signature": sig }, payload);
      // Duplicate webhook
      await paymentsService.handleWebhook("mock", { "x-mock-signature": sig }, payload);

      const lib2 = await cabinetService.getLibrary(user2Auth);
      assert.equal(lib2.length, 16, "Bundle ALL must grant exactly 16 entitlements");
      assert.equal(lib2.filter((i) => i.format === "A4").length, 8);
      assert.equal(lib2.filter((i) => i.format === "PLOTTER_900").length, 8);

      // User 2 can now download their own bundle file
      const dl = await cabinetService.getDownloadUrl(user2Auth, lib2[0].entitlementId);
      assert.ok(dl.downloadUrl.startsWith("https://"));
    });
  } finally {
    // FK-safe full cleanup (0 leaked rows)
    const userIds = [user1.id, user2.id];
    const variantIds = createdVariants.map((v) => v.id);
    const digitalFileIds = createdDigitalFiles.map((d) => d.id);

    await prisma.downloadLog.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.purchaseEntitlement.deleteMany({ where: { userId: { in: userIds } } });

    const payments = await prisma.payment.findMany({
      where: { orderId: { in: createdOrderIds } },
      select: { id: true },
    });
    const paymentIds = payments.map((p) => p.id);
    if (paymentIds.length > 0) {
      await prisma.paymentWebhookEvent.deleteMany({ where: { paymentId: { in: paymentIds } } });
    }
    // Clean any webhook events tied to our created orders (including rejected signature ones)
    for (const oid of createdOrderIds) {
      await prisma.paymentWebhookEvent.deleteMany({
        where: { rawPayload: { path: ["orderId"], equals: oid } },
      });
    }

    await prisma.payment.deleteMany({ where: { orderId: { in: createdOrderIds } } });
    await prisma.orderItem.deleteMany({ where: { orderId: { in: createdOrderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } });

    await prisma.cartItem.deleteMany({ where: { cart: { userId: { in: userIds } } } });
    await prisma.cart.deleteMany({ where: { userId: { in: userIds } } });

    await prisma.productInstruction.deleteMany({ where: { productId: product.id } });

    // Null out currentVersionId before deleting FileVersion -> DigitalFile
    if (digitalFileIds.length > 0) {
      await prisma.digitalFile.updateMany({
        where: { id: { in: digitalFileIds } },
        data: { currentVersionId: null },
      });
      await prisma.fileVersion.deleteMany({ where: { digitalFileId: { in: digitalFileIds } } });
      await prisma.digitalFile.deleteMany({ where: { id: { in: digitalFileIds } } });
    }
    if (variantIds.length > 0) {
      await prisma.productVariant.deleteMany({ where: { id: { in: variantIds } } });
    }
    await prisma.product.deleteMany({ where: { id: product.id } });
    await prisma.category.deleteMany({ where: { id: category.id } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });

    const productsAfter = await prisma.product.count();
    assert.equal(productsAfter, productsBefore, "DB product count must remain unchanged (0 leaked rows)");
    await prisma.$disconnect();
  }
});
