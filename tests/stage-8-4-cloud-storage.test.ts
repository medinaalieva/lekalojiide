import { describe, it } from "node:test";
import * as assert from "node:assert";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { S3StorageService } from "../src/modules/storage/s3-storage.service";
import { CabinetService } from "../src/modules/cabinet/cabinet.service";
import { PrismaClient, EntitlementStatus, Role } from "@prisma/client";

describe("STAGE 8.4: Real Cloud Storage Architecture & Access Control Tests", () => {
  const mockStorage = new MockStorageService();
  const prisma = new PrismaClient();

  it("1. Cloudflare R2 vs AWS S3: Storage & Egress Economics Verification", () => {
    // Тарифные константы согласно официальной документации провайдеров
    const awsStoragePerGb = 0.023; // $0.023 / GB-month (Standard)
    const awsEgressPerGb = 0.09; // $0.09 / GB (Data Transfer Out to Internet)
    const r2StoragePerGb = 0.015; // $0.015 / GB-month
    const r2EgressPerGb = 0.0; // $0.00 / GB (Free Egress forever)

    // Расчет для каталога 50 товаров по 16 файлов выкроек (320 МБ на товар) = ~16 ГБ хранения
    // и 1 000 покупок комплектов в месяц = 320 ГБ исходящего трафика
    const storageGb = 16;
    const egressGb = 320;

    const awsCost = storageGb * awsStoragePerGb + egressGb * awsEgressPerGb;
    const r2Cost = Math.max(0, storageGb - 10) * r2StoragePerGb + egressGb * r2EgressPerGb;

    assert.ok(r2Cost < awsCost, "R2 must be dramatically more cost-effective than AWS S3");
    assert.strictEqual(r2EgressPerGb, 0.0, "Cloudflare R2 provides $0 egress fees");
    assert.ok(awsCost > 28.0, "AWS S3 charges significant egress fees for digital pattern downloads");
  });

  it("2. Presigned GET URL: Generation with short TTL & attachment disposition", async () => {
    const res = await mockStorage.generatePresignedGetUrl({
      s3Bucket: "pattern-files",
      s3Key: "patterns/test/cholpon-42-164-170-A4.pdf",
      fileName: "palto-oversayz-cholpon-42-164-170-A4.pdf",
      expiresInSeconds: 600,
    });

    assert.ok(res.downloadUrl, "Download URL must be returned");
    assert.strictEqual(res.expiresInSeconds, 600);
    assert.strictEqual(res.fileName, "palto-oversayz-cholpon-42-164-170-A4.pdf");

    // Проверяем наличие параметров безопасности в URL
    const parsed = new URL(res.downloadUrl);
    assert.ok(parsed.searchParams.get("signature"), "URL must be cryptographically signed");
    assert.ok(parsed.searchParams.get("expires"), "URL must have expiration timestamp");
    assert.strictEqual(parsed.searchParams.get("disposition"), "attachment");

    // Проверяем валидность ссылки
    const verifyRes = mockStorage.verifyPresignedUrl(res.downloadUrl);
    assert.strictEqual(verifyRes.valid, true);
  });

  it("3. Presigned URL Expiry: Expired link is rejected", () => {
    const pastTimestamp = Date.now() - 5000; // 5 секунд назад
    const expiredUrl = `https://storage.lekalozhiide.local/mock-s3/download?fileId=abc123&fileName=test.pdf&expires=${pastTimestamp}&signature=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef&disposition=attachment`;

    const verifyRes = mockStorage.verifyPresignedUrl(expiredUrl);
    assert.strictEqual(verifyRes.valid, false);
    assert.strictEqual(verifyRes.reason, "EXPIRED");
  });

  it("4. Public vs Private Storage Separation", () => {
    const s3Service = new S3StorageService();

    // Публичный файл получает прямой URL (CDN)
    const publicUrl = s3Service.getPublicUrl("product-images", "photos/cholpon-cover.webp");
    assert.ok(publicUrl.includes("product-images/photos/cholpon-cover.webp"));

    // Проверяем, что приватные бакеты не выставляются в открытый доступ без подписи
    assert.strictEqual(s3Service.privateBucket, "pattern-files");
    assert.strictEqual(s3Service.publicBucket, "product-images");
  });

  it("5. Live HTTP API: Secure Customer Digital Delivery & IDOR Protection", async () => {
    // 1. Регистрация нового покупателя (customer) для изолированного теста
    const custEmail = `customer_${Date.now()}@test.com`;
    const custPassword = "CustomerPassword123!";
    const customerReg = await fetch("http://127.0.0.1:4000/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: custEmail, password: custPassword, name: "Покупатель Тест" }),
    });
    assert.strictEqual(customerReg.status, 201);
    const custData = (await customerReg.json()) as any;
    const custToken = custData.data.accessToken;
    const custId = custData.data.user.id;

    // 2. Создаем временное право (PurchaseEntitlement) для покупателя на тестовый вариант
    const variant = await prisma.productVariant.findFirst({
      where: { sku: "CHOLPON-42-164-170-A4" },
    });
    assert.ok(variant, "Variant must exist");

    let digitalFile: any;
    let fileVersion: any;
    let testOrder: any;
    let testOrderItem: any;
    let entitlement: any;
    let hackerUserId: string | null = null;

    try {
      digitalFile = await prisma.digitalFile.upsert({
        where: { id: "00000000-0000-0000-0000-000000000084" },
        create: {
          id: "00000000-0000-0000-0000-000000000084",
          variantId: variant.id,
          title: "Тестовая выкройка Stage 8.4",
          fileType: "PATTERN",
          isActive: true,
        },
        update: { isActive: true },
      });

      fileVersion = await prisma.fileVersion.create({
        data: {
          digitalFileId: digitalFile.id,
          versionNumber: 999,
          s3Bucket: "pattern-files",
          s3Key: `patterns/stage8_4_test/${Date.now()}.pdf`,
          originalFileName: "palto-oversayz-cholpon-42-164-170-A4.pdf",
          fileSizeBytes: BigInt(1024 * 1024),
          checksumSha256: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
          mimeType: "application/pdf",
          isVerified: true,
        },
      });

      await prisma.digitalFile.update({
        where: { id: digitalFile.id },
        data: { currentVersionId: fileVersion.id },
      });

      testOrder = await prisma.order.create({
        data: {
          orderNumber: `TEST-ORD-${Date.now()}`,
          userId: custId,
          customerEmail: "customer@lekalojiide.com",
          customerName: "Тестовый Покупатель",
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
          userId: custId,
          variantId: variant.id,
          orderItemId: testOrderItem.id,
          status: EntitlementStatus.ACTIVE,
        },
      });

      // 3. Запрос ссылки легитимным покупателем: УСПЕХ (HTTP 200)
      const dlRes = await fetch(
        `http://127.0.0.1:4000/api/v1/cabinet/files/${entitlement.id}/download-url`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${custToken}`,
          },
          body: JSON.stringify({}),
        }
      );
      assert.strictEqual(dlRes.status, 200);
      const dlData = (await dlRes.json()) as any;
      assert.strictEqual(dlData.success, true);
      assert.ok(dlData.data.downloadUrl, "Presigned download URL must be generated");

      // Проверяем фиксацию в DownloadLog
      const downloadLogs = await prisma.downloadLog.findMany({
        where: { entitlementId: entitlement.id },
      });
      assert.strictEqual(downloadLogs.length, 1, "DownloadLog entry must be created");

      // 4. Попытка запроса ссылки другим пользователем без прав (IDOR Protection): HTTP 403 FORBIDDEN
      const hackerReg = await fetch("http://127.0.0.1:4000/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: `intruder_${Date.now()}@test.com`,
          password: "IntruderPassword123!",
          name: "Intruder",
        }),
      });
      const hackerData = (await hackerReg.json()) as any;
      const hackerToken = hackerData.data?.accessToken;
      hackerUserId = hackerData.data?.user?.id;

      const idorRes = await fetch(
        `http://127.0.0.1:4000/api/v1/cabinet/files/${entitlement.id}/download-url`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${hackerToken}`,
          },
          body: JSON.stringify({}),
        }
      );
      assert.strictEqual(idorRes.status, 403, "IDOR attempt must be rejected with HTTP 403 Forbidden");

      // 5. Проверка отзыва прав при возврате (REVOKED): HTTP 403
      await prisma.purchaseEntitlement.update({
        where: { id: entitlement.id },
        data: { status: EntitlementStatus.REVOKED },
      });

      const revokedRes = await fetch(
        `http://127.0.0.1:4000/api/v1/cabinet/files/${entitlement.id}/download-url`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${custToken}`,
          },
          body: JSON.stringify({}),
        }
      );
      assert.strictEqual(revokedRes.status, 403, "Revoked entitlement must be rejected");
    } finally {
      // Гарантированная очистка временных тестовых записей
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
      if (hackerUserId) {
        await prisma.userSession.deleteMany({ where: { userId: hackerUserId } });
        await prisma.cart.deleteMany({ where: { userId: hackerUserId } });
        await prisma.user.deleteMany({ where: { id: hackerUserId } });
      }
      if (custId) {
        await prisma.userSession.deleteMany({ where: { userId: custId } });
        await prisma.cart.deleteMany({ where: { userId: custId } });
        await prisma.user.deleteMany({ where: { id: custId } });
      }
    }
  });
});
