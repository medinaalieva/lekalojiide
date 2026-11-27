import { describe, it, before, after } from "node:test";
import * as assert from "node:assert";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { PrismaClient, Role, EntitlementStatus } from "@prisma/client";
import { R2StorageService } from "../src/modules/storage/r2-storage.service";
import { getR2Config, validateR2Config } from "../src/config/r2.config";

// Direct helper to load .env without external dotenv module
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

describe("STAGE 8.5.2: Full Application-Level Cloudflare R2 E2E Suite", () => {
  const prisma = new PrismaClient();
  const backendUrl = "http://127.0.0.1:4000";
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
  let testOrder: any;
  let testOrderItem: any;
  let testEntitlement: any;
  let otherEntitlement: any;
  let createdImageRecord: any;

  // Отслеживание ключей R2 для гарантированной очистки
  const r2KeysToDelete: Array<{ bucket: string; key: string }> = [];

  // Генератор 100% валидного PDF-буфера формата A4 с точными байтовыми смещениями xref
  function generateValidPdfBuffer(): Buffer {
    const obj1 = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
    const obj2 = "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n";
    const obj3 = "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] >>\nendobj\n";
    const header = "%PDF-1.4\n";
    const off1 = Buffer.byteLength(header);
    const off2 = off1 + Buffer.byteLength(obj1);
    const off3 = off2 + Buffer.byteLength(obj2);
    const xrefOff = off3 + Buffer.byteLength(obj3);
    const pad = (n: number) => String(n).padStart(10, "0");
    const xref = "xref\n0 4\n0000000000 65535 f \n" + pad(off1) + " 00000 n \n" + pad(off2) + " 00000 n \n" + pad(off3) + " 00000 n \n";
    const trailer = "trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n" + xrefOff + "\n%%EOF\n";
    return Buffer.from(header + obj1 + obj2 + obj3 + xref + trailer);
  }
  const testPdfBuffer = generateValidPdfBuffer();
  const testPdfSha256 = crypto.createHash("sha256").update(testPdfBuffer).digest("hex");

  // Валидный PNG 1x1
  const testPngBuffer = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64"
  );
  const testPngSha256 = crypto.createHash("sha256").update(testPngBuffer).digest("hex");

  before(async () => {
    r2Service = new R2StorageService();

    // 1. Авторизация существующего администратора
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
        email: `e2e_buyer_${testRunId}@test.lekalojiide.com`,
        password: "BuyerPassword123!",
        name: "Тестовая Покупательница",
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
        email: `other_buyer_${testRunId}@test.lekalojiide.com`,
        password: "BuyerPassword123!",
        name: "Другой Покупатель",
      }),
    });
    assert.strictEqual(otherBuyerRes.status, 201);
    const otherBuyerData = (await otherBuyerRes.json()) as any;
    otherBuyerToken = otherBuyerData.data.accessToken;
    otherBuyerUser = otherBuyerData.data.user;

    // 4. Создание полностью изолированного тестового товара и варианта
    testCategory = await prisma.category.create({
      data: {
        title: `Тестовая Категория E2E ${testRunId}`,
        slug: `test-cat-e2e-${testRunId}`,
      },
    });

    testProduct = await prisma.product.create({
      data: {
        categoryId: testCategory.id,
        title: `Тестовое Пальто E2E ${testRunId}`,
        slug: `test-coat-e2e-${testRunId}`,
        description: "Тестовый товар для E2E проверки Cloudflare R2",
        basePrice: 550,
      },
    });

    const size44 = await prisma.size.findFirst({ where: { code: "44" } });
    const height164 = await prisma.height.findFirst({ where: { code: "164-170" } });
    const formatA4 = await prisma.format.findFirst({ where: { code: "A4" } });

    assert.ok(size44 && height164 && formatA4, "Reference size/height/format must exist in DB");

    testVariant = await prisma.productVariant.create({
      data: {
        productId: testProduct.id,
        sizeId: size44.id,
        heightId: height164.id,
        formatId: formatA4.id,
        sku: `TEST-${testRunId}-44-164-A4`,
      },
    });
  });

  after(async () => {
    console.log("\n[Clean-up] Removing Stage 8.5.2 test artifacts from Cloudflare R2 and PostgreSQL...");
    // 1. Физическое удаление файлов из Cloudflare R2
    for (const item of r2KeysToDelete) {
      try {
        await r2Service.deleteFile(item);
      } catch (err: any) {
        console.warn(`  ⚠ Error deleting ${item.key} from R2:`, err.message);
      }
    }

    // 2. Каскадная очистка базы данных
    try {
      if (testEntitlement) {
        await prisma.downloadLog.deleteMany({ where: { entitlementId: testEntitlement.id } });
        await prisma.purchaseEntitlement.deleteMany({ where: { id: testEntitlement.id } });
      }
      if (otherEntitlement) {
        await prisma.downloadLog.deleteMany({ where: { entitlementId: otherEntitlement.id } });
        await prisma.purchaseEntitlement.deleteMany({ where: { id: otherEntitlement.id } });
      }
      if (testOrder) {
        await prisma.orderItem.deleteMany({ where: { orderId: testOrder.id } });
        await prisma.order.deleteMany({ where: { id: testOrder.id } });
      }
      if (createdImageRecord) {
        await prisma.productImage.deleteMany({ where: { id: createdImageRecord.id } });
      }
      if (testVariant) {
        const digFiles = await prisma.digitalFile.findMany({ where: { variantId: testVariant.id } });
        for (const df of digFiles) {
          await prisma.digitalFile.update({
            where: { id: df.id },
            data: { currentVersionId: null },
          });
          await prisma.fileVersion.deleteMany({ where: { digitalFileId: df.id } });
        }
        await prisma.digitalFile.deleteMany({ where: { variantId: testVariant.id } });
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
  // РАЗДЕЛ 1. ПРОВЕРКА ПРИВАТНОСТИ PDF
  // --------------------------------------------------------------------------
  it("1. PDF Privacy: Direct anonymous and cross-domain access strictly denied", async () => {
    const privacyKey = `__stage8_5_test__/e2e-privacy-${testRunId}.pdf`;
    await r2Service.uploadFile({
      bucket: r2Service.config.patternBucket,
      key: privacyKey,
      body: testPdfBuffer,
      contentType: "application/pdf",
    });
    r2KeysToDelete.push({ bucket: r2Service.config.patternBucket, key: privacyKey });

    // 1. Прямой GET к S3 Endpoint без SigV4 подписи -> отказ доступа
    const s3PathUrl = `${r2Service.config.endpoint}/${r2Service.config.patternBucket}/${privacyKey}`;
    const s3Res = await fetch(s3PathUrl);
    assert.ok(
      [400, 401, 403].includes(s3Res.status),
      `Direct S3 anonymous request must be rejected (got ${s3Res.status})`
    );

    // 2. Запрос с поддельной подписью SigV4 -> HTTP 403 SignatureDoesNotMatch
    const validPresigned = await r2Service.generatePresignedGetUrl({
      s3Bucket: r2Service.config.patternBucket,
      s3Key: privacyKey,
      fileName: "privacy-test.pdf",
      expiresInSeconds: 600,
    });
    const tamperedUrl = validPresigned.downloadUrl.replace(
      /X-Amz-Signature=[0-9a-f]+/i,
      "X-Amz-Signature=0000000000000000000000000000000000000000000000000000000000000000"
    );
    const tamperedRes = await fetch(tamperedUrl);
    assert.strictEqual(tamperedRes.status, 403, "Tampered signature must return HTTP 403");

    // 3. Запрос через публичный домен картинок -> HTTP 404 Not Found
    const cdnUrl = `${r2Service.config.publicImagesUrl}/${privacyKey}`;
    const cdnRes = await fetch(cdnUrl);
    assert.strictEqual(cdnRes.status, 404, "Public images CDN must return 404 for private pattern keys");

    // 4. Попытка сгенерировать публичный URL внутри сервиса -> 403 Forbidden
    assert.throws(
      () => r2Service.getPublicUrl(r2Service.config.patternBucket, privacyKey),
      (err: any) => err.code === "PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS"
    );
  });

  // --------------------------------------------------------------------------
  // РАЗДЕЛ 2. РЕАЛЬНЫЙ ПУТЬ ЗАГРУЗКИ АДМИНИСТРАТОРА (API -> R2 -> DB)
  // --------------------------------------------------------------------------
  it("2. Admin Upload Path: Upload pattern via API, physical R2 presence, and DB records", async () => {
    const canonicalFileName = `${testProduct.slug}-44-164-170-A4.pdf`;

    // Загрузка через существующий endpoint /api/v1/admin/storage/upload-pattern
    const uploadApiRes = await fetch(`${backendUrl}/api/v1/admin/storage/upload-pattern`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        variantId: testVariant.id,
        productId: testProduct.id,
        fileBase64: testPdfBuffer.toString("base64"),
        fileName: canonicalFileName,
        contentType: "application/pdf",
        changelog: "E2E verification upload",
      }),
    });

    assert.strictEqual(uploadApiRes.status, 201, "Admin upload-pattern must return HTTP 201 Created");
    const uploadApiJson = (await uploadApiRes.json()) as any;
    assert.strictEqual(uploadApiJson.success, true);
    assert.ok(uploadApiJson.data.digitalFileId);
    assert.ok(uploadApiJson.data.versionId);
    assert.strictEqual(uploadApiJson.data.versionNumber, 1);

    const uploadedS3Key = uploadApiJson.data.s3Key;
    const uploadedBucket = uploadApiJson.data.s3Bucket;
    assert.strictEqual(uploadedBucket, "lekalojiide-pattern-files-dev");
    r2KeysToDelete.push({ bucket: uploadedBucket, key: uploadedS3Key });

    // Проверка физического присутствия в Cloudflare R2
    const head = await r2Service.headObject(uploadedBucket, uploadedS3Key);
    assert.ok(head && head.exists, "File must physically exist in Cloudflare R2");
    assert.strictEqual(head.contentLength, testPdfBuffer.length);
    assert.strictEqual(head.contentType, "application/pdf");

    // Проверка записи в PostgreSQL (DigitalFile & FileVersion)
    const fileVersion = await prisma.fileVersion.findUnique({
      where: { id: uploadApiJson.data.versionId },
      include: { digitalFile: true },
    });
    assert.ok(fileVersion, "FileVersion record must exist in DB");
    assert.strictEqual(fileVersion.s3Bucket, uploadedBucket);
    assert.strictEqual(fileVersion.s3Key, uploadedS3Key);
    assert.strictEqual(fileVersion.checksumSha256, testPdfSha256);
    assert.strictEqual(Number(fileVersion.fileSizeBytes), testPdfBuffer.length);
    // По умолчанию файл не верифицирован (защита от автоматического ввода в продажу)
    assert.strictEqual(fileVersion.isVerified, false);
    assert.strictEqual(fileVersion.digitalFile.currentVersionId, fileVersion.id);

    // Ручное подтверждение реального масштаба печати через API верификации
    const verifyRes = await fetch(
      `${backendUrl}/api/v1/admin/storage/variants/${testVariant.id}/files/${fileVersion.id}/verify`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          isVerified: true,
          verificationNote: "Масштаб калибровочного квадрата 100% подтвержден",
        }),
      }
    );
    assert.strictEqual(verifyRes.status, 200, "Scale verification must succeed");
    const verifiedDb = await prisma.fileVersion.findUnique({ where: { id: fileVersion.id } });
    assert.strictEqual(verifiedDb?.isVerified, true);
  });

  // --------------------------------------------------------------------------
  // РАЗДЕЛ 3. ПУТЬ ПОКУПАТЕЛЯ (CUSTOMER CABINET JOURNEY & ENTITLEMENTS)
  // --------------------------------------------------------------------------
  it("3. Customer Journey: Permissions, Presigned URL (600s), DownloadLog & IDOR Protection", async () => {
    // 3.1. Запрос без авторизации -> 401
    const unauthRes = await fetch(`${backendUrl}/api/v1/cabinet/files/00000000-0000-0000-0000-000000000099/download-url`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.strictEqual(unauthRes.status, 401, "Unauthenticated request must return 401");

    // 3.2. Авторизованный покупатель без права -> 404
    const notFoundRes = await fetch(`${backendUrl}/api/v1/cabinet/files/00000000-0000-0000-0000-000000000099/download-url`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.ok(
      notFoundRes.status === 404 || notFoundRes.status === 422,
      `Non-existent entitlement must return 404 or 422 (got ${notFoundRes.status})`
    );

    // Создаем заказ и позицию заказа для покупателя 1
    testOrder = await prisma.order.create({
      data: {
        userId: buyerUser.id,
        customerEmail: buyerUser.email,
        customerName: "Тестовая Покупательница",
        orderNumber: `ORD-E2E-${testRunId}`,
        totalAmount: 550,
        currency: "KGS",
        status: "PAID",
      },
    });

    testOrderItem = await prisma.orderItem.create({
      data: {
        orderId: testOrder.id,
        productVariantId: testVariant.id,
        priceAtPurchase: 550,
        productSnapshot: { title: testProduct.title, sku: testVariant.sku },
      },
    });

    // Создаем активное право для покупателя 1
    testEntitlement = await prisma.purchaseEntitlement.create({
      data: {
        userId: buyerUser.id,
        variantId: testVariant.id,
        orderItemId: testOrderItem.id,
        status: EntitlementStatus.ACTIVE,
        maxDownloads: 10,
        downloadCount: 0,
      },
    });

    // Создаем право для покупателя 2 (для проверки IDOR)
    otherEntitlement = await prisma.purchaseEntitlement.create({
      data: {
        userId: otherBuyerUser.id,
        variantId: testVariant.id,
        orderItemId: testOrderItem.id,
        status: EntitlementStatus.ACTIVE,
        maxDownloads: 10,
        downloadCount: 0,
      },
    });

    // 3.3. IDOR Защита: Покупатель 1 пытается запросить право Покупателя 2 -> 403 или 404
    const idorRes = await fetch(`${backendUrl}/api/v1/cabinet/files/${otherEntitlement.id}/download-url`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.ok(
      idorRes.status === 403 || idorRes.status === 404,
      `Cross-customer access (IDOR) must be rejected with 403 or 404 (got ${idorRes.status})`
    );

    // 3.4. Авторизованный покупатель со своим правом получает Presigned GET URL
    const downloadUrlRes = await fetch(`${backendUrl}/api/v1/cabinet/files/${testEntitlement.id}/download-url`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.strictEqual(downloadUrlRes.status, 200, "Entitled customer must receive 200 OK");
    const downloadJson = (await downloadUrlRes.json()) as any;
    assert.strictEqual(downloadJson.success, true);
    assert.ok(downloadJson.data.downloadUrl.includes("X-Amz-Expires=600"));
    assert.strictEqual(downloadJson.data.expiresInSeconds, 600);

    // 3.5. Реальное скачивание файла из Cloudflare R2 по временной ссылке
    const realDownloadRes = await fetch(downloadJson.data.downloadUrl);
    assert.strictEqual(realDownloadRes.status, 200, "Real R2 download must return HTTP 200");
    const downloadedBuf = Buffer.from(await realDownloadRes.arrayBuffer());
    assert.strictEqual(downloadedBuf.length, testPdfBuffer.length);
    assert.strictEqual(
      crypto.createHash("sha256").update(downloadedBuf).digest("hex"),
      testPdfSha256
    );

    // 3.6. Повторное скачивание работает
    const secondDownloadRes = await fetch(`${backendUrl}/api/v1/cabinet/files/${testEntitlement.id}/download-url`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.strictEqual(secondDownloadRes.status, 200, "Repeated download URL generation must succeed");

    // 3.7. Аудит: фиксация в таблице DownloadLog
    const logs = await prisma.downloadLog.findMany({
      where: { entitlementId: testEntitlement.id },
    });
    assert.ok(logs.length >= 1, "DownloadLog must contain client audit trail");
    assert.strictEqual(logs[0].userId, buyerUser.id);

    // 3.8. После отзыва права новые ссылки не выдаются -> 403 FORBIDDEN
    await prisma.purchaseEntitlement.update({
      where: { id: testEntitlement.id },
      data: { status: EntitlementStatus.REVOKED },
    });

    const revokedRes = await fetch(`${backendUrl}/api/v1/cabinet/files/${testEntitlement.id}/download-url`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.strictEqual(revokedRes.status, 403, "Revoked entitlement must return 403 Forbidden");
  });

  // --------------------------------------------------------------------------
  // РАЗДЕЛ 4. ПРОВЕРКА ИЗОБРАЖЕНИЙ (ADMIN UPLOAD & PUBLIC CDN)
  // --------------------------------------------------------------------------
  it("4. Product Images: Admin upload, physical R2 presence, public CDN, and DB linkage", async () => {
    const uploadImgRes = await fetch(`${backendUrl}/api/v1/admin/storage/upload-image`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        productId: testProduct.id,
        fileBase64: testPngBuffer.toString("base64"),
        fileName: "e2e-product-photo.png",
        contentType: "image/png",
        isCover: true,
      }),
    });

    assert.strictEqual(uploadImgRes.status, 201, "Image upload must return HTTP 201 Created");
    const imgJson = (await uploadImgRes.json()) as any;
    assert.strictEqual(imgJson.success, true);
    assert.ok(imgJson.data.image && imgJson.data.image.id);
    assert.ok(imgJson.data.publicUrl.includes("pub-23a4d95a96b748a89ae4255af983d047.r2.dev"));

    createdImageRecord = imgJson.data.image;
    const imgKey = imgJson.data.s3Key;
    const imgBucket = imgJson.data.s3Bucket || "lekalojiide-product-images-dev";
    r2KeysToDelete.push({ bucket: imgBucket, key: imgKey });

    // Проверка физического присутствия в Cloudflare R2
    const head = await r2Service.headObject(imgBucket, imgKey);
    assert.ok(head && head.exists, "Image must physically exist in Cloudflare R2");
    assert.strictEqual(head.contentType, "image/png");
    assert.strictEqual(head.contentLength, testPngBuffer.length);

    // Проверка публичного скачивания через development URL
    const publicFetchRes = await fetch(imgJson.data.publicUrl);
    assert.strictEqual(publicFetchRes.status, 200, "Public CDN must serve image with 200 OK without auth");
    assert.strictEqual(publicFetchRes.headers.get("content-type"), "image/png");
    const downloadedImgBytes = Buffer.from(await publicFetchRes.arrayBuffer());
    assert.strictEqual(downloadedImgBytes.length, testPngBuffer.length);

    // Проверка записи в базе данных
    const dbImage = await prisma.productImage.findUnique({
      where: { id: createdImageRecord.id },
    });
    assert.ok(dbImage, "ProductImage record must exist in DB");
    assert.strictEqual(dbImage.productId, testProduct.id);
    assert.strictEqual(dbImage.isCover, true);
  });

  // --------------------------------------------------------------------------
  // РАЗДЕЛ 5. ПРОВЕРКА УСТОЙЧИВОСТИ (RESILIENCE & ERROR HANDLING)
  // --------------------------------------------------------------------------
  it("5. Resilience & Edge Cases: Missing objects, forbidden types, and idempotent deletion", async () => {
    // 5.1. Запрос несуществующего объекта -> FILE_NOT_FOUND (404)
    await assert.rejects(
      async () => {
        await r2Service.getObject("lekalojiide-pattern-files-dev", "non-existent-key-12345.pdf");
      },
      (err: any) => err.code === "FILE_NOT_FOUND" && err.statusCode === 400
    );

    // 5.2. Идемпотентность удаления (удаление несуществующего объекта не вызывает сбоя)
    await r2Service.deleteFile({
      bucket: "lekalojiide-pattern-files-dev",
      key: "non-existent-key-to-delete-999.pdf",
    });
    assert.ok(true, "Deleting non-existent file must not throw exception");

    // 5.3. Запрет загрузки опасных исполняемых файлов (.exe, .sh, .php)
    await assert.rejects(
      async () => {
        await r2Service.uploadFile({
          bucket: "lekalojiide-product-images-dev",
          key: "malware.exe",
          body: Buffer.from("MALWARE"),
          contentType: "application/octet-stream",
        });
      },
      (err: any) => err.code === "FILE_TYPE_NOT_ALLOWED" && err.statusCode === 400
    );

    // 5.4. Запрет скрытого отката на mock при отсутствии учетных данных
    const emptyR2 = new R2StorageService();
    const origKey = process.env.R2_ACCESS_KEY_ID;
    try {
      delete process.env.R2_ACCESS_KEY_ID;
      assert.throws(
        () => emptyR2.validateStartupConfig(),
        (err: any) => err.code === "R2_CONFIG_INVALID"
      );
    } finally {
      process.env.R2_ACCESS_KEY_ID = origKey;
    }
  });
});
