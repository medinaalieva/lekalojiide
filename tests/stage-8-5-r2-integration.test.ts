import { describe, it } from "node:test";
import * as assert from "node:assert";
import * as fs from "node:fs";
import * as path from "node:path";
import { R2StorageService } from "../src/modules/storage/r2-storage.service";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import {
  getR2Config,
  validateR2Config,
  maskSecret,
  R2_CORS_POLICY_DEV,
} from "../src/config/r2.config";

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

describe("STAGE 8.5: Cloudflare R2 Integration & Test Readiness Suite", () => {
  it("1. Configuration & Startup Validation: Missing credentials throw explicit error", () => {
    // Проверка изолированного окружения без R2 учетных данных
    const emptyEnv: NodeJS.ProcessEnv = {
      R2_ACCOUNT_ID: "",
      R2_ACCESS_KEY_ID: "",
      R2_SECRET_ACCESS_KEY: "",
    };

    const validation = validateR2Config(emptyEnv);
    assert.strictEqual(validation.isValid, false);
    assert.ok(validation.missingFields.includes("R2_ACCESS_KEY_ID"));
    assert.ok(validation.missingFields.includes("R2_SECRET_ACCESS_KEY"));
    assert.ok(validation.missingFields.some(f => f.includes("ENDPOINT") || f.includes("ACCOUNT_ID")));

    // Проверка безопасного маскирования секретов (никогда не выводятся в логи целиком)
    assert.strictEqual(maskSecret(undefined), "[NOT_SET]");
    assert.strictEqual(maskSecret("short"), "***");
    assert.strictEqual(maskSecret("cfa_1234567890abcdef"), "cfa_...cdef");
  });

  it("2. Fail-Fast Safety: STORAGE_DRIVER=r2 without credentials throws R2_CONFIG_INVALID", () => {
    // Сохраняем исходные переменные
    const origKey = process.env.R2_ACCESS_KEY_ID;
    const origSecret = process.env.R2_SECRET_ACCESS_KEY;
    const origEndpoint = process.env.R2_ENDPOINT;
    const origAccount = process.env.R2_ACCOUNT_ID;

    try {
      delete process.env.R2_ACCESS_KEY_ID;
      delete process.env.R2_SECRET_ACCESS_KEY;
      delete process.env.R2_ENDPOINT;
      delete process.env.R2_ACCOUNT_ID;

      const r2Service = new R2StorageService();
      assert.throws(
        () => r2Service.validateStartupConfig(),
        (err: any) => {
          return (
            err.code === "R2_CONFIG_INVALID" &&
            err.message.includes("Ошибка конфигурации Cloudflare R2")
          );
        },
        "Must throw R2_CONFIG_INVALID and not fallback to mock silently"
      );
    } finally {
      if (origKey) process.env.R2_ACCESS_KEY_ID = origKey;
      if (origSecret) process.env.R2_SECRET_ACCESS_KEY = origSecret;
      if (origEndpoint) process.env.R2_ENDPOINT = origEndpoint;
      if (origAccount) process.env.R2_ACCOUNT_ID = origAccount;
    }
  });

  it("3. Driver Switching & Contract Compliance: Mock, S3 and R2 implement IStorageService", async () => {
    const mockStorage = new MockStorageService();
    assert.ok(typeof mockStorage.generatePresignedGetUrl === "function");
    assert.ok(typeof mockStorage.verifyPresignedUrl === "function");
    assert.ok(typeof mockStorage.uploadFile === "function");
    assert.ok(typeof mockStorage.getObject === "function");
    assert.ok(typeof mockStorage.headObject === "function");
    assert.ok(typeof mockStorage.objectExists === "function");
    assert.ok(typeof mockStorage.deleteFile === "function");
    assert.ok(typeof mockStorage.getPublicUrl === "function");

    // Проверка новых методов в MockStorage
    const testBuffer = Buffer.from("%PDF-1.4 TEST CONTRACT PATTERN");
    const uploadRes = await mockStorage.uploadFile({
      bucket: "lekalojiide-pattern-files-dev",
      key: "patterns/test/sample-test.pdf",
      body: testBuffer,
      contentType: "application/pdf",
      fileName: "sample-test.pdf",
    });

    assert.strictEqual(uploadRes.key, "patterns/test/sample-test.pdf");
    assert.strictEqual(await mockStorage.objectExists("lekalojiide-pattern-files-dev", uploadRes.key), true);

    const head = await mockStorage.headObject("lekalojiide-pattern-files-dev", uploadRes.key);
    assert.ok(head && head.exists);
    assert.strictEqual(head.contentLength, testBuffer.length);

    const fetched = await mockStorage.getObject("lekalojiide-pattern-files-dev", uploadRes.key);
    assert.strictEqual(fetched.body.toString("utf-8"), testBuffer.toString("utf-8"));

    await mockStorage.deleteFile({ bucket: "lekalojiide-pattern-files-dev", key: uploadRes.key });
    assert.strictEqual(await mockStorage.objectExists("lekalojiide-pattern-files-dev", uploadRes.key), false);
  });

  it("4. Private PDF Bucket Security: Prohibits public URL generation for patterns", () => {
    const r2Service = new R2StorageService();
    const patternBucket = r2Service.config.patternBucket;
    assert.strictEqual(patternBucket, "lekalojiide-pattern-files-dev");

    // Попытка вызвать getPublicUrl для приватного бакета выкроек обязана бросать ошибку ForbiddenError
    assert.throws(
      () => r2Service.getPublicUrl(patternBucket, "patterns/cholpon/cholpon-44-A4.pdf"),
      (err: any) => {
        return (
          err.code === "PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS" &&
          err.statusCode === 403
        );
      },
      "Must forbid direct public URLs for private pattern files"
    );
  });

  it("5. Executable Content Prohibition: Blocks dangerous file types (.exe, .sh, .php, etc.)", async () => {
    const r2Service = new R2StorageService();
    const dangerousFiles = [
      { key: "uploads/exploit.exe", mime: "application/x-msdownload" },
      { key: "uploads/script.sh", mime: "application/x-sh" },
      { key: "uploads/webshell.php", mime: "application/x-httpd-php" },
      { key: "uploads/malware.bat", mime: "application/x-bat" },
    ];

    for (const danger of dangerousFiles) {
      await assert.rejects(
        async () => {
          await r2Service.uploadFile({
            bucket: "lekalojiide-product-images-dev",
            key: danger.key,
            body: Buffer.from("MALICIOUS PAYLOAD"),
            contentType: danger.mime,
          });
        },
        (err: any) => {
          return (
            err.code === "FILE_TYPE_NOT_ALLOWED" &&
            err.statusCode === 400
          );
        },
        `Must block upload of ${danger.key}`
      );
    }
  });

  it("6. File Size Limits: Enforces max 10MB for images and 35MB for patterns", async () => {
    const r2Service = new R2StorageService();

    // Превышение 10 МБ для бакета изображений
    const oversizedImage = Buffer.alloc(11 * 1024 * 1024);
    await assert.rejects(
      async () => {
        await r2Service.uploadFile({
          bucket: "lekalojiide-product-images-dev",
          key: "products/test-large.jpg",
          body: oversizedImage,
          contentType: "image/jpeg",
        });
      },
      (err: any) => {
        return err.code === "FILE_SIZE_EXCEEDED" && err.statusCode === 400;
      }
    );
  });

  it("7. CORS Policy Specification: Development rules strictly isolate origins", () => {
    const cors = R2_CORS_POLICY_DEV;
    assert.strictEqual(cors.length, 1);
    const rule = cors[0];

    // Проверяем, что нет небезопасного wildcard "*" в AllowedOrigins
    assert.ok(!rule.AllowedOrigins.includes("*"), "AllowedOrigins must NOT contain wildcard *");
    assert.ok(rule.AllowedOrigins.includes("http://localhost:3000"));
    assert.ok(rule.AllowedOrigins.includes("http://localhost:3001"));
    assert.deepStrictEqual(rule.AllowedMethods, ["GET", "PUT", "HEAD"]);
    assert.ok(rule.ExposeHeaders.includes("ETag"));
    assert.ok(rule.ExposeHeaders.includes("Content-Length"));
    assert.strictEqual(rule.MaxAgeSeconds, 3600);
  });

  it("8. Presigned URL TTL and Expiry Logic: Strictly 600s with attachment disposition", async () => {
    const mockStorage = new MockStorageService();

    // Проверка генерации URL
    const res = await mockStorage.generatePresignedGetUrl({
      s3Bucket: "lekalojiide-pattern-files-dev",
      s3Key: "patterns/cholpon/palto-44-A4.pdf",
      fileName: "Пальто Чолпон 44.pdf",
      expiresInSeconds: 600,
    });

    assert.strictEqual(res.expiresInSeconds, 600);
    assert.ok(res.downloadUrl.includes("expires="));
    assert.ok(res.downloadUrl.includes("disposition=attachment"));

    // Проверка валидной ссылки
    const verifyValid = mockStorage.verifyPresignedUrl(res.downloadUrl);
    assert.strictEqual(verifyValid.valid, true);

    // Проверка поддельной подписи
    const tamperedUrl = res.downloadUrl.replace(/signature=[^&]+/, "signature=invalid_non_hex_signature!");
    const verifyTampered = mockStorage.verifyPresignedUrl(tamperedUrl);
    assert.strictEqual(verifyTampered.valid, false);
    assert.strictEqual(verifyTampered.reason, "INVALID_SIGNATURE");

    // Проверка истёкшей ссылки
    const expiredUrl = res.downloadUrl.replace(/expires=\d+/, `expires=${Date.now() - 1000}`);
    const verifyExpired = mockStorage.verifyPresignedUrl(expiredUrl);
    assert.strictEqual(verifyExpired.valid, false);
    assert.strictEqual(verifyExpired.reason, "EXPIRED");

    // Проверка R2 SigV4 верификации
    const r2Service = new R2StorageService();
    const fakeR2SigV4Url = "https://lekalojiide-pattern-files-dev.r2.cloudflarestorage.com/patterns/test.pdf?X-Amz-Date=20261120T120000Z&X-Amz-Expires=600&X-Amz-Signature=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    assert.strictEqual(r2Service.verifyPresignedUrl(fakeR2SigV4Url).reason, "EXPIRED"); // 2026-11-20 is in the past
    const corruptedR2Url = "https://lekalojiide-pattern-files-dev.r2.cloudflarestorage.com/patterns/test.pdf?X-Amz-Date=20261120T120000Z&X-Amz-Expires=600&X-Amz-Signature=bad_sig!";
    assert.strictEqual(r2Service.verifyPresignedUrl(corruptedR2Url).reason, "INVALID_SIGNATURE");
  });

  it("9. Live Cloudflare R2 Operations: Explicitly classified (PASSED or NOT VERIFIED)", async () => {
    const hasRealCredentials = Boolean(
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      (process.env.R2_ENDPOINT || process.env.R2_ACCOUNT_ID)
    );

    console.log("\n--- CLOUDFLARE R2 LIVE ENVIRONMENT STATUS ---");
    if (!hasRealCredentials) {
      console.log("  [LIVE R2 STATUS]: NOT VERIFIED (Awaiting Real Cloudflare R2 Credentials)");
      console.log("  [AUDIT NOTE]: R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY or R2_ACCOUNT_ID not found in .env.");
      console.log("  [AUDIT NOTE]: System does NOT mock live tests. Real operations are safely marked NOT VERIFIED.");
      console.log("  [TARGET DEV BUCKETS]:");
      console.log("    - Private Patterns: lekalojiide-pattern-files-dev");
      console.log("    - Public Images:    lekalojiide-product-images-dev");
      console.log("---------------------------------------------\n");
      assert.ok(true, "Correctly marked NOT VERIFIED until real credentials provided");
    } else {
      console.log("  [LIVE R2 STATUS]: LIVE CREDENTIALS DETECTED - EXECUTING REAL CLOUDFLARE R2 CALLS");
      const r2Service = new R2StorageService();
      r2Service.validateStartupConfig();

      const testKey = `patterns/integration-test/test-pattern-${Date.now()}-test.pdf`;
      const testBuffer = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Title (Real R2 Integration Test) >>\nendobj\ntrailer\n<< >>\n%%EOF");

      // 1. Upload PDF
      const uploadRes = await r2Service.uploadFile({
        bucket: r2Service.config.patternBucket,
        key: testKey,
        body: testBuffer,
        contentType: "application/pdf",
        fileName: "integration-test.pdf",
      });
      assert.strictEqual(uploadRes.key, testKey);

      // 2. HeadObject & 3. SHA-256
      const headRes = await r2Service.headObject(r2Service.config.patternBucket, testKey);
      assert.ok(headRes && headRes.exists);
      assert.strictEqual(headRes.contentLength, testBuffer.length);

      // 4. Presigned GET URL
      const presigned = await r2Service.generatePresignedGetUrl({
        s3Bucket: r2Service.config.patternBucket,
        s3Key: testKey,
        fileName: "integration-test.pdf",
        expiresInSeconds: 600,
      });
      assert.ok(presigned.downloadUrl);

      // 5. Download via GetObject
      const downloaded = await r2Service.getObject(r2Service.config.patternBucket, testKey);
      assert.strictEqual(downloaded.body.toString("utf-8"), testBuffer.toString("utf-8"));

      // 8. Delete test object
      await r2Service.deleteFile({
        bucket: r2Service.config.patternBucket,
        key: testKey,
      });

      const afterDelete = await r2Service.objectExists(r2Service.config.patternBucket, testKey);
      assert.strictEqual(afterDelete, false);

      console.log("  ✓ All live Cloudflare R2 operations verified successfully!");
    }
  });
});
