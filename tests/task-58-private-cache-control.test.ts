import * as assert from "node:assert";
import { R2StorageService } from "../src/modules/storage/r2-storage.service";
import { S3StorageService } from "../src/modules/storage/s3-storage.service";

async function runTests() {
  let passed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}:`, err?.message || err);
      process.exitCode = 1;
    }
  }

  console.log("=== TASK 58: PRIVATE DOWNLOAD CACHE-CONTROL TESTS ===");

  await test("R2StorageService.generatePresignedGetUrl includes ResponseCacheControl='private, no-store, max-age=0'", async () => {
    const prevEndpoint = process.env.R2_ENDPOINT;
    const prevKey = process.env.R2_ACCESS_KEY_ID;
    const prevSecret = process.env.R2_SECRET_ACCESS_KEY;
    try {
      process.env.R2_ENDPOINT = "https://example.r2.cloudflarestorage.com";
      process.env.R2_ACCESS_KEY_ID = "local_test_key_id_1234";
      process.env.R2_SECRET_ACCESS_KEY = "local_test_secret_key_5678";

      const r2 = new R2StorageService();
      const res = await r2.generatePresignedGetUrl({
        s3Bucket: r2.config.patternBucket,
        s3Key: "patterns/prod-1/sku-1/file.pdf",
        fileName: "Lekalo_Zhiide_Cholpon_42_A4_v1.pdf",
        expiresInSeconds: 600,
      });

      const parsed = new URL(res.downloadUrl);
      const cacheControl = parsed.searchParams.get("response-cache-control");
      const disposition = parsed.searchParams.get("response-content-disposition");

      assert.strictEqual(cacheControl, "private, no-store, max-age=0");
      assert.ok(disposition && disposition.startsWith("attachment;"));
      assert.strictEqual(res.expiresInSeconds, 600);
      assert.strictEqual(r2.verifyPresignedUrl(res.downloadUrl).valid, true);
    } finally {
      if (prevEndpoint === undefined) delete process.env.R2_ENDPOINT;
      else process.env.R2_ENDPOINT = prevEndpoint;
      if (prevKey === undefined) delete process.env.R2_ACCESS_KEY_ID;
      else process.env.R2_ACCESS_KEY_ID = prevKey;
      if (prevSecret === undefined) delete process.env.R2_SECRET_ACCESS_KEY;
      else process.env.R2_SECRET_ACCESS_KEY = prevSecret;
    }
  });

  await test("S3StorageService.generatePresignedGetUrl includes ResponseCacheControl='private, no-store, max-age=0'", async () => {
    const prevKey = process.env.S3_ACCESS_KEY_ID;
    const prevSecret = process.env.S3_SECRET_ACCESS_KEY;
    try {
      process.env.S3_ACCESS_KEY_ID = "local_s3_key_1234";
      process.env.S3_SECRET_ACCESS_KEY = "local_s3_secret_5678";

      const s3 = new S3StorageService();
      const res = await s3.generatePresignedGetUrl({
        s3Bucket: "pattern-files",
        s3Key: "patterns/prod-1/sku-1/file.pdf",
        fileName: "Lekalo_Zhiide_Cholpon_42_A4_v1.pdf",
        expiresInSeconds: 600,
      });

      const parsed = new URL(res.downloadUrl);
      assert.strictEqual(parsed.searchParams.get("response-cache-control"), "private, no-store, max-age=0");
      assert.strictEqual(s3.verifyPresignedUrl(res.downloadUrl).valid, true);
    } finally {
      if (prevKey === undefined) delete process.env.S3_ACCESS_KEY_ID;
      else process.env.S3_ACCESS_KEY_ID = prevKey;
      if (prevSecret === undefined) delete process.env.S3_SECRET_ACCESS_KEY;
      else process.env.S3_SECRET_ACCESS_KEY = prevSecret;
    }
  });

  console.log(`\nTASK 58 Cache-Control tests finished: ${passed}/2 passed.`);
}

runTests();
