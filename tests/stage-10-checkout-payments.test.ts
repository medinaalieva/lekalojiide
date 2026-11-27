import { describe, it } from "node:test";
import * as assert from "node:assert";
import { PrismaClient, OrderStatus, PaymentStatus } from "@prisma/client";
import { FreedomPayGateway } from "../src/modules/payments/gateways/freedom-pay.gateway";
import { PaymentsService } from "../src/modules/payments/payments.service";

describe("STAGE 10: Checkout, Payments & Webhook Security Suite", () => {
  const prisma = new PrismaClient();
  const freedomPay = new FreedomPayGateway();
  const paymentsService = new PaymentsService(freedomPay);

  it("1. Freedom Pay / PayBox Cryptographic Signature Generation & Validation", () => {
    const params = {
      pg_order_id: "order_12345",
      pg_amount: "550.00",
      pg_currency: "KGS",
      pg_merchant_id: "TEST_MERCHANT",
      pg_salt: "randomsalt123",
    };

    const sig = freedomPay.generateSignature("init_payment.php", params);
    assert.ok(sig && sig.length === 32, "Signature must be 32-character MD5 hash");

    // Проверяем валидацию входящего вебхука
    const webhookPayload = {
      ...params,
      pg_result: "1",
    };
    const webhookSig = freedomPay.generateSignature("result", webhookPayload);
    const validWebhook = { ...webhookPayload, pg_sig: webhookSig };

    assert.strictEqual(
      freedomPay.verifyWebhookSignature({}, validWebhook),
      true,
      "Valid webhook signature must pass verification"
    );

    // Поддельная подпись отклоняется
    const fakeWebhook = { ...webhookPayload, pg_sig: "tampered_signature_123456789012" };
    assert.strictEqual(
      freedomPay.verifyWebhookSignature({}, fakeWebhook),
      false,
      "Tampered signature must be rejected"
    );
  });

  it("2. Transactional Webhook Processing: Succeeded payment updates Order and creates Entitlements", async () => {
    // Подготовка тестового заказа
    const user = await prisma.user.findFirst({ where: { role: "ADMIN" } });
    assert.ok(user);
    const variant = await prisma.productVariant.findFirst({ where: { sku: "CHOLPON-42-164-170-A4" } });
    assert.ok(variant);

    const orderNumber = `TEST-ST10-${Date.now()}`;
    const order = await prisma.order.create({
      data: {
        orderNumber,
        userId: user.id,
        customerEmail: user.email,
        customerName: "Адилет",
        totalAmount: 550,
        currency: "KGS",
        status: OrderStatus.PENDING,
      },
    });

    const orderItem = await prisma.orderItem.create({
      data: {
        orderId: order.id,
        productVariantId: variant.id,
        priceAtPurchase: 550,
        productSnapshot: { title: "Пальто Чолпон" },
      },
    });

    const payment = await prisma.payment.create({
      data: {
        orderId: order.id,
        paymentGateway: "FREEDOM_PAY",
        status: PaymentStatus.PENDING,
        amount: 550,
        currency: "KGS",
        idempotencyKey: `idemp_${Date.now()}`,
      },
    });

    try {
      // Имитируем успешный входящий вебхук от Freedom Pay
      const webhookPayload = {
        pg_order_id: order.id,
        pg_payment_id: payment.id,
        pg_amount: "550.00",
        pg_currency: "KGS",
        pg_result: "1",
        pg_salt: "salt123",
      };
      const pg_sig = freedomPay.generateSignature("result", webhookPayload);
      const signedWebhook = { ...webhookPayload, pg_sig };

      await paymentsService.handleWebhook("FREEDOM_PAY", {}, signedWebhook);

      // Проверяем, что заказ перешел в статус PAID
      const updatedOrder = await prisma.order.findUnique({ where: { id: order.id } });
      assert.strictEqual(updatedOrder?.status, OrderStatus.PAID);

      // Проверяем, что созданы права на скачивание
      const entitlement = await prisma.purchaseEntitlement.findFirst({
        where: { userId: user.id, variantId: variant.id },
      });
      assert.ok(entitlement, "Purchase entitlement must be granted upon successful payment");

      // 3. Тест идемпотентности: повторный идентичный вебхук не должен падать или дублировать права
      const idempotentRes = await paymentsService.handleWebhook("FREEDOM_PAY", {}, signedWebhook);
      assert.strictEqual(idempotentRes.idempotent, true, "Duplicate webhook must be processed idempotently");
    } finally {
      // Очистка
      await prisma.downloadLog.deleteMany({ where: { entitlement: { orderItemId: orderItem.id } } });
      await prisma.purchaseEntitlement.deleteMany({ where: { orderItemId: orderItem.id } });
      await prisma.paymentWebhookEvent.deleteMany({ where: { rawPayload: { path: ["pg_order_id"], equals: order.id } } });
      await prisma.payment.deleteMany({ where: { orderId: order.id } });
      await prisma.orderItem.deleteMany({ where: { id: orderItem.id } });
      await prisma.order.deleteMany({ where: { id: order.id } });
    }
  });

  it("3. Tamper Protection: Altered amount in webhook is rejected with AMOUNT_MISMATCH", async () => {
    const user = await prisma.user.findFirst({ where: { role: "ADMIN" } });
    assert.ok(user);
    const variant = await prisma.productVariant.findFirst({ where: { sku: "CHOLPON-42-164-170-A4" } });
    assert.ok(variant);

    const order = await prisma.order.create({
      data: {
        orderNumber: `TEST-TAMPER-${Date.now()}`,
        userId: user.id,
        customerEmail: user.email,
        customerName: "Тест",
        totalAmount: 550,
        currency: "KGS",
        status: OrderStatus.PENDING,
      },
    });

    const payment = await prisma.payment.create({
      data: {
        orderId: order.id,
        paymentGateway: "FREEDOM_PAY",
        status: PaymentStatus.PENDING,
        amount: 550,
        currency: "KGS",
        idempotencyKey: `idemp_${Date.now()}`,
      },
    });

    try {
      // Злоумышленник пытается передать сумму 1.00 сом вместо 550.00 сом
      const tamperedPayload = {
        pg_order_id: order.id,
        pg_payment_id: payment.id,
        pg_amount: "1.00",
        pg_currency: "KGS",
        pg_result: "1",
        pg_salt: "salt123",
      };
      const pg_sig = freedomPay.generateSignature("result", tamperedPayload);
      const signedTampered = { ...tamperedPayload, pg_sig };

      await assert.rejects(
        async () => {
          await paymentsService.handleWebhook("FREEDOM_PAY", {}, signedTampered);
        },
        (err: any) => err.code === "AMOUNT_MISMATCH" || /Сумма в уведомлении/i.test(err.message),
        "Tampered amount must be rejected with AMOUNT_MISMATCH"
      );

      // Заказ не должен быть оплачен
      const checkOrder = await prisma.order.findUnique({ where: { id: order.id } });
      assert.strictEqual(checkOrder?.status, OrderStatus.PENDING);
    } finally {
      await prisma.paymentWebhookEvent.deleteMany({ where: { rawPayload: { path: ["pg_order_id"], equals: order.id } } });
      await prisma.payment.deleteMany({ where: { orderId: order.id } });
      await prisma.order.deleteMany({ where: { id: order.id } });
    }
  });
});
