import { strict as assert } from "assert";
import {
  validateR2Config,
  maskSecret,
  ALLOWED_IMAGE_MIME_TYPES,
  R2_CORS_POLICY_PROD,
} from "../src/config/r2.config";
import { R2StorageService } from "../src/modules/storage/r2-storage.service";

async function main() {
  const tests: Array<{ name: string; fn: () => void | Promise<void> }> = [
    {
      name: "1. Production R2 validation rejects missing creds, -dev buckets, and missing CDN URL (fail-closed)",
      fn: () => {
        const resMissing = validateR2Config({ NODE_ENV: "production" } as any);
        assert.equal(resMissing.isValid, false);
        assert.ok(resMissing.missingFields.length >= 5);

        const resDevBucket = validateR2Config({
          NODE_ENV: "production",
          R2_ENDPOINT: "https://acc123.r2.cloudflarestorage.com",
          R2_ACCESS_KEY_ID: "ak_dummy",
          R2_SECRET_ACCESS_KEY: "sk_dummy",
          R2_PATTERN_BUCKET: "lekalojiide-pattern-files-dev",
          R2_IMAGES_BUCKET: "lekalojiide-product-images-prod",
          R2_PUBLIC_IMAGES_URL: "https://cdn.lekalozhiyde.kg",
        } as any);
        assert.equal(resDevBucket.isValid, false, "Production MUST reject -dev pattern bucket");

        const resValidProd = validateR2Config({
          NODE_ENV: "production",
          R2_ENDPOINT: "https://acc123.r2.cloudflarestorage.com",
          R2_ACCESS_KEY_ID: "ak_dummy",
          R2_SECRET_ACCESS_KEY: "sk_dummy",
          R2_PATTERN_BUCKET: "lekalojiide-pattern-files-prod",
          R2_IMAGES_BUCKET: "lekalojiide-product-images-prod",
          R2_PUBLIC_IMAGES_URL: "https://cdn.lekalozhiyde.kg",
        } as any);
        assert.equal(resValidProd.isValid, true);
      },
    },
    {
      name: "2. Private pattern bucket forbids public URL and forbids isPublic=true upload",
      fn: async () => {
        const r2 = new R2StorageService();
        assert.throws(
          () => r2.getPublicUrl(r2.config.patternBucket, "patterns/skirt-44.pdf"),
          /PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS|публичный доступ/i
        );

        await assert.rejects(
          () =>
            r2.uploadFile({
              bucket: r2.config.patternBucket,
              key: "patterns/skirt-44.pdf",
              body: Buffer.from("%PDF-1.4\ntest"),
              contentType: "application/pdf",
              isPublic: true,
            }),
          /PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS|isPublic=true/i
        );
      },
    },
    {
      name: "3. MIME-to-extension, forbidden extensions, SVG XSS removal & magic bytes enforcement",
      fn: async () => {
        assert.equal(ALLOWED_IMAGE_MIME_TYPES.includes("image/svg+xml"), false, "SVG must not be allowed in public CDN");
        const r2 = new R2StorageService();

        // Forbidden executable extension
        await assert.rejects(
          () =>
            r2.uploadFile({
              bucket: r2.config.imagesBucket,
              key: "evil/payload.sh",
              body: Buffer.from("#!/bin/sh\necho hi"),
              contentType: "text/plain",
            }),
          /FILE_TYPE_NOT_ALLOWED|запрещена/i
        );

        // Mismatched MIME type (.pdf with image/png)
        await assert.rejects(
          () =>
            r2.uploadFile({
              bucket: r2.config.patternBucket,
              key: "patterns/test.pdf",
              body: Buffer.from("%PDF-1.4\ntest"),
              contentType: "image/png",
            }),
          /INVALID_MIME_TYPE|MIME-тип/i
        );

        // Spoofed PDF magic bytes
        await assert.rejects(
          () =>
            r2.uploadFile({
              bucket: r2.config.patternBucket,
              key: "patterns/spoof.pdf",
              body: Buffer.from("NOT_A_REAL_PDF_BINARY"),
              contentType: "application/pdf",
            }),
          /INVALID_PDF_SIGNATURE|PDF/i
        );
      },
    },
    {
      name: "4. File size limits (10MB image / 30MB PDF / 50MB GLB), presigned verification, secret masking & PROD CORS",
      fn: async () => {
        const r2 = new R2StorageService();
        const oversizedImg = Buffer.alloc(R2StorageService.MAX_IMAGE_SIZE_BYTES + 16);
        oversizedImg[0] = 0x89; oversizedImg[1] = 0x50; oversizedImg[2] = 0x4e; oversizedImg[3] = 0x47;

        await assert.rejects(
          () =>
            r2.uploadFile({
              bucket: r2.config.imagesBucket,
              key: "products/huge.png",
              body: oversizedImg,
              contentType: "image/png",
            }),
          /FILE_SIZE_EXCEEDED|Превышен максимальный размер/i
        );

        assert.equal(r2.verifyPresignedUrl("https://example.com/no-sig").valid, false);
        assert.equal(
          r2.verifyPresignedUrl(
            "https://acc.r2.cloudflarestorage.com/b/k?X-Amz-Date=20200101T000000Z&X-Amz-Expires=600&X-Amz-Signature=" +
              "a".repeat(64)
          ).reason,
          "EXPIRED"
        );

        assert.equal(maskSecret("super_secret_r2_token_12345"), "supe...2345");
        assert.ok(R2_CORS_POLICY_PROD[0].AllowedOrigins.includes("https://lekalojiide.vercel.app"));
      },
    },
  ];

  let passed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`✅ PASS: ${t.name}`);
      passed++;
    } catch (err: any) {
      console.error(`❌ FAIL: ${t.name}`);
      console.error(err?.stack || err);
      process.exitCode = 1;
    }
  }
  console.log(`\nTask 27 Cloudflare R2 Suite: ${passed}/${tests.length} passed.`);
  if (passed !== tests.length) process.exit(1);
}

main();
