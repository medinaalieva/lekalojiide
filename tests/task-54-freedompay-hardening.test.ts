import * as assert from "node:assert";
import * as crypto from "node:crypto";
import { PrismaClient, FileType, Role, OrderStatus, PaymentStatus } from "@prisma/client";
import { FreedomPayGateway } from "../src/modules/payments/gateways/freedom-pay.gateway";
import { MockPaymentGateway } from "../src/modules/payments/gateways/mock-payment.gateway";
import { resolvePaymentGateway } from "../src/modules/payments/payments.module";
import { PaymentsService } from "../src/modules/payments/payments.service";
import { PaymentWebhooksController } from "../src/modules/payments/payment-webhooks.controller";
import { CartService } from "../src/modules/cart/cart.service";
import { OrdersService } from "../src/modules/orders/orders.service";
import { assertTestEnvironmentSafe } from "../src/utils/test-data-guard";

const prisma = new PrismaClient();

async function runTests() {
  assertTestEnvironmentSafe("tests/task-54-freedompay-hardening.test.ts");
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

  console.log("=== TASK 54: FREEDOMPAY SECURITY, RESULT URL XML & STATE MACHINE TESTS ===");

  // --- 1. CREDENTIALS & NO HARDCODED SECRET ---
  await test("CRED 1: Production without credentials throws FREEDOM_PAY_CONFIG_INVALID without leaking secrets", () => {
    const gw = new FreedomPayGateway();
    assert.throws(
      () => gw.validateStartupConfig({ NODE_ENV: "production" }),
      (err: any) => {
        const msg = String(err?.message || "");
        return (
          msg.includes("FREEDOM_PAY_CONFIG_INVALID") &&
          msg.includes("FREEDOM_PAY_MERCHANT_ID") &&
          msg.includes("FREEDOM_PAY_SECRET_KEY")
        );
      }
    );
  });

  await test("CRED 2: Hardcoded test_secret_ fallback is completely rejected in generateSignature & verifyWebhookSignature", () => {
    const prevM = process.env.FREEDOM_PAY_MERCHANT_ID;
    const prevS = process.env.FREEDOM_PAY_SECRET_KEY;
    const prevM2 = process.env.FREEDOMPAY_MERCHANT_ID;
    const prevS2 = process.env.FREEDOMPAY_SECRET_KEY;
    try {
      delete process.env.FREEDOM_PAY_MERCHANT_ID;
      delete process.env.FREEDOM_PAY_SECRET_KEY;
      delete process.env.FREEDOMPAY_MERCHANT_ID;
      delete process.env.FREEDOMPAY_SECRET_KEY;

      const gw = new FreedomPayGateway();
      assert.strictEqual(gw.hasCredentials(), false);
      assert.throws(() => gw.generateSignature("result", { pg_order_id: "1" }), /FREEDOM_PAY_SECRET_MISSING/);
      assert.throws(
        () => gw.generateSignature("result", { pg_order_id: "1" }, "test_secret_key_lekalozhiide"),
        /FREEDOM_PAY_SECRET_MISSING/
      );
      // Forged webhook using old hardcoded secret MUST fail closed
      assert.strictEqual(
        gw.verifyWebhookSignature({}, { pg_order_id: "1", pg_sig: "deadbeef".repeat(4) }),
        false
      );
    } finally {
      if (prevM !== undefined) process.env.FREEDOM_PAY_MERCHANT_ID = prevM;
      if (prevS !== undefined) process.env.FREEDOM_PAY_SECRET_KEY = prevS;
      if (prevM2 !== undefined) process.env.FREEDOMPAY_MERCHANT_ID = prevM2;
      if (prevS2 !== undefined) process.env.FREEDOMPAY_SECRET_KEY = prevS2;
    }
  });

  await test("CRED 3: Valid production FreedomPay config passes validateStartupConfig", () => {
    const gw = new FreedomPayGateway();
    gw.validateStartupConfig({
      NODE_ENV: "production",
      FREEDOM_PAY_MERCHANT_ID: "555001",
      FREEDOM_PAY_SECRET_KEY: "real_prod_secret_example_value",
      FREEDOM_PAY_API_URL: "https://api.freedompay.kg",
      APP_URL: "https://api.lekalozhiyde.kg",
      FRONTEND_URL: "https://lekalozhiyde.kg",
    });
  });

  // --- 2. MOCK GATEWAY FORBIDDEN IN PRODUCTION ---
  await test("MOCK 1: resolvePaymentGateway blocks MockPaymentGateway and unconfigured gateway in NODE_ENV=production", () => {
    const mockGw = new MockPaymentGateway();
    const fpGw = new FreedomPayGateway();

    assert.throws(
      () => resolvePaymentGateway(mockGw, fpGw, { NODE_ENV: "production", PAYMENT_GATEWAY: "mock" }),
      /PAYMENT_MOCK_FORBIDDEN_IN_PRODUCTION/
    );
    assert.throws(
      () => resolvePaymentGateway(mockGw, fpGw, { NODE_ENV: "production" }),
      /PAYMENT_GATEWAY_UNCONFIGURED_IN_PRODUCTION/
    );
    assert.throws(
      () => resolvePaymentGateway(mockGw, fpGw, { NODE_ENV: "production", PAYMENT_GATEWAY: "FREEDOM_PAY" }),
      /FREEDOM_PAY_CONFIG_INVALID/
    );
    // Development allows mock
    const devGw = resolvePaymentGateway(mockGw, fpGw, { NODE_ENV: "development", PAYMENT_GATEWAY: "mock" });
    assert.strictEqual(devGw, mockGw);
  });

  await test("MOCK 2: PaymentsService.getGateway('mock') throws 403 in NODE_ENV=production", () => {
    const prevEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "production";
      const svc = new PaymentsService(new MockPaymentGateway(), undefined, prisma);
      assert.throws(
        () => svc.getGateway("mock"),
        (err: any) => err?.code === "PAYMENT_MOCK_FORBIDDEN_IN_PRODUCTION"
      );
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  // --- 3. FETCH PAYMENT STATUS FAIL-CLOSED ---
  await test("STATUS 1: fetchPaymentStatus fails closed without credentials (never returns SUCCEEDED)", async () => {
    const gw = new FreedomPayGateway();
    await assert.rejects(() => gw.fetchPaymentStatus("FP-123"), /FREEDOM_PAY_CREDENTIALS_MISSING/);
  });

  // --- 4. SIGNATURE & RESULT URL XML RESPONSE ---
  await test("SIGNATURE & XML: Valid signature accepted, tampered rejected, XML response properly signed", async () => {
    const prevM = process.env.FREEDOM_PAY_MERCHANT_ID;
    const prevS = process.env.FREEDOM_PAY_SECRET_KEY;
    try {
      process.env.FREEDOM_PAY_MERCHANT_ID = "555123";
      process.env.FREEDOM_PAY_SECRET_KEY = "unit_only_nonprod_secret_987654";
      const gw = new FreedomPayGateway();
      assert.strictEqual(gw.hasCredentials(), true);

      const payload: Record<string, any> = {
        pg_order_id: "00000000-0000-4000-8000-000000000001",
        pg_payment_id: "FP-999",
        pg_amount: "1400.00",
        pg_currency: "KGS",
        pg_result: "1",
        pg_salt: "abcd1234",
      };
      payload.pg_sig = gw.generateSignature("freedompay", payload);
      assert.strictEqual(gw.verifyWebhookSignature({}, payload), true);

      // Tampered amount invalidates signature
      assert.strictEqual(gw.verifyWebhookSignature({}, { ...payload, pg_amount: "1.00" }), false);

      // Signed XML response
      const xmlOut = gw.generateWebhookResponse("ok", "Платеж успешно обработан", "salt123");
      assert.ok(xmlOut.xml.includes("<pg_status>ok</pg_status>"));
      assert.ok(xmlOut.xml.includes(`<pg_sig>${xmlOut.json.pg_sig}</pg_sig>`));

      // Controller XML response on application/x-www-form-urlencoded
      let sentCode = 0;
      let sentContentType = "";
      let sentBody = "";
      const fakeReply: any = {
        code: (c: number) => {
          sentCode = c;
          return fakeReply;
        },
        header: (k: string, v: string) => {
          if (k.toLowerCase() === "content-type") sentContentType = v;
          return fakeReply;
        },
        send: (b: string) => {
          sentBody = b;
          return fakeReply;
        },
      };
      const fakeSvc: any = {
        handleWebhook: async () => ({ received: true }),
      };
      const ctrl = new PaymentWebhooksController(fakeSvc, gw);
      await ctrl.handleWebhookPlural(
        "freedompay",
        { headers: { "content-type": "application/x-www-form-urlencoded" }, body: payload } as any,
        fakeReply
      );
      assert.strictEqual(sentCode, 200);
      assert.ok(sentContentType.includes("application/xml"));
      assert.ok(sentBody.includes("<pg_status>ok</pg_status>"));
    } finally {
      if (prevM === undefined) delete process.env.FREEDOM_PAY_MERCHANT_ID;
      else process.env.FREEDOM_PAY_MERCHANT_ID = prevM;
      if (prevS === undefined) delete process.env.FREEDOM_PAY_SECRET_KEY;
      else process.env.FREEDOM_PAY_SECRET_KEY = prevS;
    }
  });

  // --- 5. REAL POSTGRESQL STATE MACHINE, MISMATCHES, CONCURRENT & TERMINAL STATES ---
  const suffix = Date.now().toString();
  let userId = "";
  let catId = "";
  let prodId = "";
  const createdOrderIds: string[] = [];

  try {
    const user = await prisma.user.create({
      data: {
        email: `task54_user_${suffix}@test.local`,
        passwordHash: "hash",
        firstName: "T54",
        lastName: "User",
        role: Role.CUSTOMER,
        isActive: true,
      },
    });
    userId = user.id;

    const cat = await prisma.category.create({
      data: { title: `T54 Cat ${suffix}`, slug: `t54-cat-${suffix}`, isActive: true },
    });
    catId = cat.id;

    const prod = await prisma.product.create({
      data: {
        categoryId: catId,
        title: `T54 Coat ${suffix}`,
        slug: `t54-coat-${suffix}`,
        description: "Isolated test coat for TASK 54",
        basePrice: 550,
        hasBundleOption: true,
        bundlePrice: 1400,
        isActive: true,
      },
    });
    prodId = prod.id;

    await prisma.productInstruction.create({
      data: {
        productId: prodId,
        title: "Инструкция по пошиву",
        s3Bucket: "lekalojiide-pattern-files-dev",
        s3Key: `instructions/${prodId}/v1.pdf`,
        fileName: "guide.pdf",
        fileSizeBytes: BigInt(20000),
        checksumSha256: "d".repeat(64),
        version: 1,
        isActive: true,
      },
    });

    const sizes = await prisma.size.findMany({ where: { code: { in: ["42", "44", "46", "48"] } } });
    const heights = await prisma.height.findMany({ where: { code: { in: ["164-170", "170-176"] } } });
    const formats = await prisma.format.findMany({ where: { code: { in: ["A4", "PLOTTER_900"] } } });

    for (const s of sizes) {
      for (const h of heights) {
        for (const f of formats) {
          const v = await prisma.productVariant.create({
            data: {
              productId: prodId,
              sizeId: s.id,
              heightId: h.id,
              formatId: f.id,
              sku: `T54-${suffix}-${s.code}-${h.code}-${f.code}`,
              isActive: true,
            },
          });
          const df = await prisma.digitalFile.create({
            data: { variantId: v.id, fileType: FileType.PATTERN, title: `P ${v.sku}`, isActive: true },
          });
          const fv = await prisma.fileVersion.create({
            data: {
              digitalFileId: df.id,
              versionNumber: 1,
              s3Bucket: "lekalojiide-pattern-files-dev",
              s3Key: `patterns/${prodId}/${v.sku}/v1.pdf`,
              originalFileName: `${prod.slug}-${s.code}-${h.code}-${f.code}.pdf`,
              fileSizeBytes: BigInt(15000),
              checksumSha256: crypto.randomBytes(32).toString("hex"),
              mimeType: "application/pdf",
              isVerified: true,
            },
          });
          await prisma.digitalFile.update({ where: { id: df.id }, data: { currentVersionId: fv.id } });
        }
      }
    }

    const cartSvc = new CartService(undefined, prisma);
    const ordersSvc = new OrdersService(undefined, prisma);

    const prevM = process.env.FREEDOM_PAY_MERCHANT_ID;
    const prevS = process.env.FREEDOM_PAY_SECRET_KEY;
    process.env.FREEDOM_PAY_MERCHANT_ID = "555999";
    process.env.FREEDOM_PAY_SECRET_KEY = "isolated_local_test_secret_abc123";
    const fpGw = new FreedomPayGateway();
    const paymentsSvc = new PaymentsService(fpGw, undefined, prisma, fpGw);

    try {
      const authUser = { sub: userId, email: user.email, role: Role.CUSTOMER, sessionId: "s54" };

      await cartSvc.addItem(userId, { productId: prodId, variantId: undefined, isFullBundle: true });
      const orderRes = await ordersSvc.checkout(authUser, {});
      createdOrderIds.push(orderRes.orderId);

      // Создаём инициированную запись Payment (как при штатном initiatePayment)
      await prisma.payment.create({
        data: {
          orderId: orderRes.orderId,
          paymentGateway: "FREEDOM_PAY",
          externalId: `FP-OK-${suffix}`,
          idempotencyKey: `idem-${suffix}-main`,
          amount: 1400,
          currency: "KGS",
          status: PaymentStatus.PENDING,
        },
      });

      // 0 entitlements before payment
      await test("STATE 1: Zero entitlements exist before confirmed payment", async () => {
        const count = await prisma.purchaseEntitlement.count({ where: { userId } });
        assert.strictEqual(count, 0);
      });

      // Amount mismatch rejected
      await test("STATE 2: Amount mismatch (1.00 vs 1400.00) is rejected with 0 entitlements", async () => {
        const badAmt: Record<string, any> = {
          pg_order_id: orderRes.orderId,
          pg_payment_id: "FP-BAD-AMT",
          pg_amount: "1.00",
          pg_currency: "KGS",
          pg_result: "1",
          pg_salt: "s1",
        };
        badAmt.pg_sig = fpGw.generateSignature("freedompay", badAmt);
        await assert.rejects(() => paymentsSvc.handleWebhook("freedompay", {}, badAmt), /AMOUNT|сумм/i);
        assert.strictEqual(await prisma.purchaseEntitlement.count({ where: { userId } }), 0);
      });

      // Currency mismatch rejected
      await test("STATE 3: Currency mismatch (USD vs KGS) is rejected with 0 entitlements", async () => {
        const badCur: Record<string, any> = {
          pg_order_id: orderRes.orderId,
          pg_payment_id: "FP-BAD-CUR",
          pg_amount: "1400.00",
          pg_currency: "USD",
          pg_result: "1",
          pg_salt: "s2",
        };
        badCur.pg_sig = fpGw.generateSignature("freedompay", badCur);
        await assert.rejects(() => paymentsSvc.handleWebhook("freedompay", {}, badCur), /CURRENCY|валют/i);
        assert.strictEqual(await prisma.purchaseEntitlement.count({ where: { userId } }), 0);
      });

      // Concurrent duplicate SUCCEEDED callbacks -> exactly 16 entitlements, 0 duplicates
      await test("STATE 4: Concurrent SUCCEEDED FreedomPay callbacks grant exactly 16 entitlements (idempotent)", async () => {
        const goodCb: Record<string, any> = {
          pg_order_id: orderRes.orderId,
          pg_payment_id: `FP-OK-${suffix}`,
          pg_amount: "1400.00",
          pg_currency: "KGS",
          pg_result: "1",
          pg_salt: "s3",
        };
        goodCb.pg_sig = fpGw.generateSignature("freedompay", goodCb);

        await Promise.all([
          paymentsSvc.handleWebhook("freedompay", {}, goodCb),
          paymentsSvc.handleWebhook("freedompay", {}, goodCb),
        ]);

        const ents = await prisma.purchaseEntitlement.count({ where: { userId } });
        assert.strictEqual(ents, 16, "Bundle ALL must grant exactly 16 entitlements even under concurrent webhooks");
      });

      // Terminal states (REFUNDED & CANCELLED) cannot transition back to PAID
      await test("STATE 5: REFUNDED and CANCELLED orders ignore delayed SUCCEEDED webhook", async () => {
        for (const terminalStatus of [OrderStatus.CANCELLED, OrderStatus.REFUNDED, OrderStatus.PARTIALLY_REFUNDED]) {
          await cartSvc.addItem(userId, { productId: prodId, variantId: undefined, isFullBundle: true });
          const ord = await ordersSvc.checkout(authUser, {});
          createdOrderIds.push(ord.orderId);
          await prisma.payment.create({
            data: {
              orderId: ord.orderId,
              paymentGateway: "FREEDOM_PAY",
              externalId: `FP-TERM-${terminalStatus}`,
              idempotencyKey: `idem-${suffix}-${terminalStatus}`,
              amount: 1400,
              currency: "KGS",
              status: PaymentStatus.PENDING,
            },
          });
          await prisma.order.update({ where: { id: ord.orderId }, data: { status: terminalStatus } });

          const delayedCb: Record<string, any> = {
            pg_order_id: ord.orderId,
            pg_payment_id: `FP-TERM-${terminalStatus}`,
            pg_amount: "1400.00",
            pg_currency: "KGS",
            pg_result: "1",
            pg_salt: "s4",
          };
          delayedCb.pg_sig = fpGw.generateSignature("freedompay", delayedCb);
          const res: any = await paymentsSvc.handleWebhook("freedompay", {}, delayedCb);
          assert.strictEqual(res.ignored, true);

          const refreshed = await prisma.order.findUnique({ where: { id: ord.orderId } });
          assert.strictEqual(refreshed?.status, terminalStatus);
        }
      });
    } finally {
      if (prevM === undefined) delete process.env.FREEDOM_PAY_MERCHANT_ID;
      else process.env.FREEDOM_PAY_MERCHANT_ID = prevM;
      if (prevS === undefined) delete process.env.FREEDOM_PAY_SECRET_KEY;
      else process.env.FREEDOM_PAY_SECRET_KEY = prevS;
    }
  } finally {
    if (userId) {
      await prisma.purchaseEntitlement.deleteMany({ where: { userId } }).catch(() => {});
      await prisma.cartItem.deleteMany({ where: { cart: { userId } } }).catch(() => {});
      await prisma.cart.deleteMany({ where: { userId } }).catch(() => {});
    }
    if (createdOrderIds.length > 0) {
      await prisma.payment.deleteMany({ where: { orderId: { in: createdOrderIds } } }).catch(() => {});
      await prisma.orderItem.deleteMany({ where: { orderId: { in: createdOrderIds } } }).catch(() => {});
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } }).catch(() => {});
    }
    if (prodId) {
      await prisma.productInstruction.deleteMany({ where: { productId: prodId } }).catch(() => {});
      const vRows = await prisma.productVariant.findMany({ where: { productId: prodId }, select: { id: true } });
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
      await prisma.product.delete({ where: { id: prodId } }).catch(() => {});
    }
    if (catId) {
      await prisma.category.delete({ where: { id: catId } }).catch(() => {});
    }
    if (userId) {
      await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }

  console.log(`\nTASK 54 FreedomPay hardening suite finished: ${passed}/12 passed.`);
}

runTests();
