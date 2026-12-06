import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  PrismaClient,
  Role,
  FileType,
  OrderStatus,
  PaymentStatus,
} from "@prisma/client";
import { CartService } from "../src/modules/cart/cart.service";
import { OrdersService } from "../src/modules/orders/orders.service";
import { PaymentsService } from "../src/modules/payments/payments.service";
import { CabinetService } from "../src/modules/cabinet/cabinet.service";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { MockPaymentGateway } from "../src/modules/payments/gateways/mock-payment.gateway";
import { IPaymentGateway } from "../src/modules/payments/interfaces/payment-gateway.interface";
import { assertTestEnvironmentSafe } from "../src/utils/test-data-guard";

assertTestEnvironmentSafe("TASK 81 Payment Matrix A-M Test Suite");

test("TASK 81 — Complete Payment Security & Lifecycle Matrix (Scenarios A through M)", async (t) => {
  const prisma = new PrismaClient();
  const storage = new MockStorageService();
  const mockGateway = new MockPaymentGateway();
  const cartService = new CartService(undefined, prisma);
  const ordersService = new OrdersService(undefined, prisma);
  const paymentsService = new PaymentsService(mockGateway, { client: prisma } as any, prisma);
  const cabinetService = new CabinetService(storage, undefined, prisma);

  const RUN_TAG = `t81_${Date.now()}`;
  const productsBefore = await prisma.product.count();

  const category = await prisma.category.create({
    data: { title: `Task81 Cat ${RUN_TAG}`, slug: `task81-cat-${RUN_TAG}`, isActive: true },
  });
  const user1 = await prisma.user.create({
    data: {
      email: `buyer1_${RUN_TAG}@test.local`,
      passwordHash: "hash_dummy",
      firstName: "Aiperi",
      lastName: "Pay",
      role: Role.CUSTOMER,
      isActive: true,
    },
  });
  const user2 = await prisma.user.create({
    data: {
      email: `buyer2_${RUN_TAG}@test.local`,
      passwordHash: "hash_dummy",
      firstName: "Foreign",
      lastName: "Actor",
      role: Role.CUSTOMER,
      isActive: true,
    },
  });
  const product = await prisma.product.create({
    data: {
      title: `Task81 Coat ${RUN_TAG}`,
      slug: `task81-coat-${RUN_TAG}`,
      description: "TASK 81 payment matrix synthetic test product.",
      categoryId: category.id,
      basePrice: 550,
      bundlePrice: 1400,
      hasBundleOption: true,
      isActive: true,
    },
  });
  await prisma.productInstruction.create({
    data: {
      productId: product.id,
      title: "Инструкция (тест TASK 81)",
      s3Bucket: "lekalojiide-pattern-files-dev",
      s3Key: `instructions/${product.id}/guide.pdf`,
      fileName: "guide.pdf",
      fileSizeBytes: BigInt(25_000),
      checksumSha256: "e".repeat(64),
      version: 1,
      isActive: true,
    },
  });

  const sizes = await prisma.size.findMany({ where: { code: { in: ["42", "44"] } } });
  const height = await prisma.height.findFirst({ where: { code: "164-170" } });
  const format = await prisma.format.findFirst({ where: { code: "A4" } });
  assert.ok(sizes.length === 2 && height && format);

  const createdVariants: Array<{ id: string }> = [];
  const createdDigitalFiles: Array<{ id: string }> = [];

  for (const s of sizes) {
    const v = await prisma.productVariant.create({
      data: {
        productId: product.id,
        sizeId: s.id,
        heightId: height.id,
        formatId: format.id,
        sku: `T81-${RUN_TAG}-${s.code}-164-A4`,
        isActive: true,
      },
    });
    createdVariants.push({ id: v.id });
    const df = await prisma.digitalFile.create({
      data: { variantId: v.id, fileType: FileType.PATTERN, title: `Pattern ${s.code}`, isActive: true },
    });
    const ver = await prisma.fileVersion.create({
      data: {
        digitalFileId: df.id,
        versionNumber: 1,
        s3Bucket: "lekalojiide-pattern-files-dev",
        s3Key: `patterns/${product.id}/${v.sku}.pdf`,
        originalFileName: `${v.sku}.pdf`,
        mimeType: "application/pdf",
        fileSizeBytes: BigInt(150_000),
        checksumSha256: "f".repeat(64),
        isVerified: true,
      },
    });
    await prisma.digitalFile.update({ where: { id: df.id }, data: { currentVersionId: ver.id } });
    createdDigitalFiles.push({ id: df.id });
  }

  const u1 = { sub: user1.id, email: user1.email, role: Role.CUSTOMER, sessionId: `s1_${RUN_TAG}` };
  const u2 = { sub: user2.id, email: user2.email, role: Role.CUSTOMER, sessionId: `s2_${RUN_TAG}` };

  async function createOrderFor(userAuth: typeof u1, variantId: string) {
    await cartService.addItem(userAuth.sub, { variantId, productId: undefined, isFullBundle: false });
    return await ordersService.checkout(userAuth, {
      customerName: "Test Buyer",
      customerEmail: userAuth.email,
      acceptedLegalTerms: true,
    });
  }

  try {
    // B & L. Declined payment + attempt to download unpaid item
    let order1Id = "";
    await t.test("B & L. Declined payment keeps order unpaid (0 entitlements, download impossible)", async () => {
      const ord = await createOrderFor(u1, createdVariants[0].id);
      order1Id = ord.orderId;
      const p = await paymentsService.initiatePayment(u1, order1Id);

      const declinedPayload = {
        eventType: "payment.failed",
        orderId: order1Id,
        paymentId: p.paymentId,
        externalId: `ext_declined_${RUN_TAG}`,
        status: "FAILED",
        amount: 550,
        currency: "KGS",
      };
      const sig = mockGateway.generateSignature(declinedPayload);
      await paymentsService.handleWebhook("mock", { "x-mock-signature": sig }, declinedPayload);

      const dbPayment = await prisma.payment.findUnique({ where: { id: p.paymentId } });
      assert.equal(dbPayment?.status, PaymentStatus.FAILED);
      assert.equal((await cabinetService.getLibrary(u1)).length, 0);
    });

    // C. Cancelled payment
    await t.test("C. Cancelled payment keeps order unpaid with 0 entitlements", async () => {
      const p = await paymentsService.initiatePayment(u1, order1Id);
      const cancelPayload = {
        eventType: "payment.canceled",
        orderId: order1Id,
        paymentId: p.paymentId,
        externalId: `ext_cancel_${RUN_TAG}`,
        status: "CANCELED",
        amount: 550,
        currency: "KGS",
      };
      const sig = mockGateway.generateSignature(cancelPayload);
      await paymentsService.handleWebhook("mock", { "x-mock-signature": sig }, cancelPayload);

      const dbPayment = await prisma.payment.findUnique({ where: { id: p.paymentId } });
      assert.equal(dbPayment?.status, PaymentStatus.CANCELED);
      assert.equal((await cabinetService.getLibrary(u1)).length, 0);
    });

    // E, F, G. Forged signature, wrong amount, wrong currency
    let activePayId = "";
    await t.test("E, F, G. Forged signature (401), wrong amount, and wrong currency are all rejected with 0 entitlements", async () => {
      const p = await paymentsService.initiatePayment(u1, order1Id);
      activePayId = p.paymentId;

      // E: Forged signature
      const goodPayload = {
        eventType: "payment.succeeded",
        orderId: order1Id,
        paymentId: activePayId,
        externalId: `ext_forged_${RUN_TAG}`,
        status: "SUCCEEDED",
        amount: 550,
        currency: "KGS",
      };
      await assert.rejects(
        () => paymentsService.handleWebhook("mock", { "x-mock-signature": "0".repeat(64) }, goodPayload),
        (err: any) => err?.code === "SIGNATURE_VERIFICATION_FAILED" || err?.statusCode === 401
      );

      // F: Wrong amount (1.00 vs 550.00)
      const badAmountPayload = { ...goodPayload, externalId: `ext_amt_${RUN_TAG}`, amount: 1 };
      await assert.rejects(
        () =>
          paymentsService.handleWebhook(
            "mock",
            { "x-mock-signature": mockGateway.generateSignature(badAmountPayload) },
            badAmountPayload
          ),
        (err: any) => err?.code === "PAYMENT_AMOUNT_MISMATCH" || err?.statusCode === 400
      );

      // G: Wrong currency (USD vs KGS)
      const badCurrencyPayload = { ...goodPayload, externalId: `ext_cur_${RUN_TAG}`, currency: "USD" };
      await assert.rejects(
        () =>
          paymentsService.handleWebhook(
            "mock",
            { "x-mock-signature": mockGateway.generateSignature(badCurrencyPayload) },
            badCurrencyPayload
          ),
        (err: any) => err?.code === "PAYMENT_CURRENCY_MISMATCH" || err?.statusCode === 400
      );

      assert.equal((await cabinetService.getLibrary(u1)).length, 0);
    });

    // H. Foreign Order ID (IDOR on payment init + unknown orderId on webhook)
    await t.test("H. Foreign Order ID blocked (403) on initiatePayment and unknown Order ID returns 404 on webhook", async () => {
      await assert.rejects(
        () => paymentsService.initiatePayment(u2, order1Id),
        (err: any) => err?.code === "FORBIDDEN" || err?.statusCode === 403
      );

      const unknownPayload = {
        eventType: "payment.succeeded",
        orderId: "00000000-0000-4000-8000-000000000099",
        externalId: `ext_unk_${RUN_TAG}`,
        status: "SUCCEEDED",
        amount: 550,
        currency: "KGS",
      };
      await assert.rejects(
        () =>
          paymentsService.handleWebhook(
            "mock",
            { "x-mock-signature": mockGateway.generateSignature(unknownPayload) },
            unknownPayload
          ),
        (err: any) => err?.code === "ORDER_NOT_FOUND" || err?.statusCode === 404
      );
    });

    // I. Payment re-initialization (idempotent reuse of active PENDING payment)
    await t.test("I. Re-initializing active PENDING payment reuses existing payment idempotently", async () => {
      const pRepeat = await paymentsService.initiatePayment(u1, order1Id);
      assert.equal(pRepeat.paymentId, activePayId);
    });

    // J. Bank timeout fails closed with 0 entitlements
    await t.test("J. Bank timeout during initiation fails closed with 0 entitlements", async () => {
      const timeoutGateway: IPaymentGateway = {
        gatewayName: "TIMEOUT_GW",
        initiatePayment: async () => {
          throw new Error("ETIMEDOUT: bank gateway timeout");
        },
        verifyWebhookSignature: () => false,
        parseWebhookPayload: () => {
          throw new Error("not used");
        },
        fetchPaymentStatus: async () => {
          throw new Error("ETIMEDOUT");
        },
      };
      const timeoutPayments = new PaymentsService(timeoutGateway, { client: prisma } as any, prisma);
      const ordTimeout = await createOrderFor(u2, createdVariants[1].id);
      await assert.rejects(
        () => timeoutPayments.initiatePayment(u2, ordTimeout.orderId),
        /ETIMEDOUT/
      );
      assert.equal((await cabinetService.getLibrary(u2)).length, 0);
    });

    // A, D, K, M. Successful payment + duplicate & concurrent callbacks + repeated downloads
    await t.test("A, D, K, M. Successful payment + concurrent/duplicate callbacks (idempotent) + repeated downloads", async () => {
      const okPayload = {
        eventType: "payment.succeeded",
        orderId: order1Id,
        paymentId: activePayId,
        externalId: `ext_ok_${RUN_TAG}`,
        status: "SUCCEEDED",
        amount: 550,
        currency: "KGS",
      };
      const sig = mockGateway.generateSignature(okPayload);

      // K: Concurrent callbacks
      await Promise.all([
        paymentsService.handleWebhook("mock", { "x-mock-signature": sig }, okPayload),
        paymentsService.handleWebhook("mock", { "x-mock-signature": sig }, okPayload),
      ]);

      // D: Subsequent duplicate callback
      await paymentsService.handleWebhook("mock", { "x-mock-signature": sig }, okPayload);

      const dbOrder = await prisma.order.findUnique({ where: { id: order1Id } });
      assert.equal(dbOrder?.status, OrderStatus.PAID);

      const lib = await cabinetService.getLibrary(u1);
      assert.equal(lib.length, 1, "Must have exactly 1 entitlement despite concurrent & duplicate webhooks");

      // M: Repeated downloads after payment
      const dl1 = await cabinetService.getDownloadUrl(u1, lib[0].entitlementId);
      const dl2 = await cabinetService.getDownloadUrl(u1, lib[0].entitlementId);
      assert.equal(storage.verifyPresignedUrl(dl1.downloadUrl).valid, true);
      assert.equal(storage.verifyPresignedUrl(dl2.downloadUrl).valid, true);
      const ent = await prisma.purchaseEntitlement.findUnique({ where: { id: lib[0].entitlementId } });
      assert.equal(ent?.downloadCount, 2);
    });

    // Production guards: simulatePaymentResult blocked in prod, return URLs & .env.staging.example hygiene
    await t.test("Production guards: simulatePaymentResult=403 in prod, cabinet return checks backend status, .env.staging.example safe", async () => {
      const prevNodeEnv = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = "production";
        await assert.rejects(
          () => paymentsService.simulatePaymentResult(u1, order1Id, "SUCCEEDED"),
          (err: any) => err?.code === "PAYMENT_SIMULATION_FORBIDDEN" && err?.statusCode === 403
        );
      } finally {
        if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = prevNodeEnv;
      }

      const cabinetPage = fs.readFileSync(
        path.resolve(__dirname, "../frontend/src/app/cabinet/page.tsx"),
        "utf8"
      );
      assert.ok(cabinetPage.includes('matchedOrder?.status === "PAID"'));
      assert.ok(cabinetPage.includes("Ожидаем подтверждение оплаты от банка"));

      const stagingEnv = fs.readFileSync(
        path.resolve(__dirname, "../.env.staging.example"),
        "utf8"
      );
      assert.ok(stagingEnv.includes("FREEDOM_PAY_MERCHANT_ID=REPLACE_WITH_"));
      assert.ok(stagingEnv.includes("RESEND_API_KEY=REPLACE_WITH_"));
      assert.ok(!stagingEnv.includes("sk_live_"));
    });
  } finally {
    const userIds = [user1.id, user2.id];
    const orders = await prisma.order.findMany({ where: { userId: { in: userIds } }, select: { id: true } });
    const orderIds = orders.map((o) => o.id);
    const pays = await prisma.payment.findMany({ where: { orderId: { in: orderIds } }, select: { id: true } });
    const payIds = pays.map((p) => p.id);

    await prisma.downloadLog.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.purchaseEntitlement.deleteMany({ where: { userId: { in: userIds } } });
    if (payIds.length) {
      await prisma.paymentWebhookEvent.deleteMany({ where: { paymentId: { in: payIds } } });
    }
    for (const oid of [...orderIds, "00000000-0000-4000-8000-000000000099"]) {
      await prisma.paymentWebhookEvent.deleteMany({ where: { rawPayload: { path: ["orderId"], equals: oid } } });
    }
    await prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.cartItem.deleteMany({ where: { cart: { userId: { in: userIds } } } });
    await prisma.cart.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.productInstruction.deleteMany({ where: { productId: product.id } });
    const dfIds = createdDigitalFiles.map((d) => d.id);
    if (dfIds.length) {
      await prisma.digitalFile.updateMany({ where: { id: { in: dfIds } }, data: { currentVersionId: null } });
      await prisma.fileVersion.deleteMany({ where: { digitalFileId: { in: dfIds } } });
      await prisma.digitalFile.deleteMany({ where: { id: { in: dfIds } } });
    }
    await prisma.productVariant.deleteMany({ where: { id: { in: createdVariants.map((v) => v.id) } } });
    await prisma.product.deleteMany({ where: { id: product.id } });
    await prisma.category.deleteMany({ where: { id: category.id } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });

    assert.equal(await prisma.product.count(), productsBefore, "0 leaked DB products");
    await prisma.$disconnect();
  }
});
