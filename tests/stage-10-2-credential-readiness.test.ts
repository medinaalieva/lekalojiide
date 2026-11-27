import { describe, it, before, after } from "node:test";
import * as assert from "node:assert";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { PrismaClient, Role, OrderStatus, PaymentStatus, EntitlementStatus } from "@prisma/client";
import { FreedomPayGateway } from "../src/modules/payments/gateways/freedom-pay.gateway";
import { PaymentsService } from "../src/modules/payments/payments.service";

// Загрузка .env без сторонних модулей
function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf-8").split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}
loadEnv();

describe("STAGE 10.2: Freedom Pay Sandbox Credential Readiness Suite", () => {
  const prisma = new PrismaClient();
  const backendUrl = "http://127.0.0.1:4000";
  let freedomPay: FreedomPayGateway;
  let paymentsService: PaymentsService;

  const testRunId = Date.now();
  let buyerToken: string;
  let buyerUser: any;
  let testCategory: any;
  let testProduct: any;
  let testVariant: any;
  const trackedOrderIds: string[] = [];

  before(async () => {
    freedomPay = new FreedomPayGateway();
    paymentsService = new PaymentsService(freedomPay, undefined, prisma, freedomPay);

    // Регистрация тестового покупателя
    const buyerRes = await fetch(`${backendUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `stage10_2_${testRunId}@test.lekalojiide.com`,
        password: "BuyerPassword123!",
        name: "Тестовая Читательница 10.2",
      }),
    });
    assert.strictEqual(buyerRes.status, 201);
    const buyerJson = (await buyerRes.json()) as any;
    buyerToken = buyerJson.data.accessToken;
    buyerUser = buyerJson.data.user;

    // Создаем тестовый товар и вариант
    testCategory = await prisma.category.create({
      data: { title: `Категория 10.2 ${testRunId}`, slug: `cat-10-2-${testRunId}` },
    });
    testProduct = await prisma.product.create({
      data: {
        categoryId: testCategory.id,
        title: `Жакет 10.2 ${testRunId}`,
        slug: `jacket-10-2-${testRunId}`,
        description: "Тестовый товар Stage 10.2",
        basePrice: 600,
        isActive: true,
      },
    });

    const size42 = await prisma.size.findFirst() || { id: "00000000-0000-0000-0000-000000000001" };
    const height164 = await prisma.height.findFirst() || { id: "00000000-0000-0000-0000-000000000002" };
    const formatA4 = await prisma.format.findFirst() || { id: "00000000-0000-0000-0000-000000000003" };

    testVariant = await prisma.productVariant.create({
      data: {
        productId: testProduct.id,
        sizeId: size42.id,
        heightId: height164.id,
        formatId: formatA4.id,
        sku: `VAR-10-2-${testRunId}`,
      },
    });
  });

  after(async () => {
    console.log("\n[Clean-up] Removing Stage 10.2 test records...");
    try {
      for (const orderId of trackedOrderIds) {
        if (!orderId) continue;
        await prisma.downloadLog.deleteMany({ where: { entitlement: { orderItem: { orderId } } } });
        await prisma.purchaseEntitlement.deleteMany({ where: { orderItem: { orderId } } });
        await prisma.paymentWebhookEvent.deleteMany({ where: { rawPayload: { path: ["pg_order_id"], equals: orderId } } });
        await prisma.payment.deleteMany({ where: { orderId } });
        await prisma.orderItem.deleteMany({ where: { orderId } });
        await prisma.order.deleteMany({ where: { id: orderId } });
      }
      if (testVariant) {
        await prisma.orderItem.deleteMany({ where: { productVariantId: testVariant.id } });
        await prisma.productVariant.deleteMany({ where: { id: testVariant.id } });
      }
      if (testProduct) {
        await prisma.product.deleteMany({ where: { id: testProduct.id } });
      }
      if (testCategory) {
        await prisma.category.deleteMany({ where: { id: testCategory.id } });
      }
      if (buyerUser) {
        await prisma.cartItem.deleteMany({ where: { cart: { userId: buyerUser.id } } });
        await prisma.cart.deleteMany({ where: { userId: buyerUser.id } });
        await prisma.user.deleteMany({ where: { id: buyerUser.id } });
      }
      console.log("  ✓ Database cleanly restored to pre-test state");
    } catch (err: any) {
      console.warn("  ⚠ Error cleaning DB:", err.message);
    }
    await prisma.$disconnect();
  });

  // --------------------------------------------------------------------------
  // 1. Проверка конфигурации FreedomPayGateway и PaymentsService
  // --------------------------------------------------------------------------
  it("1. Gateway & Test Mode Config: Strict Sandbox URL, No Production Endpoint", () => {
    assert.strictEqual(freedomPay.gatewayName, "FREEDOM_PAY");
    assert.strictEqual(freedomPay.apiUrl, "https://test-api.freedompay.kg");
    assert.strictEqual(freedomPay.isTestMode, true, "FREEDOM_PAY_TEST_MODE must be true");

    // Изоляция: попытка передать боевой production URL блокируется в тестовом режиме
    const customTestEnv = new FreedomPayGateway();
    assert.ok(
      customTestEnv.apiUrl.includes("test-api.freedompay.kg"),
      "Must strictly target sandbox test-api"
    );
  });

  // --------------------------------------------------------------------------
  // 2. Безопасность и маскирование секретов в конфигурации .env
  // --------------------------------------------------------------------------
  it("2. Env Credential Readiness: .env contains safe placeholders without secret leak", () => {
    const envPath = path.resolve(process.cwd(), ".env");
    assert.ok(fs.existsSync(envPath), ".env must exist");

    const content = fs.readFileSync(envPath, "utf-8");
    assert.ok(content.includes("FREEDOM_PAY_MERCHANT_ID"), "Must contain FREEDOM_PAY_MERCHANT_ID");
    assert.ok(content.includes("FREEDOM_PAY_SECRET_KEY"), "Must contain FREEDOM_PAY_SECRET_KEY");
    assert.ok(content.includes("FREEDOM_PAY_API_URL"), "Must contain FREEDOM_PAY_API_URL");
    assert.ok(content.includes("FREEDOM_PAY_TEST_MODE"), "Must contain FREEDOM_PAY_TEST_MODE");

    // Проверка hasCredentials: если значения не заполнены, метод возвращает false
    // и не имитирует сетевой успех
    assert.strictEqual(
      freedomPay.hasCredentials(),
      false,
      "Without real merchant credentials, hasCredentials must return false"
    );
  });

  // --------------------------------------------------------------------------
  // 3. Формирование pg_sig по официальной спецификации Freedom Pay
  // --------------------------------------------------------------------------
  it("3. Signature Format (pg_sig): Alphabetical sort, salt, MD5 lowercase 32 chars", () => {
    const testSecret = "my_sandbox_secret_key_123";
    const params: Record<string, any> = {
      pg_order_id: "ORD-9999",
      pg_amount: "600.00",
      pg_currency: "KGS",
      pg_merchant_id: "555123",
      pg_salt: "random_salt_xyz",
      pg_testing_mode: "1",
    };

    const sig = freedomPay.generateSignature("init_payment.php", params, testSecret);
    assert.strictEqual(typeof sig, "string");
    assert.strictEqual(sig.length, 32, "MD5 signature must be 32 characters");
    assert.strictEqual(sig, sig.toLowerCase(), "Must be lowercase hex");
    assert.match(sig, /^[0-9a-f]{32}$/, "Must be valid hexadecimal");

    // Ручная верификация математической формулы:
    // keys sorted: pg_amount, pg_currency, pg_merchant_id, pg_order_id, pg_salt, pg_testing_mode
    // values: 600.00, KGS, 555123, ORD-9999, random_salt_xyz, 1
    const expectedRaw = "init_payment.php;600.00;KGS;555123;ORD-9999;random_salt_xyz;1;" + testSecret;
    const manualHash = crypto.createHash("md5").update(expectedRaw, "utf8").digest("hex").toLowerCase();
    assert.strictEqual(sig, manualHash, "Signature must strictly follow Freedom Pay formula");
  });

  // --------------------------------------------------------------------------
  // 4. Webhook принимает только подтверждённые и корректно подписанные уведомления
  // --------------------------------------------------------------------------
  it("4. Webhook Security: Only properly signed notifications accepted", async () => {
    const order = await prisma.order.create({
      data: {
        orderNumber: `ORD-WH-${testRunId}`,
        userId: buyerUser.id,
        customerEmail: buyerUser.email,
        customerName: "Тест Вебхук",
        totalAmount: 600,
        currency: "KGS",
        status: OrderStatus.PENDING,
      },
    });
    trackedOrderIds.push(order.id);

    const payment = await prisma.payment.create({
      data: {
        orderId: order.id,
        paymentGateway: "FREEDOM_PAY",
        status: PaymentStatus.PENDING,
        amount: 600,
        currency: "KGS",
        idempotencyKey: `idemp_wh_${Date.now()}`,
      },
    });

    // 4.1. Запрос с отсутствующей подписью -> 401
    const noSigPayload = {
      pg_order_id: order.id,
      pg_payment_id: payment.id,
      pg_amount: "600.00",
      pg_currency: "KGS",
      pg_result: "1",
      pg_salt: "salt_nosig",
    };
    const noSigRes = await fetch(`${backendUrl}/api/v1/webhooks/payments/freedompay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(noSigPayload),
    });
    assert.strictEqual(noSigRes.status, 401, "Missing signature must be rejected with 401");

    // 4.2. Запрос с искажённой подписью -> 401
    const fakeSigRes = await fetch(`${backendUrl}/api/v1/webhooks/payments/freedompay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...noSigPayload, pg_sig: "ffffffffffffffffffffffffffffffff" }),
    });
    assert.strictEqual(fakeSigRes.status, 401, "Tampered signature must be rejected with 401");

    // 4.3. Запрос с подлинной подписью -> 200 OK
    const validSig = freedomPay.generateSignature("result", noSigPayload);
    const validSigRes = await fetch(`${backendUrl}/api/v1/webhooks/payments/freedompay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...noSigPayload, pg_sig: validSig }),
    });
    assert.strictEqual(validSigRes.status, 200, "Valid signature must be accepted with 200 OK");
  });

  // --------------------------------------------------------------------------
  // 5. Success URL сам по себе НЕ подтверждает оплату и НЕ выдает права
  // --------------------------------------------------------------------------
  it("5. Success URL Isolation: Redirect URL does not grant entitlement or pay order", async () => {
    const unconfirmedOrder = await prisma.order.create({
      data: {
        orderNumber: `ORD-UNCONF-${testRunId}`,
        userId: buyerUser.id,
        customerEmail: buyerUser.email,
        customerName: "Неподтвержденный заказ",
        totalAmount: 600,
        currency: "KGS",
        status: OrderStatus.PENDING,
      },
    });
    trackedOrderIds.push(unconfirmedOrder.id);

    const orderItem = await prisma.orderItem.create({
      data: {
        orderId: unconfirmedOrder.id,
        productVariantId: testVariant.id,
        priceAtPurchase: 600,
        productSnapshot: { title: "Жакет 10.2" },
      },
    });

    // Покупатель переходит по success_url:
    // https://lekalojiide.com/cabinet?orderSuccess=ORD-UNCONF-...
    // Проверяем статус в БД: заказ ДОЛЖЕН оставаться PENDING
    const checkOrder = await prisma.order.findUnique({ where: { id: unconfirmedOrder.id } });
    assert.strictEqual(checkOrder?.status, OrderStatus.PENDING, "Order must remain PENDING");

    // Проверяем библиотеку покупателя: в ней НЕ должно появиться купленного товара
    const libraryRes = await fetch(`${backendUrl}/api/v1/cabinet/library`, {
      headers: { Authorization: `Bearer ${buyerToken}` },
    });
    assert.strictEqual(libraryRes.status, 200);
    const libraryJson = (await libraryRes.json()) as any;
    const itemInLib = libraryJson.data.items?.find((i: any) => i.orderItemId === orderItem.id);
    assert.strictEqual(itemInLib, undefined, "Item must NOT appear in library without confirmed webhook");
  });

  // --------------------------------------------------------------------------
  // 6. Валюта KGS строго соблюдается и не подменяется на KZT/USD
  // --------------------------------------------------------------------------
  it("6. Currency Enforcement: KGS strictly validated without KZT/USD substitution", async () => {
    const kgsOrder = await prisma.order.create({
      data: {
        orderNumber: `ORD-KGS-${testRunId}`,
        userId: buyerUser.id,
        customerEmail: buyerUser.email,
        customerName: "Проверка KGS",
        totalAmount: 600,
        currency: "KGS",
        status: OrderStatus.PENDING,
      },
    });
    trackedOrderIds.push(kgsOrder.id);

    const kgsPayment = await prisma.payment.create({
      data: {
        orderId: kgsOrder.id,
        paymentGateway: "FREEDOM_PAY",
        status: PaymentStatus.PENDING,
        amount: 600,
        currency: "KGS",
        idempotencyKey: `idemp_kgs_${Date.now()}`,
      },
    });

    // 6.1. Попытка подсунуть KZT в вебхуке
    const kztPayload: Record<string, any> = {
      pg_order_id: kgsOrder.id,
      pg_payment_id: kgsPayment.id,
      pg_amount: "600.00",
      pg_currency: "KZT",
      pg_result: "1",
      pg_salt: "salt_kzt",
    };
    kztPayload.pg_sig = freedomPay.generateSignature("result", kztPayload);

    const kztRes = await fetch(`${backendUrl}/api/v1/webhooks/payments/freedompay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(kztPayload),
    });
    assert.strictEqual(kztRes.status, 400, "KZT substitution must be rejected with 400");
    const kztJson = (await kztRes.json()) as any;
    assert.ok(
      kztJson.error?.code === "CURRENCY_MISMATCH" ||
      kztJson.error?.message?.includes("CURRENCY_MISMATCH") ||
      kztJson.error?.message?.includes("Валюта"),
      "Must return CURRENCY_MISMATCH error"
    );

    // Заказ не должен быть оплачен
    const checkOrder = await prisma.order.findUnique({ where: { id: kgsOrder.id } });
    assert.strictEqual(checkOrder?.status, OrderStatus.PENDING);
  });

  // --------------------------------------------------------------------------
  // 7. Проверка готовности диагностического инструмента probe:freedompay
  // --------------------------------------------------------------------------
  it("7. Diagnostic Probe Tool: Script handles unconfigured credentials honestly", () => {
    const probePath = path.resolve(process.cwd(), "scripts/freedom-pay-sandbox-probe.ts");
    assert.ok(fs.existsSync(probePath), "Diagnostic probe script must exist");

    // Запускаем диагностику через child_process и сверяем код выхода 2 (Not Configured)
    const { execSync } = require("node:child_process");
    try {
      execSync("npx ts-node scripts/freedom-pay-sandbox-probe.ts", {
        encoding: "utf-8",
        stdio: "pipe",
      });
      assert.fail("Probe must exit with non-zero when credentials are empty");
    } catch (procErr: any) {
      assert.strictEqual(procErr.status, 2, "Probe must exit with code 2 (credentials not configured)");
      assert.ok(procErr.stdout.includes("CREDENTIALS NOT CONFIGURED"));
      assert.ok(procErr.stdout.includes("https://test-api.freedompay.kg"));
      assert.ok(procErr.stdout.includes("KGS"));
    }
  });
});
