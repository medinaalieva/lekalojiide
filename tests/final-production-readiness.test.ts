import test from "node:test";
import * as assert from "node:assert/strict";
import { Role } from "@prisma/client";
import { ResendMailService } from "../src/modules/auth/mail.service";
import { StorageAdminController } from "../src/modules/storage/storage-admin.controller";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { ServiceUnavailableError } from "../src/utils/errors";
import { signAccessToken } from "../src/utils/jwt";

const ADMIN_TOKEN = signAccessToken({
  sub: "00000000-0000-4000-8000-000000000099",
  email: "admin-ready@test.local",
  role: Role.ADMIN,
  sessionId: "00000000-0000-4000-8000-000000000098",
});

const ADMIN_REQ: any = {
  headers: { authorization: `Bearer ${ADMIN_TOKEN}` },
};

test("1. ResendMailService: fails closed with HTTP 503 when RESEND_API_KEY is missing", async () => {
  const mail = new ResendMailService({ apiKey: "" });
  await assert.rejects(
    () => mail.sendPasswordResetEmail("buyer@example.com", "https://lekalojiide.vercel.app/reset-password?token=abc"),
    (err: any) =>
      err instanceof ServiceUnavailableError &&
      err.statusCode === 503 &&
      err.code === "MAIL_PROVIDER_UNCONFIGURED"
  );
});

test("2. ResendMailService: dispatches real Resend HTTP payloads for all transactional email templates", async () => {
  const sentRequests: Array<{ url: string; auth: string; body: any }> = [];
  const origFetch = globalThis.fetch;

  (globalThis as any).fetch = async (url: string, init: any) => {
    sentRequests.push({
      url,
      auth: init.headers?.Authorization,
      body: JSON.parse(init.body),
    });
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ id: "email_test_id" }),
    };
  };

  try {
    const mail = new ResendMailService({
      apiKey: "re_test_key_1234567890",
      fromAddress: "LEKALO ZHIIDE <no-reply@lekalo-zhiide.kg>",
    });

    await mail.sendRegistrationWelcomeEmail("buyer@example.com", "Медина");
    await mail.sendPasswordResetEmail("buyer@example.com", "https://lekalojiide.vercel.app/reset-password?token=tok");
    await mail.sendOrderCreatedEmail("buyer@example.com", "LZ-2026-0001", 450, [
      { title: "Платье Аида", size: "44", format: "A4" },
    ]);
    await mail.sendPaymentSuccessEmail("buyer@example.com", "LZ-2026-0001", "https://lekalojiide.vercel.app/cabinet/library");
    await mail.sendDigitalDeliveryEmail("buyer@example.com", "LZ-2026-0001", [
      { title: "Платье Аида", size: "44" },
    ]);
    await mail.sendPaymentFailedEmail("buyer@example.com", "LZ-2026-0001", "https://lekalojiide.vercel.app/cabinet");

    assert.equal(sentRequests.length, 6);
    for (const req of sentRequests) {
      assert.equal(req.url, "https://api.resend.com/emails");
      assert.equal(req.auth, "Bearer re_test_key_1234567890");
      assert.equal(req.body.from, "LEKALO ZHIIDE <no-reply@lekalo-zhiide.kg>");
      assert.deepEqual(req.body.to, ["buyer@example.com"]);
      assert.ok(req.body.subject && req.body.html && req.body.text);
    }
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("3. StorageAdminController: rejects MockStorageService with HTTP 503 in Preview/Production for PDF patterns and instructions", async () => {
  const controller = new StorageAdminController(new MockStorageService(), { client: {} } as any);
  const prevNodeEnv = process.env.NODE_ENV;
  const prevVercelEnv = process.env.VERCEL_ENV;

  try {
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "preview";

    await assert.rejects(
      () => controller.uploadPattern({}, ADMIN_REQ),
      (err: any) =>
        err instanceof ServiceUnavailableError &&
        err.statusCode === 503 &&
        err.code === "STORAGE_NOT_CONFIGURED"
    );

    await assert.rejects(
      () => controller.uploadPatternsBulk({}, ADMIN_REQ),
      (err: any) =>
        err instanceof ServiceUnavailableError &&
        err.statusCode === 503 &&
        err.code === "STORAGE_NOT_CONFIGURED"
    );

    await assert.rejects(
      () => controller.uploadInstruction({}, ADMIN_REQ),
      (err: any) =>
        err instanceof ServiceUnavailableError &&
        err.statusCode === 503 &&
        err.code === "STORAGE_NOT_CONFIGURED"
    );

    await assert.rejects(
      () => controller.uploadModel3D({}, ADMIN_REQ),
      (err: any) =>
        err instanceof ServiceUnavailableError &&
        err.statusCode === 503 &&
        err.code === "STORAGE_NOT_CONFIGURED"
    );

    await assert.rejects(
      () => controller.uploadTechnicalDrawing({}, ADMIN_REQ),
      (err: any) =>
        err instanceof ServiceUnavailableError &&
        err.statusCode === 503 &&
        err.code === "STORAGE_NOT_CONFIGURED"
    );
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevVercelEnv;
  }
});

test("4. StorageAdminController: uses S3 buckets when APP_STORAGE_DRIVER=s3 even if leftover R2 bucket vars exist", () => {
  const controller = new StorageAdminController(new MockStorageService(), { client: {} } as any);
  const snapshot: Record<string, string | undefined> = {
    APP_STORAGE_DRIVER: process.env.APP_STORAGE_DRIVER,
    STORAGE_DRIVER: process.env.STORAGE_DRIVER,
    S3_PUBLIC_BUCKET: process.env.S3_PUBLIC_BUCKET,
    S3_PRIVATE_BUCKET: process.env.S3_PRIVATE_BUCKET,
    R2_IMAGES_BUCKET: process.env.R2_IMAGES_BUCKET,
    R2_PATTERN_BUCKET: process.env.R2_PATTERN_BUCKET,
  };

  try {
    process.env.APP_STORAGE_DRIVER = "s3";
    delete process.env.STORAGE_DRIVER;
    process.env.S3_PUBLIC_BUCKET = "product-images";
    process.env.S3_PRIVATE_BUCKET = "pattern-files";
    process.env.R2_IMAGES_BUCKET = "lekalojiide-product-images-dev";
    process.env.R2_PATTERN_BUCKET = "lekalojiide-pattern-files-dev";

    assert.equal((controller as any).getImagesBucket(), "product-images");
    assert.equal((controller as any).getPatternBucket(), "pattern-files");
  } finally {
    for (const [key, value] of Object.entries(snapshot)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
