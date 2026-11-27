import { describe, it } from "node:test";
import * as assert from "node:assert";
import { PrismaClient, EntitlementStatus } from "@prisma/client";
import { ConsoleMailService } from "../src/modules/auth/mail.service";

describe("STAGE 11: Customer Cabinet, Digital Delivery & Notification Pipeline", () => {
  const prisma = new PrismaClient();
  const mailService = new ConsoleMailService();

  it("1. Notification Pipeline: All 7 Russian transactional email templates are functional", async () => {
    const testEmail = "customer@example.com";

    // 1. Приветствие
    await mailService.sendRegistrationWelcomeEmail(testEmail, "Асель");
    // 2. Создание заказа
    await mailService.sendOrderCreatedEmail(testEmail, "LZ-2026-TEST", 550, [
      { title: "Пальто Чолпон", size: "44", format: "A4" },
    ]);
    // 3. Успешная оплата
    await mailService.sendPaymentSuccessEmail(testEmail, "LZ-2026-TEST", "http://localhost:3001/cabinet");
    // 4. Доставка цифровых файлов
    await mailService.sendDigitalDeliveryEmail(testEmail, "LZ-2026-TEST", [
      { title: "Пальто Чолпон", size: "44", downloadUrl: "http://localhost:3001/cabinet/library" },
    ]);
    // 5. Ошибка оплаты
    await mailService.sendPaymentFailedEmail(testEmail, "LZ-2026-TEST", "http://localhost:3001/checkout?retry=true");
    // 6. Возврат средств
    await mailService.sendRefundNotificationEmail(testEmail, "LZ-2026-TEST", 550);
    // 7. Сброс пароля
    await mailService.sendPasswordResetEmail(testEmail, "http://localhost:3001/reset-password?token=secret");

    const history = mailService.getSentHistory();
    assert.strictEqual(history.length, 7, "All 7 notification types must be sent and logged");

    const templates = history.map((h) => h.template);
    assert.ok(templates.includes("WELCOME"));
    assert.ok(templates.includes("ORDER_CREATED"));
    assert.ok(templates.includes("PAYMENT_SUCCESS"));
    assert.ok(templates.includes("DIGITAL_DELIVERY"));
    assert.ok(templates.includes("PAYMENT_FAILED"));
    assert.ok(templates.includes("REFUND"));
    assert.ok(templates.includes("PASSWORD_RESET"));

    // Проверяем, что заголовки на грамотном русском языке
    assert.ok(history.find((h) => h.template === "WELCOME")?.subject.includes("Добро пожаловать"));
    assert.ok(history.find((h) => h.template === "DIGITAL_DELIVERY")?.subject.includes("готовы к скачиванию"));
  });

  it("2. Customer Cabinet Journey: Registration -> Empty Library -> Entitlement -> Library View -> Download", async () => {
    // 1. Регистрация нового покупателя
    const email = `journey_${Date.now()}@test.com`;
    const password = "JourneyPassword123!";
    const regRes = await fetch("http://127.0.0.1:4000/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, name: "Тестовая Покупательница" }),
    });
    assert.strictEqual(regRes.status, 201);
    const regData = (await regRes.json()) as any;
    const token = regData.data.accessToken;
    const userId = regData.data.user.id;

    // 2. Проверка пустой библиотеки (новые пользователи не имеют прав)
    const emptyLibRes = await fetch("http://127.0.0.1:4000/api/v1/cabinet/library", {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.strictEqual(emptyLibRes.status, 200);
    const emptyLibData = (await emptyLibRes.json()) as any;
    assert.strictEqual(emptyLibData.data.length, 0, "Initial customer library must be empty");

    // 3. Создаем право на скачивание (симуляция завершенной покупки)
    const variant = await prisma.productVariant.findFirst({
      where: { sku: "CHOLPON-44-164-170-A4" },
    });
    assert.ok(variant);

    let digitalFile: any;
    let fileVersion: any;
    let testOrder: any;
    let testOrderItem: any;
    let entitlement: any;

    try {
      digitalFile = await prisma.digitalFile.upsert({
        where: { id: "00000000-0000-0000-0000-000000000011" },
        create: {
          id: "00000000-0000-0000-0000-000000000011",
          variantId: variant.id,
          title: "Выкройка Пальто Чолпон 44",
          fileType: "PATTERN",
          isActive: true,
        },
        update: { isActive: true },
      });

      fileVersion = await prisma.fileVersion.create({
        data: {
          digitalFileId: digitalFile.id,
          versionNumber: 1,
          s3Bucket: "pattern-files",
          s3Key: `patterns/journey_test/${Date.now()}.pdf`,
          originalFileName: "palto-oversayz-cholpon-44-164-170-A4.pdf",
          fileSizeBytes: BigInt(2 * 1024 * 1024),
          checksumSha256: "aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899",
          mimeType: "application/pdf",
          isVerified: true,
          changelog: "Чистовая версия лекал",
        },
      });

      await prisma.digitalFile.update({
        where: { id: digitalFile.id },
        data: { currentVersionId: fileVersion.id },
      });

      testOrder = await prisma.order.create({
        data: {
          orderNumber: `JOURNEY-${Date.now()}`,
          userId,
          customerEmail: email,
          customerName: "Тестовая Покупательница",
          totalAmount: 550,
          currency: "KGS",
          status: "PAID",
        },
      });

      testOrderItem = await prisma.orderItem.create({
        data: {
          orderId: testOrder.id,
          productVariantId: variant.id,
          priceAtPurchase: 550,
          productSnapshot: { title: "Пальто Чолпон", sku: variant.sku },
        },
      });

      entitlement = await prisma.purchaseEntitlement.create({
        data: {
          userId,
          variantId: variant.id,
          orderItemId: testOrderItem.id,
          status: EntitlementStatus.ACTIVE,
        },
      });

      // 4. Проверяем библиотеку после покупки: позиция появилась
      const filledLibRes = await fetch("http://127.0.0.1:4000/api/v1/cabinet/library", {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.strictEqual(filledLibRes.status, 200);
      const filledLibData = (await filledLibRes.json()) as any;
      assert.strictEqual(filledLibData.data.length, 1);
      assert.strictEqual(filledLibData.data[0].size, "44");
      assert.strictEqual(filledLibData.data[0].format, "A4");
      assert.strictEqual(filledLibData.data[0].currentVersion, 1);

      // 5. Запрос ссылки на скачивание
      const dlRes = await fetch(
        `http://127.0.0.1:4000/api/v1/cabinet/files/${entitlement.id}/download-url`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({}),
        }
      );
      assert.strictEqual(dlRes.status, 200);
      const dlData = (await dlRes.json()) as any;
      assert.ok(dlData.data.downloadUrl, "Download URL must be returned");
      assert.strictEqual(dlData.data.expiresInSeconds, 600);

      // 6. Проверяем фиксацию в DownloadLog
      const log = await prisma.downloadLog.findFirst({
        where: { entitlementId: entitlement.id },
      });
      assert.ok(log, "Download log must record client access");
    } finally {
      // Очистка
      if (entitlement?.id) {
        await prisma.downloadLog.deleteMany({ where: { entitlementId: entitlement.id } });
        await prisma.purchaseEntitlement.deleteMany({ where: { id: entitlement.id } });
      }
      if (testOrderItem?.id) {
        await prisma.orderItem.deleteMany({ where: { id: testOrderItem.id } });
      }
      if (testOrder?.id) {
        await prisma.order.deleteMany({ where: { id: testOrder.id } });
      }
      if (digitalFile?.id) {
        await prisma.digitalFile.updateMany({
          where: { id: digitalFile.id },
          data: { currentVersionId: null },
        });
        await prisma.fileVersion.deleteMany({ where: { digitalFileId: digitalFile.id } });
        await prisma.digitalFile.deleteMany({ where: { id: digitalFile.id } });
      }
      await prisma.userSession.deleteMany({ where: { userId } });
      await prisma.cart.deleteMany({ where: { userId } });
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });
});
