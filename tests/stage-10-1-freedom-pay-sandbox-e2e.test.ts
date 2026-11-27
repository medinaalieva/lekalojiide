import { describe, it, before, after } from "node:test";
import * as assert from "node:assert";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { PrismaClient, Role, OrderStatus, PaymentStatus, EntitlementStatus } from "@prisma/client";
import { FreedomPayGateway } from "../src/modules/payments/gateways/freedom-pay.gateway";
import { PaymentsService } from "../src/modules/payments/payments.service";
import { R2StorageService } from "../src/modules/storage/r2-storage.service";

// Загрузка .env без внешних зависимостей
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

describe("STAGE 10.1: Freedom Pay Sandbox Live E2E Integration Suite", () => {
  const prisma = new PrismaClient();
  const backendUrl = "http://127.0.0.1:4000";
  let freedomPay: FreedomPayGateway;
  let paymentsService: PaymentsService;
  let r2Service: R2StorageService;

  const testRunId = Date.now();
  let adminToken: string;
  let buyerToken: string;
  let buyerUser: any;
  let otherBuyerToken: string;
  let otherBuyerUser: any;

  // Изолированные тестовые сущности
  let testCategory: any;
  let testProduct: any;
  let testVariant: any;
  let testDigitalFile: any;
  let testFileVersion: any;

  // Отслеживаемые заказы и платежи для очистки
  const trackedOrderIds: string[] = [];
  const r2KeysToDelete: Array<{ bucket: string; key: string }> = [];

  // 100% валидный PDF A4 с точными байтовыми смещениями xref (> 1024 байт, чтобы не считаться стабом)
  function generateValidPdfBuffer(): Buffer {
    const obj1 = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
    const obj2 = "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n";
    const obj3 = "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] >>\nendobj\n";
    const comment = "%" + "X".repeat(2048) + "\n";
    const header = "%PDF-1.4\n";
    const off1 = Buffer.byteLength(header);
    const off2 = off1 + Buffer.byteLength(obj1);
    const off3 = off2 + Buffer.byteLength(obj2);
    const offComment = off3 + Buffer.byteLength(obj3);
    const xrefOff = offComment + Buffer.byteLength(comment);
    const pad = (n: number) => String(n).padStart(10, "0");
    const xref = "xref\n0 4\n0000000000 65535 f \n" + pad(off1) + " 00000 n \n" + pad(off2) + " 00000 n \n" + pad(off3) + " 00000 n \n";
    const trailer = "trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n" + xrefOff + "\n%%EOF\n";
    return Buffer.from(header + obj1 + obj2 + obj3 + comment + xref + trailer);
  }
  const testPdfBuffer = generateValidPdfBuffer();
  const testPdfSha256 = crypto.createHash("sha256").update(testPdfBuffer).digest("hex");

  before(async () => {
    freedomPay = new FreedomPayGateway();
    paymentsService = new PaymentsService(freedomPay, undefined, prisma, freedomPay);
    r2Service = new R2StorageService();

    // 1. Авторизация существующего администратора Адилета
    const adminLoginRes = await fetch(`${backendUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@lekalojiide.com", password: "AdminPassword123!" }),
    });
    assert.strictEqual(adminLoginRes.status, 200, "Admin login must succeed");
    const adminLoginData = (await adminLoginRes.json()) as any;
    adminToken = adminLoginData.data.accessToken;

    // 2. Регистрация тестового покупателя 1
    const buyerRes = await fetch(`${backendUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `fp_buyer_${testRunId}@test.lekalojiide.com`,
        password: "BuyerPassword123!",
        name: "Айгуль Тестовая",
      }),
    });
    assert.strictEqual(buyerRes.status, 201);
    const buyerData = (await buyerRes.json()) as any;
    buyerToken = buyerData.data.accessToken;
    buyerUser = buyerData.data.user;

    // 3. Регистрация тестового покупателя 2 (для проверки IDOR)
    const otherBuyerRes = await fetch(`${backendUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `fp_other_${testRunId}@test.lekalojiide.com`,
        password: "BuyerPassword123!",
        name: "Бермет Другая",
      }),
    });
    assert.strictEqual(otherBuyerRes.status, 201);
    const otherBuyerData = (await otherBuyerRes.json()) as any;
    otherBuyerToken = otherBuyerData.data.accessToken;
    otherBuyerUser = otherBuyerData.data.user;

    // 4. Создание изолированного тестового товара и варианта
    testCategory = await prisma.category.create({
      data: {
        title: `Категория FreedomPay ${testRunId}`,
        slug: `fp-cat-${testRunId}`,
      },
    });

    testProduct = await prisma.product.create({
      data: {
        categoryId: testCategory.id,
        title: `Платье FreedomPay Тест ${testRunId}`,
        slug: `fp-dress-${testRunId}`,
        description: "Изолированный товар для проверки Freedom Pay Sandbox E2E",
        basePrice: 550,
        isActive: true,
      },
    });

    const size42 = await prisma.size.findFirst({ where: { code: "42" } }) ||
      await prisma.size.findFirst();
    const height164 = await prisma.height.findFirst({ where: { code: "164-170" } }) ||
      await prisma.height.findFirst();
    const formatA4 = await prisma.format.findFirst({ where: { code: "A4" } }) ||
      await prisma.format.findFirst();

    assert.ok(size42 && height164 && formatA4, "Reference size/height/format must exist");

    testVariant = await prisma.productVariant.create({
      data: {
        productId: testProduct.id,
        sizeId: size42.id,
        heightId: height164.id,
        formatId: formatA4.id,
        sku: `FP-${testRunId}-42-164-A4`,
      },
    });

    // 5. Загружаем тестовое лекало в R2
    const patternS3Key = `__stage8_5_test__/fp-pattern-${testRunId}.pdf`;
    await r2Service.uploadFile({
      bucket: r2Service.config.patternBucket,
      key: patternS3Key,
      body: testPdfBuffer,
      contentType: "application/pdf",
    });
    r2KeysToDelete.push({ bucket: r2Service.config.patternBucket, key: patternS3Key });

    testDigitalFile = await prisma.digitalFile.create({
      data: {
        variantId: testVariant.id,
        fileType: "PATTERN",
        title: `Выкройка FP Test A4`,
        isActive: true,
      },
    });

    testFileVersion = await prisma.fileVersion.create({
      data: {
        digitalFileId: testDigitalFile.id,
        versionNumber: 1,
        s3Bucket: r2Service.config.patternBucket,
        s3Key: patternS3Key,
        originalFileName: `${testProduct.slug}-42-164-170-A4.pdf`,
        fileSizeBytes: BigInt(testPdfBuffer.length),
        checksumSha256: testPdfSha256,
        mimeType: "application/pdf",
        isVerified: true,
      },
    });

    await prisma.digitalFile.update({
      where: { id: testDigitalFile.id },
      data: { currentVersionId: testFileVersion.id },
    });
  });

  after(async () => {
    console.log("\n[Clean-up] Removing Stage 10.1 test artifacts from R2 and PostgreSQL...");
    // 1. Очистка Cloudflare R2
    for (const item of r2KeysToDelete) {
      try {
        await r2Service.deleteFile(item);
      } catch (err: any) {
        console.warn(`  ⚠ Error deleting ${item.key} from R2:`, err.message);
      }
    }

    // 2. Очистка БД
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

      if (testDigitalFile) {
        await prisma.digitalFile.update({
          where: { id: testDigitalFile.id },
          data: { currentVersionId: null },
        });
        await prisma.fileVersion.deleteMany({ where: { digitalFileId: testDigitalFile.id } });
        await prisma.digitalFile.deleteMany({ where: { id: testDigitalFile.id } });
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
      if (otherBuyerUser) {
        await prisma.cartItem.deleteMany({ where: { cart: { userId: otherBuyerUser.id } } });
        await prisma.cart.deleteMany({ where: { userId: otherBuyerUser.id } });
        await prisma.user.deleteMany({ where: { id: otherBuyerUser.id } });
      }
      console.log("  ✓ Database and Cloudflare R2 cleanly restored to pre-test state");
    } catch (err: any) {
      console.warn("  ⚠ Error cleaning DB:", err.message);
    }

    await prisma.$disconnect();
  });

  // --------------------------------------------------------------------------
  // РАЗДЕЛ 1. ПРЕФЛАЙТ И КОНФИГУРАЦИЯ ШЛЮЗА
  // --------------------------------------------------------------------------
  it("1. Pre-flight & Gateway Configuration: Safe Sandbox URL, No Production Endpoint", () => {
    assert.strictEqual(freedomPay.gatewayName, "FREEDOM_PAY");
    assert.strictEqual(freedomPay.apiUrl, "https://test-api.freedompay.kg", "Must target sandbox endpoint");
    assert.strictEqual(freedomPay.isTestMode, true, "Test mode must be enabled");
    assert.ok(typeof freedomPay.merchantId === "string");
    assert.ok(typeof freedomPay.secretKey === "string");

    // Запрет использования production endpoint в тестовом контуре
    assert.ok(!freedomPay.apiUrl.includes("api.freedompay.money"), "Must not use production PayBox");
    assert.ok(!freedomPay.apiUrl.includes("api.freedompay.kg") || freedomPay.apiUrl.includes("test-api"), "Must not use production freedompay.kg");
  });

  // --------------------------------------------------------------------------
  // РАЗДЕЛ 2. ПРОВЕРКА ПОДПИСЕЙ PG_SIG (MD5 LOWERCASE HEX, 32 CHARS)
  // --------------------------------------------------------------------------
  it("2. Signature Generation & Verification: Script name, sorting, salt, MD5 lowercase 32 chars", () => {
    const params = {
      pg_order_id: "order_test_10_1",
      pg_amount: "550.00",
      pg_currency: "KGS",
      pg_merchant_id: "TEST_MERCHANT",
      pg_salt: "salt_abc_123",
      pg_description: "Тестовая выкройка",
    };

    // 1. Формирование подписи init_payment.php
    const sigInit = freedomPay.generateSignature("init_payment.php", params);
    assert.strictEqual(typeof sigInit, "string");
    assert.strictEqual(sigInit.length, 32, "MD5 hash must be exactly 32 chars");
    assert.strictEqual(sigInit, sigInit.toLowerCase(), "Signature must be lowercase hex");
    assert.match(sigInit, /^[0-9a-f]{32}$/, "Signature must be valid hex");

    // 2. Формирование подписи входящего Result URL
    const webhookParams = {
      ...params,
      pg_payment_id: "FP-123456",
      pg_result: "1",
    };
    const webhookSig = freedomPay.generateSignature("result", webhookParams);
    const validWebhook = { ...webhookParams, pg_sig: webhookSig };

    // 3. Успешная верификация валидной подписи
    assert.strictEqual(
      freedomPay.verifyWebhookSignature({}, validWebhook),
      true,
      "Valid signature must pass verification"
    );

    // 4. Поддельная подпись отклоняется
    const tamperedSig = webhookSig.slice(0, 31) + (webhookSig[31] === "a" ? "b" : "a");
    assert.strictEqual(
      freedomPay.verifyWebhookSignature({}, { ...webhookParams, pg_sig: tamperedSig }),
      false,
      "Tampered signature must be rejected"
    );

    // 5. Отсутствие подписи отклоняется
    assert.strictEqual(
      freedomPay.verifyWebhookSignature({}, { ...webhookParams }),
      false,
      "Missing pg_sig must be rejected"
    );

    // 6. Поддержка альтернативного имени скрипта result.php
    const webhookSigAlt = freedomPay.generateSignature("result.php", webhookParams);
    assert.strictEqual(
      freedomPay.verifyWebhookSignature({}, { ...webhookParams, pg_sig: webhookSigAlt }),
      true,
      "Signature generated with result.php must also pass verification"
    );
  });

  // --------------------------------------------------------------------------
  // РАЗДЕЛ 3. ИНИЦИАЦИЯ ПЛАТЕЖА (SANDBOX REQUEST)
  // --------------------------------------------------------------------------
  it("3. Payment Initiation: Correct params, KGS currency, and deterministic sandbox redirect", async () => {
    const initParams = {
      orderId: "e2e-order-id-001",
      orderNumber: `ORD-FP-${testRunId}`,
      amount: 550,
      currency: "KGS",
      customerEmail: "buyer@test.kg",
      customerName: "Тестовый Покупатель",
      customerPhone: "+996555123456",
      idempotencyKey: `idemp_${testRunId}`,
    };

    const result = await freedomPay.initiatePayment(initParams);
    assert.ok(result.paymentUrl, "Payment URL must be returned");
    assert.ok(result.paymentUrl.includes("test-api.freedompay.kg") || result.paymentUrl.includes("sandbox"));
    assert.ok(result.externalId, "External ID must be returned");
    assert.ok(result.gatewayPayload, "Gateway payload must contain request data");

    const payload = result.gatewayPayload!;
    assert.strictEqual(payload.pg_amount, "550.00");
    assert.strictEqual(payload.pg_currency, "KGS");
    assert.strictEqual(payload.pg_testing_mode, "1");
    assert.strictEqual(payload.pg_order_id, initParams.orderId);
    assert.ok(payload.pg_sig && payload.pg_sig.length === 32);
    assert.ok(payload.pg_salt);
  });

  // --------------------------------------------------------------------------
  // РАЗДЕЛ 4. ПОЛНЫЙ ПЛАТЁЖНЫЙ E2E СЦЕНАРИЙ (КАТАЛОГ -> ОПЛАТА -> WEBHOOK -> R2)
  // --------------------------------------------------------------------------
  it("4. Full E2E Customer Journey: Checkout -> Freedom Pay -> Webhook -> Entitlement -> R2 Download", async () => {
    // Шаг 1: Проверка доступности товара в каталоге
    const catalogRes = await fetch(`${backendUrl}/api/v1/catalog/products/${testProduct.slug}`);
    assert.strictEqual(catalogRes.status, 200, "Product must be available in catalog");

    // Шаг 2: Добавление в корзину
    const cartAddRes = await fetch(`${backendUrl}/api/v1/cart/items`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({ variantId: testVariant.id }),
    });
    assert.strictEqual(cartAddRes.status, 201, "Item must be added to cart");

    // Шаг 3: Checkout и создание заказа
    const checkoutRes = await fetch(`${backendUrl}/api/v1/orders/checkout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({
        customerName: "Айгуль Тестовая",
        customerEmail: buyerUser.email,
        customerPhone: "+996555987654",
      }),
    });
    assert.strictEqual(checkoutRes.status, 201, "Checkout must create order");
    const checkoutJson = (await checkoutRes.json()) as any;
    const order = checkoutJson.data;
    const orderId = order.orderId;
    assert.strictEqual(order.status, "PENDING");
    assert.strictEqual(order.currency, "KGS");
    assert.strictEqual(Number(order.totalAmount), 550);
    trackedOrderIds.push(orderId);

    // Шаг 4: Инициация оплаты через Freedom Pay
    const payRes = await fetch(`${backendUrl}/api/v1/orders/${orderId}/payment`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({ gateway: "FREEDOM_PAY" }),
    });
    assert.strictEqual(payRes.status, 200, "Payment initiation must succeed");
    const payJson = (await payRes.json()) as any;
    assert.strictEqual(payJson.success, true);
    assert.ok(payJson.data.paymentUrl, "Must receive paymentUrl");
    assert.ok(payJson.data.paymentId, "Must receive paymentId");

    // Шаг 5: Проверка, что заказ ДО вебхука НЕ оплачен и прав нет
    const preOrder = await prisma.order.findUnique({ where: { id: orderId } });
    assert.strictEqual(preOrder?.status, OrderStatus.PENDING);
    const preEntitlement = await prisma.purchaseEntitlement.findFirst({
      where: { userId: buyerUser.id, variantId: testVariant.id },
    });
    assert.strictEqual(preEntitlement, null, "No entitlement before payment");

    // Шаг 6: Поступление успешного server-to-server вебхука от Freedom Pay
    const webhookPayload: Record<string, any> = {
      pg_order_id: orderId,
      pg_payment_id: payJson.data.paymentId,
      pg_amount: "550.00",
      pg_currency: "KGS",
      pg_result: "1",
      pg_salt: `salt_${Date.now()}`,
      pg_description: "Успешная оплата картой",
    };
    webhookPayload.pg_sig = freedomPay.generateSignature("result", webhookPayload);

    const webhookRes = await fetch(`${backendUrl}/api/v1/webhooks/payments/freedompay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(webhookPayload),
    });
    assert.strictEqual(webhookRes.status, 200, "Webhook must be accepted with HTTP 200");
    const webhookJson = (await webhookRes.json()) as any;
    assert.strictEqual(webhookJson.success, true);

    // Шаг 7: Проверка обновления статусов в БД
    const postOrder = await prisma.order.findUnique({ where: { id: orderId } });
    assert.strictEqual(postOrder?.status, OrderStatus.PAID, "Order status must be PAID");

    const postPayment = await prisma.payment.findUnique({ where: { id: payJson.data.paymentId } });
    assert.strictEqual(postPayment?.status, PaymentStatus.SUCCEEDED, "Payment status must be SUCCEEDED");

    // Шаг 8: Проверка атомарного создания PurchaseEntitlement
    const entitlement = await prisma.purchaseEntitlement.findFirst({
      where: { userId: buyerUser.id, variantId: testVariant.id },
    });
    assert.ok(entitlement, "PurchaseEntitlement must exist");
    assert.strictEqual(entitlement.status, EntitlementStatus.ACTIVE);

    // Шаг 9: Запрос временной ссылки в личном кабинете
    const downloadRes = await fetch(`${backendUrl}/api/v1/cabinet/files/${entitlement.id}/download-url`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.strictEqual(downloadRes.status, 200, "Download URL request must succeed");
    const downloadJson = (await downloadRes.json()) as any;
    assert.ok(downloadJson.data.downloadUrl.includes("X-Amz-Expires=600"), "TTL must be 600 seconds");

    // Шаг 10: Реальное скачивание из Cloudflare R2
    const fileFetch = await fetch(downloadJson.data.downloadUrl);
    assert.strictEqual(fileFetch.status, 200, "Cloudflare R2 download must succeed");
    const fetchedBuf = Buffer.from(await fileFetch.arrayBuffer());
    assert.strictEqual(fetchedBuf.length, testPdfBuffer.length);
    assert.strictEqual(
      crypto.createHash("sha256").update(fetchedBuf).digest("hex"),
      testPdfSha256,
      "Downloaded PDF SHA-256 must match exactly"
    );
  });

  // --------------------------------------------------------------------------
  // РАЗДЕЛ 5. ОБЯЗАТЕЛЬНЫЕ NEGATIVE TESTS
  // --------------------------------------------------------------------------
  it("5. Mandatory Negative Tests: Signatures, Amounts, Currencies, IDOR & Edge Cases", async () => {
    // Подготовка тестового заказа для негативных тестов
    const negOrder = await prisma.order.create({
      data: {
        orderNumber: `ORD-NEG-${testRunId}`,
        userId: buyerUser.id,
        customerEmail: buyerUser.email,
        customerName: "Тест Негатив",
        totalAmount: 550,
        currency: "KGS",
        status: OrderStatus.PENDING,
      },
    });
    trackedOrderIds.push(negOrder.id);

    const negPayment = await prisma.payment.create({
      data: {
        orderId: negOrder.id,
        paymentGateway: "FREEDOM_PAY",
        status: PaymentStatus.PENDING,
        amount: 550,
        currency: "KGS",
        idempotencyKey: `neg_pay_${Date.now()}`,
      },
    });

    // 5.1. Неправильная подпись pg_sig -> 401 Unauthorized
    const badSigPayload: Record<string, any> = {
      pg_order_id: negOrder.id,
      pg_payment_id: negPayment.id,
      pg_amount: "550.00",
      pg_currency: "KGS",
      pg_result: "1",
      pg_salt: "salt_bad",
      pg_sig: "00000000000000000000000000000000",
    };
    const badSigRes = await fetch(`${backendUrl}/api/v1/webhooks/payments/freedompay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(badSigPayload),
    });
    assert.strictEqual(badSigRes.status, 401, "Tampered signature must return 401");

    // 5.2. Неправильная сумма (1.00 вместо 550.00) -> 400 Bad Request
    const badAmountPayload: Record<string, any> = {
      pg_order_id: negOrder.id,
      pg_payment_id: negPayment.id,
      pg_amount: "1.00",
      pg_currency: "KGS",
      pg_result: "1",
      pg_salt: "salt_amt",
    };
    badAmountPayload.pg_sig = freedomPay.generateSignature("result", badAmountPayload);

    const badAmtRes = await fetch(`${backendUrl}/api/v1/webhooks/payments/freedompay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(badAmountPayload),
    });
    assert.strictEqual(badAmtRes.status, 400, "Tampered amount must return 400 Bad Request");

    // 5.3. Неправильная валюта (USD / KZT вместо KGS) -> 400 Bad Request
    const badCurrPayload: Record<string, any> = {
      pg_order_id: negOrder.id,
      pg_payment_id: negPayment.id,
      pg_amount: "550.00",
      pg_currency: "USD",
      pg_result: "1",
      pg_salt: "salt_curr",
    };
    badCurrPayload.pg_sig = freedomPay.generateSignature("result", badCurrPayload);

    const badCurrRes = await fetch(`${backendUrl}/api/v1/webhooks/payments/freedompay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(badCurrPayload),
    });
    assert.strictEqual(badCurrRes.status, 400, "Wrong currency must return 400 Bad Request");

    // 5.4. Неизвестный order ID -> 404 Not Found
    const unknownOrderPayload: Record<string, any> = {
      pg_order_id: "00000000-0000-0000-0000-000000000000",
      pg_payment_id: negPayment.id,
      pg_amount: "550.00",
      pg_currency: "KGS",
      pg_result: "1",
      pg_salt: "salt_unk",
    };
    unknownOrderPayload.pg_sig = freedomPay.generateSignature("result", unknownOrderPayload);

    const unkOrderRes = await fetch(`${backendUrl}/api/v1/webhooks/payments/freedompay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(unknownOrderPayload),
    });
    assert.strictEqual(unkOrderRes.status, 404, "Unknown order must return 404 Not Found");

    // 5.5. Отменённый / отклонённый платёж (pg_result: "0")
    const failedPayload: Record<string, any> = {
      pg_order_id: negOrder.id,
      pg_payment_id: negPayment.id,
      pg_amount: "550.00",
      pg_currency: "KGS",
      pg_result: "0",
      pg_salt: "salt_fail",
    };
    failedPayload.pg_sig = freedomPay.generateSignature("result", failedPayload);

    const failRes = await fetch(`${backendUrl}/api/v1/webhooks/payments/freedompay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(failedPayload),
    });
    assert.strictEqual(failRes.status, 200);

    const checkNegPayment = await prisma.payment.findUnique({ where: { id: negPayment.id } });
    assert.strictEqual(checkNegPayment?.status, PaymentStatus.FAILED);
    const checkNegOrder = await prisma.order.findUnique({ where: { id: negOrder.id } });
    assert.strictEqual(checkNegOrder?.status, OrderStatus.PENDING, "Order must remain PENDING on failed payment");

    // 5.6. Повторная попытка оплаты (Payment Retry) после неудачи
    const retryRes = await fetch(`${backendUrl}/api/v1/orders/${negOrder.id}/retry-payment`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({ gateway: "FREEDOM_PAY" }),
    });
    assert.strictEqual(retryRes.status, 200, "Retry payment must succeed");
    const retryJson = (await retryRes.json()) as any;
    assert.notStrictEqual(retryJson.data.paymentId, negPayment.id, "Retry must create new Payment attempt");

    // 5.7. IDOR: Покупатель 2 пытается получить ссылку на право Покупателя 1 -> 403 Forbidden
    const buyer1Entitlement = await prisma.purchaseEntitlement.findFirst({
      where: { userId: buyerUser.id },
    });
    assert.ok(buyer1Entitlement);

    const idorRes = await fetch(`${backendUrl}/api/v1/cabinet/files/${buyer1Entitlement.id}/download-url`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${otherBuyerToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.ok([403, 404].includes(idorRes.status), "Cross-customer access must be forbidden");
  });

  // --------------------------------------------------------------------------
  // РАЗДЕЛ 6. ИДЕМПОТЕНТНОСТЬ И ПРЕДОТВРАЩЕНИЕ ДУБЛИРОВАНИЯ
  // --------------------------------------------------------------------------
  it("6. Idempotency: Duplicate webhook does not duplicate entitlements or corrupt status", async () => {
    const idempOrder = await prisma.order.create({
      data: {
        orderNumber: `ORD-IDEMP-${testRunId}`,
        userId: buyerUser.id,
        customerEmail: buyerUser.email,
        customerName: "Тест Идемпотентность",
        totalAmount: 550,
        currency: "KGS",
        status: OrderStatus.PENDING,
      },
    });
    trackedOrderIds.push(idempOrder.id);

    const idempOrderItem = await prisma.orderItem.create({
      data: {
        orderId: idempOrder.id,
        productVariantId: testVariant.id,
        priceAtPurchase: 550,
        productSnapshot: { title: "Тест Товар" },
      },
    });

    const idempPayment = await prisma.payment.create({
      data: {
        orderId: idempOrder.id,
        paymentGateway: "FREEDOM_PAY",
        status: PaymentStatus.PENDING,
        amount: 550,
        currency: "KGS",
        idempotencyKey: `idemp_test_${Date.now()}`,
      },
    });

    const payload: Record<string, any> = {
      pg_order_id: idempOrder.id,
      pg_payment_id: idempPayment.id,
      pg_amount: "550.00",
      pg_currency: "KGS",
      pg_result: "1",
      pg_salt: "salt_idemp",
    };
    payload.pg_sig = freedomPay.generateSignature("result", payload);

    // Первичный вебхук
    const firstRes = await fetch(`${backendUrl}/api/v1/webhooks/payments/freedompay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.strictEqual(firstRes.status, 200);

    const entCountAfterFirst = await prisma.purchaseEntitlement.count({
      where: { userId: buyerUser.id, variantId: testVariant.id },
    });
    assert.strictEqual(entCountAfterFirst, 1, "Exactly one entitlement must exist");

    // Повторный дублирующий вебхук (сетевой ретрай шлюза)
    const secondRes = await fetch(`${backendUrl}/api/v1/webhooks/payments/freedompay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.strictEqual(secondRes.status, 200);
    const secondJson = (await secondRes.json()) as any;
    assert.strictEqual(secondJson.data.idempotent, true, "Must be flagged as idempotent");

    const entCountAfterSecond = await prisma.purchaseEntitlement.count({
      where: { userId: buyerUser.id, variantId: testVariant.id },
    });
    assert.strictEqual(entCountAfterSecond, 1, "Duplicate webhook must not duplicate entitlement");
  });

  // --------------------------------------------------------------------------
  // РАЗДЕЛ 7. ОСОБОЕ УСЛОВИЕ ПО PDF (isVerified НЕ ВЫСТАВЛЯЕТСЯ АВТОМАТИЧЕСКИ)
  // --------------------------------------------------------------------------
  it("7. PDF Verification Guard: Uploading test PDF defaults to isVerified=false without manual confirmation", async () => {
    // Создаем отдельный изолированный товар
    const unverifiedCat = await prisma.category.create({
      data: { title: `Категория Guard ${testRunId}`, slug: `guard-cat-${testRunId}` },
    });
    const unverifiedProd = await prisma.product.create({
      data: {
        categoryId: unverifiedCat.id,
        title: `Неверифицированное Пальто ${testRunId}`,
        slug: `unverified-coat-${testRunId}`,
        description: "Тестовое пальто для проверки верификации",
        basePrice: 550,
        isActive: false,
      },
    });

    const size44 = await prisma.size.findFirst({ where: { code: "44" } }) || await prisma.size.findFirst();
    const height164 = await prisma.height.findFirst({ where: { code: "164-170" } }) || await prisma.height.findFirst();
    const formatA4 = await prisma.format.findFirst({ where: { code: "A4" } }) || await prisma.format.findFirst();

    const unverifiedVar = await prisma.productVariant.create({
      data: {
        productId: unverifiedProd.id,
        sizeId: size44!.id,
        heightId: height164!.id,
        formatId: formatA4!.id,
        sku: `GUARD-${testRunId}-44-164-A4`,
      },
    });

    try {
      // Загружаем PDF без флага isVerified
      const canonicalFileName = `${unverifiedProd.slug}-${size44!.code}-${height164!.code}-${formatA4!.code}.pdf`;
      const uploadRes = await fetch(`${backendUrl}/api/v1/admin/storage/upload-pattern`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          variantId: unverifiedVar.id,
          productId: unverifiedProd.id,
          fileBase64: testPdfBuffer.toString("base64"),
          fileName: canonicalFileName,
          contentType: "application/pdf",
        }),
      });

      assert.strictEqual(uploadRes.status, 201);
      const uploadJson = (await uploadRes.json()) as any;
      r2KeysToDelete.push({ bucket: uploadJson.data.s3Bucket, key: uploadJson.data.s3Key });

      // Проверяем, что isVerified строго FALSE в базе данных
      const dbVersion = await prisma.fileVersion.findUnique({
        where: { id: uploadJson.data.versionId },
      });
      assert.strictEqual(
        dbVersion?.isVerified,
        false,
        "Uploaded pattern must default to isVerified=false until manual scale verification"
      );

      // Проверяем, что готовность товара НЕ перешла в READY_FOR_PUBLICATION / PUBLISHED
      const dbProduct = await prisma.product.findUnique({
        where: { id: unverifiedProd.id },
      });
      assert.notStrictEqual(
        dbProduct?.readinessStatus,
        "READY_FOR_PUBLICATION",
        "Unverified PDF must not make product ready for publication"
      );
      assert.notStrictEqual(
        dbProduct?.readinessStatus,
        "PUBLISHED",
        "Unverified PDF must not publish product"
      );
    } finally {
      // Очистка тестового товара Guard
      const dFiles = await prisma.digitalFile.findMany({ where: { variantId: unverifiedVar.id } });
      for (const df of dFiles) {
        await prisma.digitalFile.update({ where: { id: df.id }, data: { currentVersionId: null } });
        await prisma.fileVersion.deleteMany({ where: { digitalFileId: df.id } });
      }
      await prisma.digitalFile.deleteMany({ where: { variantId: unverifiedVar.id } });
      await prisma.productVariant.deleteMany({ where: { id: unverifiedVar.id } });
      await prisma.product.deleteMany({ where: { id: unverifiedProd.id } });
      await prisma.category.deleteMany({ where: { id: unverifiedCat.id } });
    }
  });
});
