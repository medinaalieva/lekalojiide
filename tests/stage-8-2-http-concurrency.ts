import assert from "node:assert/strict";
import { PrismaClient, FileType } from "@prisma/client";

const prisma = new PrismaClient();
const API_URL = "http://127.0.0.1:4000/api/v1";

async function main() {
  console.log("=== STAGE 8.2: LIVE HTTP API CONCURRENCY & TRANSACTION AUDIT ===");

  // 1. Подготовка тестового покупателя
  const testEmail = `concurrency.test.${Date.now()}@lekalojiide.local`;
  const password = "TestPassword123!";

  const regRes = await fetch(`${API_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: testEmail,
      password,
      firstName: "Concurrent",
      lastName: "Tester",
    }),
  });
  const regJson: any = await regRes.json();
  assert.equal(regRes.status, 201, `Customer registration must succeed: ${JSON.stringify(regJson)}`);
  const token = regJson.data.accessToken;
  const userId = regJson.data.user.id;
  const authHeaders = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };

  // 2. Находим пилотный товар и его первый вариант
  const product = await prisma.product.findUnique({
    where: { slug: "palto-oversayz-cholpon" },
    include: { variants: { include: { size: true, height: true, format: true } } },
  });
  assert.ok(product, "Product must exist");
  const testVariant = product.variants.find((v) => v.size.code !== "ALL" && v.isActive);
  assert.ok(testVariant, "Active non-bundle variant must exist");

  console.log(`[TEST 1] Purchase Guard: Добавление в корзину варианта БЕЗ файла (${testVariant.sku})...`);
  const addBlockedRes = await fetch(`${API_URL}/cart/items`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({ variantId: testVariant.id, quantity: 1 }),
  });
  const addBlockedJson: any = await addBlockedRes.json();
  assert.equal(addBlockedRes.status, 400, "Must be rejected with HTTP 400");
  assert.equal(addBlockedJson.error?.code, "PATTERN_FILE_NOT_READY", "Code must be PATTERN_FILE_NOT_READY");
  console.log("✔ Пройдено: Попытка положить в корзину вариант без файла лекала отклонена (HTTP 400 PATTERN_FILE_NOT_READY)");

  // 3. Создаем временную валидную тестовую версию файла для проверки транзакций чекаута
  console.log("[SETUP] Создание тестовой проверенной версии файла для теста транзакционной целостности...");
  let digitalFile = await prisma.digitalFile.findFirst({
    where: { variantId: testVariant.id, fileType: FileType.PATTERN },
  });
  if (!digitalFile) {
    digitalFile = await prisma.digitalFile.create({
      data: {
        variantId: testVariant.id,
        fileType: FileType.PATTERN,
        title: "Test Pattern for Concurrency Audit",
        isActive: true,
      },
    });
  }

  const testFileVersion = await prisma.fileVersion.create({
    data: {
      digitalFileId: digitalFile.id,
      versionNumber: 999,
      s3Bucket: "pattern-files",
      s3Key: `patterns/test-audit/${testVariant.sku}.pdf`,
      originalFileName: `${product.slug}-${testVariant.size.code}-${testVariant.height.code}-${testVariant.format.code}.pdf`,
      fileSizeBytes: BigInt(150000), // 150 KB
      checksumSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      mimeType: "application/pdf",
      isVerified: true,
      pdfPageCount: 12,
      pdfVersion: "1.7",
      changelog: "Temporary version for Stage 8.2 concurrency audit",
    },
  });

  await prisma.digitalFile.update({
    where: { id: digitalFile.id },
    data: { currentVersionId: testFileVersion.id, isActive: true },
  });

  try {
    // 4. Добавляем укомплектованный вариант в корзину
    console.log("[TEST 2] Добавление укомплектованного варианта в корзину...");
    const addSuccessRes = await fetch(`${API_URL}/cart/items`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ variantId: testVariant.id, quantity: 1 }),
    });
    const addSuccessJson: any = await addSuccessRes.json();
    assert.equal(addSuccessRes.status, 201, "Add to cart must succeed");
    console.log("✔ Пройдено: Товар с проверенным файлом успешно добавлен в корзину (HTTP 201)");

    // 5. Конкурентный запуск 5 одновременных checkout-запросов (Double-click / Parallel API Requests)
    console.log("[TEST 3] Конкурентный запуск 5 одновременных запросов POST /api/v1/orders/checkout...");
    const checkoutPayload = {
      customerName: "Concurrent Buyer",
      customerEmail: testEmail,
      customerPhone: "+996555123456",
    };

    const checkoutPromises = Array.from({ length: 5 }).map(() =>
      fetch(`${API_URL}/orders/checkout`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify(checkoutPayload),
      }).then(async (res) => ({
        status: res.status,
        json: (await res.json()) as any,
      }))
    );

    const results = await Promise.all(checkoutPromises);
    const successResponses = results.filter((r) => r.status === 201);
    const emptyCartResponses = results.filter((r) => r.status === 422 && r.json?.error?.code === "CART_EMPTY");

    console.log(`Результаты конкурентных запросов (${results.length} шт):`);
    results.forEach((r, idx) => {
      console.log(`  Запрос #${idx + 1}: HTTP ${r.status} (${r.json?.error?.code || "ORDER_CREATED: " + r.json?.data?.orderNumber})`);
    });

    assert.equal(successResponses.length, 1, "Exactly ONE checkout request must succeed (HTTP 201)");
    assert.equal(emptyCartResponses.length, 4, "Remaining 4 requests must receive HTTP 422 CART_EMPTY");
    console.log("✔ Пройдено: Ровно 1 заказ создан, остальные 4 параллельных запроса отклонены с CART_EMPTY (защита от дублирования заказов)");

    // 6. Проверка базы данных: количество созданных заказов
    const ordersInDb = await prisma.order.findMany({
      where: { userId },
      include: { items: true },
    });
    assert.equal(ordersInDb.length, 1, "Exactly one order record must exist in DB");
    assert.equal(ordersInDb[0].items.length, 1, "Order must contain exactly 1 item");
    console.log(`✔ Пройдено: В базе данных зафиксирован ровно 1 заказ (${ordersInDb[0].orderNumber}) с суммой ${ordersInDb[0].totalAmount} KGS`);

    // 7. Проверка корзины после чекаута
    const cartAfterCheckout = await prisma.cart.findFirst({
      where: { userId },
      include: { items: true },
    });
    assert.equal(cartAfterCheckout?.items.length ?? 0, 0, "Cart items must be deleted after checkout");
    console.log("✔ Пройдено: Корзина покупателя очищена (0 позиций)");

    // 8. Повторный одиночный запрос чекаута
    console.log("[TEST 4] Повторный запрос чекаута по пустой корзине...");
    const repeatRes = await fetch(`${API_URL}/orders/checkout`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify(checkoutPayload),
    });
    const repeatJson: any = await repeatRes.json();
    assert.equal(repeatRes.status, 422, "Must be HTTP 422");
    assert.equal(repeatJson.error?.code, "CART_EMPTY", "Must be CART_EMPTY");
    console.log("✔ Пройдено: Повторный запрос чекаута корректно отклонен (HTTP 422 CART_EMPTY)");

    // 9. Тест: Снятие файла с публикации во время нахождения в корзине
    console.log("[TEST 5] Проверка снятия файла с публикации во время нахождения в корзине...");
    // Добавляем снова
    await fetch(`${API_URL}/cart/items`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ variantId: testVariant.id, quantity: 1 }),
    });

    // Снимаем файл с публикации (isVerified = false)
    await prisma.fileVersion.update({
      where: { id: testFileVersion.id },
      data: { isVerified: false },
    });

    const checkoutUnverifiedRes = await fetch(`${API_URL}/orders/checkout`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify(checkoutPayload),
    });
    const checkoutUnverifiedJson: any = await checkoutUnverifiedRes.json();
    assert.equal(checkoutUnverifiedRes.status, 400, "Must be rejected with HTTP 400");
    assert.equal(checkoutUnverifiedJson.error?.code, "PATTERN_FILE_NOT_READY", "Code must be PATTERN_FILE_NOT_READY");
    console.log("✔ Пройдено: При деактивации файла перед оплатой транзакция чекаута откатывается (HTTP 400 PATTERN_FILE_NOT_READY)");

    // 10. Тест: Снятие товара с продажи (isActive = false) во время нахождения в корзине
    console.log("[TEST 6] Проверка снятия товара с продажи во время нахождения в корзине...");
    // Восстанавливаем файл, но деактивируем товар
    await prisma.fileVersion.update({
      where: { id: testFileVersion.id },
      data: { isVerified: true },
    });
    await prisma.product.update({
      where: { id: product.id },
      data: { isActive: false },
    });

    const checkoutInactiveProdRes = await fetch(`${API_URL}/orders/checkout`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify(checkoutPayload),
    });
    const checkoutInactiveProdJson: any = await checkoutInactiveProdRes.json();
    assert.equal(checkoutInactiveProdRes.status, 400, "Must be rejected with HTTP 400");
    assert.equal(checkoutInactiveProdJson.error?.code, "PRODUCT_INACTIVE", "Code must be PRODUCT_INACTIVE");
    console.log("✔ Пройдено: При деактивации товара перед оплатой чекаут блокируется (HTTP 400 PRODUCT_INACTIVE)");

    // Восстанавливаем активность товара
    await prisma.product.update({
      where: { id: product.id },
      data: { isActive: true },
    });
  } finally {
    // 11. Очистка тестовых данных: удаляем тестовую версию файла и заказы тестового пользователя
    console.log("[CLEANUP] Очистка временных тестовых данных...");
    await prisma.digitalFile.update({
      where: { id: digitalFile.id },
      data: { currentVersionId: null, isActive: false },
    });
    await prisma.fileVersion.deleteMany({
      where: { id: testFileVersion.id },
    });
    await prisma.digitalFile.deleteMany({
      where: { id: digitalFile.id },
    });

    await prisma.orderItem.deleteMany({
      where: { order: { userId } },
    });
    await prisma.order.deleteMany({
      where: { userId },
    });
    await prisma.cartItem.deleteMany({
      where: { cart: { userId } },
    });
    await prisma.cart.deleteMany({
      where: { userId },
    });
    await prisma.user.delete({
      where: { id: userId },
    });
    console.log("✔ Очистка завершена: База данных возвращена в исходное чистое состояние (0 файлов у пилотного товара)");
  }

  console.log("=== ВСЕ ТЕСТЫ КОНКУРЕНТНОГО ЧЕКАУТА И ТРАНЗАКЦИОННЫХ ГРАНИЦ УСПЕШНО ПРОЙДЕНЫ ===");
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error("FATAL ERROR IN CONCURRENCY AUDIT:", e);
  await prisma.$disconnect();
  process.exit(1);
});
