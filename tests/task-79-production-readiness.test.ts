import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { isProductAllowedInPublicCatalog } from "../src/modules/catalog/catalog.service";
import { R2StorageService } from "../src/modules/storage/r2-storage.service";
import {
  ConsoleMailService,
  ResendMailService,
  createMailService,
} from "../src/modules/auth/mail.service";

test("TASK 79 — Production Catalog Safety, R2 Private PDF Guard, Resend Mail & Privacy Mobile Typography", async (t) => {
  await t.test("1. isProductAllowedInPublicCatalog blocks inactive, E2E fixtures, and test products in production", () => {
    assert.equal(
      isProductAllowedInPublicCatalog(
        { isActive: false, slug: "palto-oversayz-cholpon", title: "Пальто оверсайз Чолпон" },
        { NODE_ENV: "production" }
      ),
      false
    );

    assert.equal(
      isProductAllowedInPublicCatalog(
        { isActive: true, slug: "test-coat-e2e-123", title: "E2E Product" },
        { NODE_ENV: "development" }
      ),
      false
    );

    assert.equal(
      isProductAllowedInPublicCatalog(
        { isActive: true, slug: "custom-demo-slug", title: "Тест модель FreedomPay" },
        { NODE_ENV: "production" }
      ),
      false
    );

    assert.equal(
      isProductAllowedInPublicCatalog(
        { isActive: true, slug: "palto-oversayz-cholpon", title: "Пальто оверсайз «Чолпон»" },
        { NODE_ENV: "production" }
      ),
      true
    );
  });

  await t.test("2. R2StorageService.getPublicUrl forbids private patternBucket AND any .pdf key on any bucket", () => {
    const r2 = new R2StorageService();

    assert.throws(
      () => r2.getPublicUrl(r2.config.patternBucket, "patterns/cholpon/42_A4.pdf"),
      (err: any) => err?.code === "PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS" && err?.statusCode === 403
    );

    assert.throws(
      () => r2.getPublicUrl(r2.config.imagesBucket, "accidental/secret-pattern.PDF"),
      (err: any) => err?.code === "PUBLIC_ACCESS_FORBIDDEN_FOR_PDF" && err?.statusCode === 403
    );

    const okUrl = r2.getPublicUrl(r2.config.imagesBucket, "products/cholpon/cover.jpg");
    assert.ok(okUrl.includes("products/cholpon/cover.jpg"));
  });

  await t.test("3. R2StorageService clamps presigned TTL to [60..900]s and fails closed when unconfigured", async () => {
    const prevEnv = {
      R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
      R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
      R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
      R2_ENDPOINT: process.env.R2_ENDPOINT,
      R2_BUCKET_PATTERNS: process.env.R2_BUCKET_PATTERNS,
      R2_BUCKET_IMAGES: process.env.R2_BUCKET_IMAGES,
    };

    try {
      delete process.env.R2_ACCESS_KEY_ID;
      delete process.env.R2_SECRET_ACCESS_KEY;
      const unconfigured = new R2StorageService();
      await assert.rejects(
        () =>
          unconfigured.generatePresignedGetUrl({
            s3Bucket: "private-patterns",
            s3Key: "patterns/x.pdf",
            fileName: "x.pdf",
          }),
        (err: any) => err?.code === "R2_CONFIG_INVALID"
      );

      process.env.R2_ACCOUNT_ID = "acc-79";
      process.env.R2_ACCESS_KEY_ID = "key-79";
      process.env.R2_SECRET_ACCESS_KEY = "super-secret-79";
      process.env.R2_ENDPOINT = "https://acc-79.r2.cloudflarestorage.com";
      process.env.R2_BUCKET_PATTERNS = "private-patterns";
      process.env.R2_BUCKET_IMAGES = "public-images";

      const configured = new R2StorageService();
      const shortRes = await configured.generatePresignedGetUrl({
        s3Bucket: "private-patterns",
        s3Key: "patterns/x.pdf",
        fileName: "x.pdf",
        expiresInSeconds: 5,
      });
      assert.equal(shortRes.expiresInSeconds, 60);

      const longRes = await configured.generatePresignedGetUrl({
        s3Bucket: "private-patterns",
        s3Key: "patterns/x.pdf",
        fileName: "x.pdf",
        expiresInSeconds: 99999,
      });
      assert.equal(longRes.expiresInSeconds, 900);
      assert.ok(!longRes.downloadUrl.includes("super-secret-79"));
    } finally {
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  await t.test("4. Mail service uses unified LEKALO ZHIIDE branding and fails closed in production without RESEND_API_KEY", async () => {
    const mailFile = fs.readFileSync(
      path.resolve(__dirname, "../src/modules/auth/mail.service.ts"),
      "utf8"
    );
    assert.ok(!mailFile.includes("LEKALOZHIYDE"), "Legacy LEKALOZHIYDE brand typo must not exist in mail.service.ts");

    const consoleMail = new ConsoleMailService();
    await consoleMail.sendOrderCreatedEmail("buyer@test.local", "LZ-1001", 1400, [
      { title: "Пальто Чолпон", size: "ALL", format: "A4+PLOTTER_900" },
    ]);
    await consoleMail.sendPaymentSuccessEmail("buyer@test.local", "LZ-1001", "https://example.com/cabinet");
    const history = consoleMail.getSentHistory();
    assert.equal(history.length, 2);
    assert.ok(history.every((h) => h.subject.includes("LEKALO ZHIIDE")));

    const prevNodeEnv = process.env.NODE_ENV;
    const prevKey = process.env.RESEND_API_KEY;
    try {
      process.env.NODE_ENV = "production";
      delete process.env.RESEND_API_KEY;
      const prodMail = createMailService();
      assert.ok(prodMail instanceof ResendMailService);
      await assert.rejects(
        () => prodMail.sendPaymentSuccessEmail("buyer@test.local", "LZ-1001", "https://example.com/cabinet"),
        (err: any) => err?.code === "MAIL_PROVIDER_UNCONFIGURED" && err?.statusCode === 503
      );
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevKey;
    }
  });

  await t.test("5. Privacy page heading includes break-words for small mobile screens", () => {
    const privacyFile = fs.readFileSync(
      path.resolve(__dirname, "../frontend/src/app/privacy/page.tsx"),
      "utf8"
    );
    assert.ok(privacyFile.includes("break-words"), "Privacy page h1 must include break-words");
  });
});
