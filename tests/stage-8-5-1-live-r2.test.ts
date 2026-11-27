import { describe, it, before, after } from "node:test";
import * as assert from "node:assert";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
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

describe("STAGE 8.5.1: Live Cloudflare R2 Verification Suite", () => {
  let r2Service: R2StorageService;
  const testRunId = Date.now();
  const testPdfKey = `__stage8_5_test__/live-pattern-${testRunId}.pdf`;
  const testShortTtlKey = `__stage8_5_test__/live-short-ttl-${testRunId}.pdf`;
  const testImageKey = `__stage8_5_test__/live-image-${testRunId}.png`;

  const validPdfBuffer = Buffer.from(
    "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n" +
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n" +
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>\nendobj\n" +
    "xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n" +
    "trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF"
  );
  const originalPdfSha256 = crypto.createHash("sha256").update(validPdfBuffer).digest("hex");

  const validPng1x1Buffer = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64"
  );
  const originalPngSha256 = crypto.createHash("sha256").update(validPng1x1Buffer).digest("hex");

  before(() => {
    r2Service = new R2StorageService();
  });

  after(async () => {
    // 4. Очистка только созданных в этом запуске объектов
    console.log("\n[Clean-up] Removing Stage 8.5.1 test artifacts from Cloudflare R2...");
    try {
      await r2Service.deleteFile({ bucket: r2Service.config.patternBucket, key: testPdfKey });
      await r2Service.deleteFile({ bucket: r2Service.config.patternBucket, key: testShortTtlKey });
      await r2Service.deleteFile({ bucket: r2Service.config.imagesBucket, key: testImageKey });
      console.log("  ✓ All temporary test objects under __stage8_5_test__/ successfully removed");
    } catch (err: any) {
      console.warn("  ⚠ Warning during cleanup:", err?.message);
    }
  });

  it("1. Pre-Flight & File Size Alignment Audit", () => {
    assert.strictEqual(process.env.STORAGE_DRIVER, "r2", "STORAGE_DRIVER must be r2");
    
    const config = getR2Config();
    assert.ok(config.endpoint.includes(config.accountId || ""));
    assert.strictEqual(config.patternBucket, "lekalojiide-pattern-files-dev");
    assert.strictEqual(config.imagesBucket, "lekalojiide-product-images-dev");
    assert.ok(config.publicImagesUrl?.startsWith("https://"));

    const validation = validateR2Config();
    assert.strictEqual(validation.isValid, true);
    assert.strictEqual(validation.missingFields.length, 0);

    // Согласованность лимитов размеров файлов: PDF 30 МБ, GLB 50 МБ, изображения 10 МБ
    assert.strictEqual(R2StorageService.MAX_PDF_SIZE_BYTES, 30 * 1024 * 1024, "PDF limit must be 30 MB");
    assert.strictEqual(R2StorageService.MAX_GLB_SIZE_BYTES, 50 * 1024 * 1024, "GLB limit must be 50 MB");
    assert.strictEqual(R2StorageService.MAX_IMAGE_SIZE_BYTES, 10 * 1024 * 1024, "Image limit must be 10 MB");
  });

  it("2. Private PDF Bucket: PutObject, HeadObject, Content-Type & Size", async () => {
    const uploadRes = await r2Service.uploadFile({
      bucket: r2Service.config.patternBucket,
      key: testPdfKey,
      body: validPdfBuffer,
      contentType: "application/pdf",
      fileName: "live-pattern.pdf",
    });

    assert.strictEqual(uploadRes.key, testPdfKey);
    assert.strictEqual(uploadRes.contentType, "application/pdf");
    assert.strictEqual(uploadRes.fileSizeBytes, validPdfBuffer.length);
    assert.strictEqual(uploadRes.sha256Hash, originalPdfSha256);

    const headRes = await r2Service.headObject(r2Service.config.patternBucket, testPdfKey);
    assert.ok(headRes, "HeadObject must return metadata");
    assert.strictEqual(headRes.exists, true);
    assert.strictEqual(headRes.contentType, "application/pdf");
    assert.strictEqual(headRes.contentLength, validPdfBuffer.length);
    assert.ok(headRes.etag);
  });

  it("3. Private PDF Bucket: Presigned GET URL (600s TTL) & Content Download Integrity", async () => {
    const presigned = await r2Service.generatePresignedGetUrl({
      s3Bucket: r2Service.config.patternBucket,
      s3Key: testPdfKey,
      fileName: "live-pattern.pdf",
      expiresInSeconds: 600,
    });

    assert.strictEqual(presigned.expiresInSeconds, 600);
    assert.ok(presigned.downloadUrl.includes("X-Amz-Expires=600"));
    assert.ok(presigned.downloadUrl.includes("X-Amz-Signature="));

    // Скачивание по временной ссылке через HTTP fetch
    const fetchRes = await fetch(presigned.downloadUrl);
    assert.strictEqual(fetchRes.status, 200, "Presigned download should return HTTP 200");
    
    const disposition = fetchRes.headers.get("content-disposition");
    assert.ok(disposition?.includes("attachment"));
    assert.ok(disposition?.includes("live-pattern.pdf"));

    const downloadedArrayBuffer = await fetchRes.arrayBuffer();
    const downloadedBuffer = Buffer.from(downloadedArrayBuffer);
    const downloadedSha256 = crypto.createHash("sha256").update(downloadedBuffer).digest("hex");

    assert.strictEqual(downloadedSha256, originalPdfSha256, "Downloaded SHA-256 must match original exactly");
    assert.strictEqual(downloadedBuffer.length, validPdfBuffer.length);
  });

  it("4. Private PDF Bucket: Direct Anonymous & Cross-Domain Access Prohibited", async () => {
    // Прямой доступ к приватному S3 эндпоинту без SigV4 подписи
    const directUrl = `${r2Service.config.endpoint}/${r2Service.config.patternBucket}/${testPdfKey}`;
    const directRes = await fetch(directUrl);
    assert.ok([400, 401, 403].includes(directRes.status), "Direct unauthenticated request must be rejected (400/401/403)");

    // Попытка получить приватный PDF через публичный домен картинок
    const crossDomainUrl = `${r2Service.config.publicImagesUrl}/${testPdfKey}`;
    const crossDomainRes = await fetch(crossDomainUrl);
    assert.strictEqual(crossDomainRes.status, 404, "Public images CDN must return 404 for private pattern keys");

    // Внутренний метод getPublicUrl обязан выбрасывать ForbiddenError
    assert.throws(
      () => r2Service.getPublicUrl(r2Service.config.patternBucket, testPdfKey),
      (err: any) => err.code === "PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS" && err.statusCode === 403
    );
  });

  it("5. Private PDF Bucket: CORS Support from http://localhost:3001", async () => {
    const presigned = await r2Service.generatePresignedGetUrl({
      s3Bucket: r2Service.config.patternBucket,
      s3Key: testPdfKey,
      fileName: "live-pattern.pdf",
      expiresInSeconds: 600,
    });

    // 1. GET с заголовком Origin
    const getRes = await fetch(presigned.downloadUrl, {
      method: "GET",
      headers: { Origin: "http://localhost:3001" },
    });
    assert.strictEqual(getRes.status, 200);
    const allowOriginGet = getRes.headers.get("access-control-allow-origin");
    assert.strictEqual(allowOriginGet, "http://localhost:3001", "CORS allow origin must match requested origin");

    // 2. Preflight OPTIONS запрос
    const optRes = await fetch(presigned.downloadUrl, {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3001",
        "Access-Control-Request-Method": "GET",
      },
    });
    assert.ok([200, 204].includes(optRes.status), "Preflight OPTIONS should return 200 or 204");
    assert.strictEqual(optRes.headers.get("access-control-allow-origin"), "http://localhost:3001");
  });

  it("6. Private PDF Bucket: Short-TTL Expiration Enforced by Cloudflare R2", async () => {
    await r2Service.uploadFile({
      bucket: r2Service.config.patternBucket,
      key: testShortTtlKey,
      body: Buffer.from("%PDF-1.4 SHORT TTL TEST"),
      contentType: "application/pdf",
      fileName: "short-ttl.pdf",
    });

    const shortPresigned = await r2Service.generatePresignedGetUrl({
      s3Bucket: r2Service.config.patternBucket,
      s3Key: testShortTtlKey,
      fileName: "short-ttl.pdf",
      expiresInSeconds: 3,
    });

    // Ожидаем 4 секунды для гарантированного истечения срока жизни
    await new Promise((resolve) => setTimeout(resolve, 4000));

    const expiredRes = await fetch(shortPresigned.downloadUrl);
    assert.strictEqual(expiredRes.status, 403, "Cloudflare R2 must return HTTP 403 for expired presigned URL");
    const bodyXml = await expiredRes.text();
    assert.ok(bodyXml.includes("ExpiredRequest") || bodyXml.includes("Request has expired"));
  });

  it("7. Public Images Bucket: Upload, HeadObject, Public CDN Fetch & Rendering", async () => {
    const uploadRes = await r2Service.uploadFile({
      bucket: r2Service.config.imagesBucket,
      key: testImageKey,
      body: validPng1x1Buffer,
      contentType: "image/png",
      isPublic: true,
    });

    assert.strictEqual(uploadRes.key, testImageKey);
    assert.strictEqual(uploadRes.contentType, "image/png");
    assert.strictEqual(uploadRes.fileSizeBytes, validPng1x1Buffer.length);
    assert.strictEqual(uploadRes.sha256Hash, originalPngSha256);
    assert.ok(uploadRes.publicUrl?.includes("r2.dev"));

    const headRes = await r2Service.headObject(r2Service.config.imagesBucket, testImageKey);
    assert.ok(headRes && headRes.exists);
    assert.strictEqual(headRes.contentType, "image/png");
    assert.strictEqual(headRes.contentLength, validPng1x1Buffer.length);

    // Запрос через публичный URL CDN
    const publicUrl = uploadRes.publicUrl!;
    const cdnRes = await fetch(publicUrl, {
      headers: { Referer: "http://localhost:3001/" },
    });
    assert.strictEqual(cdnRes.status, 200, "Public CDN must return HTTP 200 without auth");
    assert.strictEqual(cdnRes.headers.get("content-type"), "image/png");

    const cdnBytes = Buffer.from(await cdnRes.arrayBuffer());
    assert.strictEqual(cdnBytes.length, validPng1x1Buffer.length);
    assert.strictEqual(
      crypto.createHash("sha256").update(cdnBytes).digest("hex"),
      originalPngSha256
    );

    // Проверка, что PDF нет в публичном бакете
    const pdfInImages = await r2Service.objectExists(r2Service.config.imagesBucket, testPdfKey);
    assert.strictEqual(pdfInImages, false, "PDF must NOT exist in public images bucket");
  });

  it("8. API Authentication & IDOR Protection: Unauthorized user denied URL generation", async () => {
    const backendUrl = "http://127.0.0.1:4000";
    const fakeEntitlementId = "00000000-0000-0000-0000-000000000099";

    // Запрос без JWT токена
    const unauthRes = await fetch(`${backendUrl}/api/v1/cabinet/files/${fakeEntitlementId}/download-url`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    assert.strictEqual(unauthRes.status, 401, "API must reject unauthenticated requests with HTTP 401");
    const unauthJson = (await unauthRes.json()) as any;
    assert.strictEqual(unauthJson.success, false);
    assert.strictEqual(unauthJson.error?.code, "AUTH_TOKEN_REQUIRED");
  });

  it("9. Clean-up Audit: Test objects cleanly removed without trace", async () => {
    // Удаляем созданные тестовые ключи
    await r2Service.deleteFile({ bucket: r2Service.config.patternBucket, key: testPdfKey });
    await r2Service.deleteFile({ bucket: r2Service.config.patternBucket, key: testShortTtlKey });
    await r2Service.deleteFile({ bucket: r2Service.config.imagesBucket, key: testImageKey });

    const existsPdf = await r2Service.objectExists(r2Service.config.patternBucket, testPdfKey);
    const existsShort = await r2Service.objectExists(r2Service.config.patternBucket, testShortTtlKey);
    const existsImg = await r2Service.objectExists(r2Service.config.imagesBucket, testImageKey);

    assert.strictEqual(existsPdf, false, "Test PDF must be removed");
    assert.strictEqual(existsShort, false, "Test Short TTL PDF must be removed");
    assert.strictEqual(existsImg, false, "Test Image must be removed");
  });
});
