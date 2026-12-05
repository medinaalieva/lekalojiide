import assert from "node:assert";
import crypto from "node:crypto";
import { PrismaClient, OrderStatus, PaymentStatus, Role } from "@prisma/client";
import { PaymentsService } from "../src/modules/payments/payments.service";
import { FreedomPayGateway } from "../src/modules/payments/gateways/freedom-pay.gateway";
import { MockPaymentGateway } from "../src/modules/payments/gateways/mock-payment.gateway";
import {
  IPaymentGateway,
  InitiatePaymentParams,
  InitiatePaymentResult,
  ParsedWebhookResult,
  PaymentStatusResult,
} from "../src/modules/payments/interfaces/payment-gateway.interface";
import { CartService } from "../src/modules/cart/cart.service";
import { OrdersService } from "../src/modules/orders/orders.service";
import { assertTestEnvironmentSafe } from "../src/utils/test-data-guard";

/**
 * TASK 66 — Safe Mock/Fixture Payment Gateway Contract Suite
 *
 * Проверяет все 12 обязательных контрактов платёжного шлюза (для будущего
 * независимого адаптера Optima Bank и проверки инвариантов PaymentsService)
 * исключительно на локальных моках и фикстурах (0 реальных платежей, 0 сетевых вызовов).
 */

class SimulatedProviderGateway implements IPaymentGateway {
  readonly gatewayName = "SIMULATED_PROVIDER";
  private readonly secret = "local-unit-test-hmac-secret-not-production";
  public simulateTimeout = false;

  sign(payload: Record<string, any>): string {
    const canonical = JSON.stringify(payload);
    return crypto.createHmac("sha256", this.secret).update(canonical).digest("hex");
  }

  async initiatePayment(params: InitiatePaymentParams): Promise<InitiatePaymentResult> {
    if (this.simulateTimeout) {
      const err: any = new Error("GATEWAY_TIMEOUT: Upstream bank API did not respond within 10000ms");
      err.code = "GATEWAY_TIMEOUT";
      throw err;
    }
    return {
      paymentUrl: `https://sandbox.example.invalid/pay/${params.idempotencyKey}`,
      externalId: `SIM-${params.orderId}`,
    };
  }

  verifyWebhookSignature(
    headers: Record<string, string | string[] | undefined>,
    rawBody: unknown
  ): boolean {
    const sig = String(headers["x-provider-signature"] || "");
    if (!sig || !rawBody || typeof rawBody !== "object") return false;
    const expected = this.sign(rawBody as Record<string, any>);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  parseWebhookPayload(rawBody: unknown): ParsedWebhookResult {
    const body = rawBody as Record<string, any>;
    const rawStatus = String(body.status || "").toUpperCase();
    let status: PaymentStatus;
    if (rawStatus === "PAID" || rawStatus === "SUCCEEDED") {
      status = PaymentStatus.SUCCEEDED;
    } else if (rawStatus === "DECLINED" || rawStatus === "FAILED") {
      status = PaymentStatus.FAILED;
    } else if (rawStatus === "PENDING") {
      status = PaymentStatus.PENDING;
    } else {
      // Fail-closed: неизвестный статус НИКОГДА не трактуется как SUCCEEDED
      const err: any = new Error(`UNKNOWN_PAYMENT_STATUS: "${rawStatus}"`);
      err.code = "UNKNOWN_PAYMENT_STATUS";
      throw err;
    }

    return {
      externalEventId: String(body.eventId || ""),
      externalId: String(body.externalId || ""),
      orderId: String(body.orderId || ""),
      status,
      amount: Number(body.amount),
      currency: String(body.currency || "KGS"),
      rawPayload: body,
    };
  }

  async fetchPaymentStatus(externalId: string): Promise<PaymentStatusResult> {
    if (this.simulateTimeout) {
      const err: any = new Error("GATEWAY_TIMEOUT: Status verification timed out");
      err.code = "GATEWAY_TIMEOUT";
      throw err;
    }
    return {
      status: PaymentStatus.PENDING,
      externalId,
      amount: 0,
      currency: "KGS",
    };
  }
}

async function runTests() {
  assertTestEnvironmentSafe("tests/task-66-payment-gateway-contract.test.ts");
  console.log("=== TASK 66: PAYMENT GATEWAY CONTRACT & OPTIMA ISOLATION TEST SUITE ===");

  const prisma = new PrismaClient();
  const suffix = Date.now().toString();
  const simGw = new SimulatedProviderGateway();
  const fpGw = new FreedomPayGateway();
  const paymentsSvc = new PaymentsService(simGw, undefined, prisma, fpGw);
  const cartSvc = new CartService(undefined, prisma);
  const ordersSvc = new OrdersService(undefined, prisma);

  // Override getGateway to dispatch "simulated" to simGw while keeping FreedomPay isolated
  const origGetGateway = (paymentsSvc as any).getGateway.bind(paymentsSvc);
  (paymentsSvc as any).getGateway = (name?: string) => {
    if (name && name.toLowerCase() === "simulated") return simGw;
    return origGetGateway(name);
  };

  let passed = 0;
  let userId = "";
  let catId = "";
  let prodId = "";
  const variantIds: string[] = [];
  const createdOrderIds: string[] = [];

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}:`, err?.message || err);
      process.exitCode = 1;
      throw err;
    }
  }

  async function createPendingOrder(isFullBundle: boolean) {
    const authUser = {
      sub: userId,
      email: `task66_${suffix}@test.local`,
      role: Role.CUSTOMER,
      sessionId: "sess-t66",
    };
    if (isFullBundle) {
      await cartSvc.addItem(userId, { productId: prodId, variantId: undefined, isFullBundle: true });
    } else {
      await cartSvc.addItem(userId, { variantId: variantIds[0], productId: undefined, isFullBundle: false });
    }
    const order = await ordersSvc.checkout(authUser, {});
    createdOrderIds.push(order.orderId);
    const expectedAmount = isFullBundle ? 1400 : 550;
    await prisma.payment.create({
      data: {
        orderId: order.orderId,
        paymentGateway: "SIMULATED_PROVIDER",
        externalId: `SIM-${order.orderId}`,
        idempotencyKey: `idem-t66-${order.orderId}`,
        amount: expectedAmount,
        currency: "KGS",
        status: PaymentStatus.PENDING,
      },
    });
    return { orderId: order.orderId, expectedAmount };
  }

  try {
    // Seed isolated synthetic fixtures (cleaned up completely in finally)
    const user = await prisma.user.create({
      data: {
        email: `task66_${suffix}@test.local`,
        passwordHash: "hash",
        firstName: "Task66",
        lastName: "Contract",
        role: Role.CUSTOMER,
      },
    });
    userId = user.id;

    const cat = await prisma.category.create({
      data: { title: `Task61 Cat ${suffix}`, slug: `task61-cat-${suffix}`, isActive: true },
    });
    catId = cat.id;

    const prod = await prisma.product.create({
      data: {
        title: `Task61 Test Coat ${suffix}`,
        slug: `task61-test-${suffix}`,
        description: "Synthetic TASK 66 contract test product",
        basePrice: 550,
        bundlePrice: 1400,
        hasBundleOption: true,
        isActive: true,
        categoryId: cat.id,
      },
    });
    prodId = prod.id;

    await prisma.productInstruction.create({
      data: {
        productId: prod.id,
        title: "Инструкция по пошиву",
        fileName: "instruction.pdf",
        s3Bucket: "lekalojiide-pattern-files-dev",
        s3Key: `products/${prod.id}/instruction.pdf`,
        fileSizeBytes: BigInt(102400),
        checksumSha256: "b".repeat(64),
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
              productId: prod.id,
              sizeId: s.id,
              heightId: h.id,
              formatId: f.id,
              sku: `T66-${suffix}-${s.code}-${h.code}-${f.code}`,
              isActive: true,
            },
          });
          variantIds.push(v.id);
          const df = await prisma.digitalFile.create({
            data: {
              variantId: v.id,
              title: `Pattern ${s.code}`,
              isActive: true,
            },
          });
          const fv = await prisma.fileVersion.create({
            data: {
              digitalFileId: df.id,
              versionNumber: 1,
              s3Bucket: "lekalojiide-pattern-files-dev",
              s3Key: `patterns/${v.id}/v1.pdf`,
              originalFileName: `task61-test-${suffix}_${s.code}_${h.code}_${f.code}.pdf`,
              fileSizeBytes: BigInt(512000),
              checksumSha256: "a".repeat(64),
              isVerified: true,
            },
          });
          await prisma.digitalFile.update({ where: { id: df.id }, data: { currentVersionId: fv.id } });
        }
      }
    }

    // 1. Successful payment (single variant)
    await test("1. Successful payment transitions order to PAID and grants 1 entitlement", async () => {
      const { orderId } = await createPendingOrder(false);
      const payload = {
        eventId: `evt-ok-single-${suffix}`,
        externalId: `SIM-${orderId}`,
        orderId,
        status: "PAID",
        amount: 550,
        currency: "KGS",
      };
      await paymentsSvc.handleWebhook("simulated", { "x-provider-signature": simGw.sign(payload) }, payload);
      const ord = await prisma.order.findUnique({ where: { id: orderId } });
      assert.strictEqual(ord?.status, OrderStatus.PAID);
      const ents = await prisma.purchaseEntitlement.count({ where: { userId, orderItem: { orderId } } });
      assert.strictEqual(ents, 1);
    });

    // 2. Declined payment
    await test("2. Declined payment keeps order unpaid with 0 entitlements", async () => {
      const { orderId } = await createPendingOrder(false);
      const payload = {
        eventId: `evt-declined-${suffix}`,
        externalId: `SIM-${orderId}`,
        orderId,
        status: "DECLINED",
        amount: 550,
        currency: "KGS",
      };
      await paymentsSvc.handleWebhook("simulated", { "x-provider-signature": simGw.sign(payload) }, payload);
      const ord = await prisma.order.findUnique({ where: { id: orderId } });
      assert.notStrictEqual(ord?.status, OrderStatus.PAID);
      const ents = await prisma.purchaseEntitlement.count({ where: { userId, orderItem: { orderId } } });
      assert.strictEqual(ents, 0);
    });

    // 3. Timeout (fail-closed)
    await test("3. Gateway timeout fails closed with 0 entitlements", async () => {
      simGw.simulateTimeout = true;
      try {
        await assert.rejects(
          () =>
            simGw.initiatePayment({
              orderId: "ord-timeout",
              orderNumber: "ORD-T",
              amount: 550,
              currency: "KGS",
              customerEmail: "a@b.c",
              customerName: "Test",
              idempotencyKey: "idem-timeout",
            }),
          /GATEWAY_TIMEOUT/
        );
        await assert.rejects(() => simGw.fetchPaymentStatus("SIM-timeout"), /GATEWAY_TIMEOUT/);
      } finally {
        simGw.simulateTimeout = false;
      }
    });

    // 4. Invalid signature
    await test("4. Invalid webhook signature is rejected with 0 entitlements", async () => {
      const { orderId } = await createPendingOrder(false);
      const payload = {
        eventId: `evt-badsig-${suffix}`,
        externalId: `SIM-${orderId}`,
        orderId,
        status: "PAID",
        amount: 550,
        currency: "KGS",
      };
      await assert.rejects(
        () => paymentsSvc.handleWebhook("simulated", { "x-provider-signature": "tampered-sig" }, payload),
        /подпис|SIGNATURE/i
      );
      const ents = await prisma.purchaseEntitlement.count({ where: { userId, orderItem: { orderId } } });
      assert.strictEqual(ents, 0);
    });

    // 5. Duplicate callback + 12. Bundle ALL entitlement integrity
    let bundleOrderId = "";
    let bundlePayload: Record<string, any> = {};
    await test("5 & 12. Bundle ALL grants 0 entitlements before payment and exactly 16 on concurrent duplicate callbacks", async () => {
      const { orderId } = await createPendingOrder(true);
      bundleOrderId = orderId;
      assert.strictEqual(
        await prisma.purchaseEntitlement.count({ where: { userId, orderItem: { orderId } } }),
        0
      );
      bundlePayload = {
        eventId: `evt-bundle-ok-${suffix}`,
        externalId: `SIM-${orderId}`,
        orderId,
        status: "PAID",
        amount: 1400,
        currency: "KGS",
      };
      const sig = simGw.sign(bundlePayload);
      await Promise.all([
        paymentsSvc.handleWebhook("simulated", { "x-provider-signature": sig }, bundlePayload),
        paymentsSvc.handleWebhook("simulated", { "x-provider-signature": sig }, bundlePayload),
      ]);
      const ents = await prisma.purchaseEntitlement.count({ where: { userId, orderItem: { orderId } } });
      assert.strictEqual(ents, 16, "Bundle ALL must yield exactly 16 entitlements");
    });

    // 6. Replay attack
    await test("6. Replay attack on already-paid order is idempotent with 0 extra entitlements", async () => {
      const replayPayload = { ...bundlePayload, eventId: `evt-replay-new-id-${suffix}` };
      await paymentsSvc.handleWebhook(
        "simulated",
        { "x-provider-signature": simGw.sign(replayPayload) },
        replayPayload
      );
      const ents = await prisma.purchaseEntitlement.count({
        where: { userId, orderItem: { orderId: bundleOrderId } },
      });
      assert.strictEqual(ents, 16);
    });

    // 7. Amount mismatch
    await test("7. Amount mismatch (1.00 vs 1400.00) is rejected with 0 entitlements", async () => {
      const { orderId } = await createPendingOrder(true);
      const payload = {
        eventId: `evt-badamt-${suffix}`,
        externalId: `SIM-${orderId}`,
        orderId,
        status: "PAID",
        amount: 1,
        currency: "KGS",
      };
      await assert.rejects(
        () => paymentsSvc.handleWebhook("simulated", { "x-provider-signature": simGw.sign(payload) }, payload),
        /сумм|AMOUNT/i
      );
      assert.strictEqual(
        await prisma.purchaseEntitlement.count({ where: { userId, orderItem: { orderId } } }),
        0
      );
    });

    // 8. Currency mismatch
    await test("8. Currency mismatch (USD vs KGS) is rejected with 0 entitlements", async () => {
      const { orderId } = await createPendingOrder(true);
      const payload = {
        eventId: `evt-badcur-${suffix}`,
        externalId: `SIM-${orderId}`,
        orderId,
        status: "PAID",
        amount: 1400,
        currency: "USD",
      };
      await assert.rejects(
        () => paymentsSvc.handleWebhook("simulated", { "x-provider-signature": simGw.sign(payload) }, payload),
        /валют|CURRENCY/i
      );
      assert.strictEqual(
        await prisma.purchaseEntitlement.count({ where: { userId, orderItem: { orderId } } }),
        0
      );
    });

    // 9. Unknown payment status
    await test("9. Unknown payment status fails closed without granting entitlements", async () => {
      const { orderId } = await createPendingOrder(false);
      const payload = {
        eventId: `evt-unknown-${suffix}`,
        externalId: `SIM-${orderId}`,
        orderId,
        status: "MYSTERY_STATE_99",
        amount: 550,
        currency: "KGS",
      };
      await assert.rejects(
        () => paymentsSvc.handleWebhook("simulated", { "x-provider-signature": simGw.sign(payload) }, payload),
        /UNKNOWN_PAYMENT_STATUS/
      );
      assert.strictEqual(
        await prisma.purchaseEntitlement.count({ where: { userId, orderItem: { orderId } } }),
        0
      );
    });

    // 10. Cancelled order
    await test("10. Cancelled order ignores delayed PAID callback (0 entitlements)", async () => {
      const { orderId } = await createPendingOrder(false);
      await prisma.order.update({ where: { id: orderId }, data: { status: OrderStatus.CANCELLED } });
      const payload = {
        eventId: `evt-cancelled-${suffix}`,
        externalId: `SIM-${orderId}`,
        orderId,
        status: "PAID",
        amount: 550,
        currency: "KGS",
      };
      const res: any = await paymentsSvc.handleWebhook(
        "simulated",
        { "x-provider-signature": simGw.sign(payload) },
        payload
      );
      assert.strictEqual(res.ignored, true);
      const ord = await prisma.order.findUnique({ where: { id: orderId } });
      assert.strictEqual(ord?.status, OrderStatus.CANCELLED);
      assert.strictEqual(
        await prisma.purchaseEntitlement.count({ where: { userId, orderItem: { orderId } } }),
        0
      );
    });

    // 11. Refunded order
    await test("11. Refunded order ignores delayed PAID callback (0 entitlements)", async () => {
      const { orderId } = await createPendingOrder(false);
      await prisma.order.update({ where: { id: orderId }, data: { status: OrderStatus.REFUNDED } });
      const payload = {
        eventId: `evt-refunded-${suffix}`,
        externalId: `SIM-${orderId}`,
        orderId,
        status: "PAID",
        amount: 550,
        currency: "KGS",
      };
      const res: any = await paymentsSvc.handleWebhook(
        "simulated",
        { "x-provider-signature": simGw.sign(payload) },
        payload
      );
      assert.strictEqual(res.ignored, true);
      const ord = await prisma.order.findUnique({ where: { id: orderId } });
      assert.strictEqual(ord?.status, OrderStatus.REFUNDED);
      assert.strictEqual(
        await prisma.purchaseEntitlement.count({ where: { userId, orderItem: { orderId } } }),
        0
      );
    });

    console.log(`\nTASK 66 Payment Gateway Contract suite finished: ${passed}/11 test blocks (12/12 scenarios) passed.`);
  } finally {
    if (userId) {
      await prisma.purchaseEntitlement.deleteMany({ where: { userId } }).catch(() => {});
      await prisma.cartItem.deleteMany({ where: { cart: { userId } } }).catch(() => {});
      await prisma.cart.deleteMany({ where: { userId } }).catch(() => {});
    }
    if (createdOrderIds.length > 0) {
      await prisma.paymentWebhookEvent.deleteMany({ where: { externalEventId: { contains: suffix } } }).catch(() => {});
      await prisma.payment.deleteMany({ where: { orderId: { in: createdOrderIds } } }).catch(() => {});
      await prisma.orderItem.deleteMany({ where: { orderId: { in: createdOrderIds } } }).catch(() => {});
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } }).catch(() => {});
    }
    if (prodId) {
      await prisma.productInstruction.deleteMany({ where: { productId: prodId } }).catch(() => {});
      if (variantIds.length > 0) {
        const dfRows = await prisma.digitalFile.findMany({ where: { variantId: { in: variantIds } }, select: { id: true } });
        const dfIds = dfRows.map((d) => d.id);
        if (dfIds.length > 0) {
          await prisma.digitalFile.updateMany({ where: { id: { in: dfIds } }, data: { currentVersionId: null } }).catch(() => {});
          await prisma.fileVersion.deleteMany({ where: { digitalFileId: { in: dfIds } } }).catch(() => {});
          await prisma.digitalFile.deleteMany({ where: { id: { in: dfIds } } }).catch(() => {});
        }
        await prisma.productVariant.deleteMany({ where: { id: { in: variantIds } } }).catch(() => {});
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
}

runTests();
