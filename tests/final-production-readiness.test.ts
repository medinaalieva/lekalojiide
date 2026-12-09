import test from "node:test";
import * as assert from "node:assert/strict";
import { Role } from "@prisma/client";
import { ResendMailService } from "../src/modules/auth/mail.service";
import { StorageAdminController } from "../src/modules/storage/storage-admin.controller";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { CatalogService } from "../src/modules/catalog/catalog.service";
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

test("5. CatalogService.getProducts: excludes test/E2E ghost products in public production listing to match detail 404 guard", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const rows = [
    {
      id: "00000000-0000-4000-8000-000000000001",
      title: "Платье миди «Аида» с запахом",
      slug: "plate-midi-aida-s-zapakhom",
      shortDescription: "Платье",
      basePrice: 450,
      discountPrice: null,
      discountFrom: null,
      discountUntil: null,
      bundlePrice: 1200,
      hasBundleOption: true,
      isActive: true,
      isNew: false,
      isBestseller: true,
      isPopular: true,
      technicalDrawingUrl: null,
      videoUrl: null,
      difficultyLevel: "MEDIUM",
      category: { id: "cat-1", title: "Платья", slug: "platya" },
      images: [{ id: "img-1", imageUrl: "https://susoqzykfmwivajdkvtb.storage.supabase.co/storage/v1/object/public/product-images/aida.jpg", isCover: true, displayOrder: 0 }],
      variants: [{ size: { code: "44", label: "44", displayOrder: 2 } }],
      createdAt: new Date("2026-12-01T00:00:00Z"),
    },
    {
      id: "00000000-0000-4000-8000-000000000002",
      title: "T524_966295 Выкройка Тест",
      slug: "t524_966295-dress",
      shortDescription: "Тест",
      basePrice: 100,
      discountPrice: null,
      discountFrom: null,
      discountUntil: null,
      bundlePrice: null,
      hasBundleOption: false,
      isActive: true,
      isNew: false,
      isBestseller: false,
      isPopular: false,
      technicalDrawingUrl: null,
      videoUrl: null,
      difficultyLevel: "EASY",
      category: { id: "cat-1", title: "Платья", slug: "platya" },
      images: [],
      variants: [],
      createdAt: new Date("2026-12-01T00:00:00Z"),
    },
  ];

  const extractExcludedIds = (where: any): Set<string> => {
    const excluded = new Set<string>();
    const andList = Array.isArray(where?.AND) ? where.AND : where?.AND ? [where.AND] : [];
    for (const cond of andList) {
      if (Array.isArray(cond?.id?.notIn)) {
        for (const id of cond.id.notIn) excluded.add(id);
      }
    }
    return excluded;
  };

  const fakePrisma: any = {
    product: {
      findMany: async ({ where }: any) => {
        const excluded = extractExcludedIds(where);
        return rows.filter((r) => !excluded.has(r.id));
      },
      count: async ({ where }: any) => {
        const excluded = extractExcludedIds(where);
        return rows.filter((r) => !excluded.has(r.id)).length;
      },
    },
  };

  try {
    process.env.NODE_ENV = "production";
    const service = new CatalogService(undefined, fakePrisma);

    const publicRes = await service.getProducts({ page: 1, limit: 12, sort: "newest" }, true);
    assert.equal(publicRes.meta.totalItems, 1);
    assert.equal(publicRes.items.length, 1);
    assert.equal(publicRes.items[0].slug, "plate-midi-aida-s-zapakhom");

    // Admin listing (isPublic = false) must still see all rows for audit/cleanup
    const adminRes = await service.getProducts({ page: 1, limit: 12, sort: "newest" }, false);
    assert.equal(adminRes.meta.totalItems, 2);
    assert.equal(adminRes.items.length, 2);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  }
});

test("6. CatalogService.getProducts: resolves legacy category slug aliases (platya -> plate, bluzy -> bluzki-i-rubashki)", async () => {
  const capturedWhere: any[] = [];
  const fakePrisma: any = {
    category: {
      findUnique: async () => null,
      findMany: async ({ where }: any) => {
        const slugs: string[] = where?.slug?.in || [];
        if (slugs.includes("plate")) {
          return [{ id: "cat-plate-id", children: [{ id: "cat-plate-child" }] }];
        }
        if (slugs.includes("bluzki-i-rubashki")) {
          return [{ id: "cat-bluzki-id", children: [] }];
        }
        return [];
      },
      findFirst: async () => null,
    },
    product: {
      count: async ({ where }: any) => {
        capturedWhere.push(where);
        return 0;
      },
      findMany: async () => [],
    },
  };

  const service = new CatalogService(undefined, fakePrisma);
  await service.getProducts({ page: 1, limit: 12, sort: "newest", categorySlug: "platya" }, false);
  await service.getProducts({ page: 1, limit: 12, sort: "newest", categorySlug: "bluzy" }, false);

  assert.deepEqual(capturedWhere[0]?.categoryId?.in, ["cat-plate-id", "cat-plate-child"]);
  assert.deepEqual(capturedWhere[1]?.categoryId?.in, ["cat-bluzki-id"]);
});
