import * as assert from "node:assert";
import * as fs from "node:fs";
import * as path from "node:path";
import { getAllowedOrigins, isAllowedOrigin, getCorsOptions } from "../src/config/http.config";
import { resolveStorageService } from "../src/modules/storage/storage.module";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { S3StorageService } from "../src/modules/storage/s3-storage.service";
import { R2StorageService } from "../src/modules/storage/r2-storage.service";
import { validateR2Config } from "../src/config/r2.config";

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

  console.log("=== TASK 53: CORS, STORAGE_DRIVER & UPLOAD LIMIT HARDENING TESTS ===");

  // --- 1. CORS TESTS ---
  await test("CORS 1: Production rejects localhost and 127.0.0.1 (even if accidentally listed in ALLOWED_ORIGINS)", () => {
    const prodEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "production",
      ALLOWED_ORIGINS: "http://localhost:3001,http://127.0.0.1:3000,https://shop.example.kg",
    };
    assert.strictEqual(isAllowedOrigin("http://localhost:3000", prodEnv), false);
    assert.strictEqual(isAllowedOrigin("http://localhost:3001", prodEnv), false);
    assert.strictEqual(isAllowedOrigin("http://127.0.0.1:3000", prodEnv), false);
    assert.strictEqual(isAllowedOrigin("http://127.0.0.1:3001", prodEnv), false);
    const allowed = getAllowedOrigins(prodEnv);
    assert.strictEqual(allowed.some((o) => o.includes("localhost") || o.includes("127.0.0.1")), false);
  });

  await test("CORS 2: Production rejects unknown origin", () => {
    const prodEnv: NodeJS.ProcessEnv = { NODE_ENV: "production" };
    assert.strictEqual(isAllowedOrigin("https://evil.example.com", prodEnv), false);
    assert.strictEqual(isAllowedOrigin("https://lekalojiide.vercel.app.evil.com", prodEnv), false);
  });

  await test("CORS 3: Configured production origin is accepted", () => {
    const prodEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "production",
      ALLOWED_ORIGINS: "https://shop.example.kg",
    };
    assert.strictEqual(isAllowedOrigin("https://lekalojiide.vercel.app", prodEnv), true);
    assert.strictEqual(isAllowedOrigin("https://shop.example.kg", prodEnv), true);
  });

  await test("CORS 4: Development accepts localhost and 127.0.0.1", () => {
    const devEnv: NodeJS.ProcessEnv = { NODE_ENV: "development" };
    assert.strictEqual(isAllowedOrigin("http://localhost:3000", devEnv), true);
    assert.strictEqual(isAllowedOrigin("http://localhost:3001", devEnv), true);
    assert.strictEqual(isAllowedOrigin("http://127.0.0.1:3001", devEnv), true);
  });

  await test("CORS 5: Wildcard '*' is rejected while credentials=true is enforced", () => {
    const corsOpts = getCorsOptions();
    assert.strictEqual(corsOpts.credentials, true);
    const prodEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "production",
      ALLOWED_ORIGINS: "*,https://*.example.com,https://shop.example.kg",
    };
    assert.strictEqual(isAllowedOrigin("*", prodEnv), false);
    assert.strictEqual(getAllowedOrigins(prodEnv).some((o) => o.includes("*")), false);
  });

  // --- 2. STORAGE_DRIVER TESTS ---
  const mockStorage = new MockStorageService();
  const s3Storage = new S3StorageService();
  const r2Storage = new R2StorageService();

  await test("STORAGE 1: Production + missing storage config throws STORAGE_UNCONFIGURED_IN_PRODUCTION", () => {
    assert.throws(
      () => resolveStorageService(mockStorage, s3Storage, r2Storage, { NODE_ENV: "production" }),
      /STORAGE_UNCONFIGURED_IN_PRODUCTION/
    );
  });

  await test("STORAGE 2: Production + invalid driver ('vfs', 'local') throws STORAGE_DRIVER_INVALID", () => {
    assert.throws(
      () =>
        resolveStorageService(mockStorage, s3Storage, r2Storage, {
          NODE_ENV: "production",
          STORAGE_DRIVER: "vfs",
        }),
      /STORAGE_DRIVER_INVALID/
    );
    assert.throws(
      () =>
        resolveStorageService(mockStorage, s3Storage, r2Storage, {
          NODE_ENV: "production",
          STORAGE_DRIVER: "local",
        }),
      /STORAGE_DRIVER_INVALID/
    );
  });

  await test("STORAGE 3: Production + dev bucket is rejected by validateR2Config", () => {
    const res = validateR2Config({
      NODE_ENV: "production",
      R2_ENDPOINT: "https://example.r2.cloudflarestorage.com",
      R2_ACCESS_KEY_ID: "key-id",
      R2_SECRET_ACCESS_KEY: "secret-key",
      R2_PATTERN_BUCKET: "lekalojiide-pattern-files-dev",
      R2_IMAGES_BUCKET: "lekalojiide-product-images-dev",
      R2_PUBLIC_IMAGES_URL: "https://cdn.example.com",
    });
    assert.strictEqual(res.isValid, false);
    assert.ok(res.missingFields.some((f) => f.includes("R2_PATTERN_BUCKET")));
    assert.ok(res.missingFields.some((f) => f.includes("R2_IMAGES_BUCKET")));
  });

  await test("STORAGE 4: Development without credentials falls back to MockStorageService", () => {
    const svc = resolveStorageService(mockStorage, s3Storage, r2Storage, {
      NODE_ENV: "development",
    });
    assert.strictEqual(svc, mockStorage);
  });

  await test("STORAGE 5: Valid production R2 config passes validation and selects R2StorageService", () => {
    const validProdEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "production",
      STORAGE_DRIVER: "r2",
      R2_ENDPOINT: "https://example.r2.cloudflarestorage.com",
      R2_ACCESS_KEY_ID: "prod-key-id",
      R2_SECRET_ACCESS_KEY: "prod-secret-key",
      R2_PATTERN_BUCKET: "lekalojiide-pattern-files-prod",
      R2_IMAGES_BUCKET: "lekalojiide-product-images-prod",
      R2_PUBLIC_IMAGES_URL: "https://cdn.example.com",
    };
    const res = validateR2Config(validProdEnv);
    assert.strictEqual(res.isValid, true);
    assert.strictEqual(res.missingFields.length, 0);

    const fakeValidR2 = {
      validateStartupConfig: () => {
        const v = validateR2Config(validProdEnv);
        if (!v.isValid) throw new Error("R2_CONFIG_INVALID");
      },
    } as any;
    const svc = resolveStorageService(mockStorage, s3Storage, fakeValidR2, validProdEnv);
    assert.strictEqual(svc, fakeValidR2);
  });

  await test("STORAGE 6: vercel.json has no 'vfs'; Dockerfile & docker-entrypoint.sh do not default STORAGE_DRIVER to s3", () => {
    const root = path.resolve(__dirname, "..");
    const vercelJson = fs.readFileSync(path.join(root, "vercel.json"), "utf8");
    const dockerfile = fs.readFileSync(path.join(root, "Dockerfile"), "utf8");
    const entrypoint = fs.readFileSync(path.join(root, "docker-entrypoint.sh"), "utf8");

    assert.strictEqual(vercelJson.includes('"vfs"'), false, "vercel.json must not contain vfs");
    assert.strictEqual(/ENV\s+STORAGE_DRIVER=s3/i.test(dockerfile), false, "Dockerfile must not default STORAGE_DRIVER=s3");
    assert.strictEqual(/STORAGE_DRIVER:-s3/i.test(entrypoint), false, "docker-entrypoint.sh must not default STORAGE_DRIVER to s3");
  });

  // --- 3. UPLOAD BODY LIMIT MATH VERIFICATION ---
  await test("UPLOAD LIMIT: 35 MB raw chunk in Base64 JSON fits safely under 55 MB Fastify bodyLimit while supporting 150 MB batches", () => {
    const FASTIFY_BODY_LIMIT = 55 * 1024 * 1024;
    const MAX_CHUNK_RAW_BYTES = 35 * 1024 * 1024;
    const MAX_SINGLE_PDF = 30 * 1024 * 1024;
    const MAX_BATCH_TOTAL = 150 * 1024 * 1024;

    // Base64 overhead is 4/3 (~1.334) + JSON metadata (~1 KB/file)
    const maxChunkBase64Bytes = Math.ceil((MAX_CHUNK_RAW_BYTES * 4) / 3) + 50 * 1024;
    assert.ok(maxChunkBase64Bytes < FASTIFY_BODY_LIMIT, "35 MB raw chunk must fit strictly under 55 MB Fastify bodyLimit");
    assert.ok(MAX_SINGLE_PDF <= MAX_CHUNK_RAW_BYTES, "Single 30 MB PDF must fit inside one chunk");

    // Simulate 16 files x 9 MB = 144 MB (< 150 MB)
    const files = Array.from({ length: 16 }, () => 9 * 1024 * 1024);
    const total = files.reduce((a, b) => a + b, 0);
    assert.ok(total <= MAX_BATCH_TOTAL);

    const chunks: number[][] = [];
    let cur: number[] = [];
    let curBytes = 0;
    for (const sz of files) {
      if (cur.length > 0 && curBytes + sz > MAX_CHUNK_RAW_BYTES) {
        chunks.push(cur);
        cur = [];
        curBytes = 0;
      }
      cur.push(sz);
      curBytes += sz;
    }
    if (cur.length > 0) chunks.push(cur);

    assert.strictEqual(chunks.length, 6);
    for (const c of chunks) {
      const cRaw = c.reduce((a, b) => a + b, 0);
      const cBase64 = Math.ceil((cRaw * 4) / 3) + c.length * 1024;
      assert.ok(cBase64 < FASTIFY_BODY_LIMIT, `Chunk (${cBase64} bytes) must stay below 55 MB Fastify bodyLimit`);
    }
  });

  console.log(`\nTASK 53 hardening tests finished: ${passed}/12 passed.`);
}

runTests();
