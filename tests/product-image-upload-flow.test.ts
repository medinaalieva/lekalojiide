import test from "node:test";
import * as assert from "node:assert/strict";
import { Role } from "@prisma/client";
import {
  AddProductImageSchema,
  validateProductImageUrl,
} from "../src/modules/catalog/catalog.dto";
import { CatalogService } from "../src/modules/catalog/catalog.service";
import { StorageAdminController } from "../src/modules/storage/storage-admin.controller";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { BadRequestError, ServiceUnavailableError } from "../src/utils/errors";
import { signAccessToken } from "../src/utils/jwt";

const ADMIN_TOKEN = signAccessToken({
  sub: "00000000-0000-4000-8000-000000000099",
  email: "admin@test.local",
  role: Role.ADMIN,
  sessionId: "00000000-0000-4000-8000-000000000098",
});

const ADMIN_REQ: any = {
  headers: { authorization: `Bearer ${ADMIN_TOKEN}` },
};

const TINY_JPEG_BASE64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]).toString("base64");

test("1. URL Validation: allows valid Supabase HTTPS & /images/... paths, blocks unsafe & mock URLs", () => {
  const validUrls = [
    "https://susoqzykfmwivajdkvtb.storage.supabase.co/storage/v1/object/public/product-images/products/4c5b3689/cover.jpg",
    "https://cdn.lekalo-zhiide.kg/products/dress-aida.webp",
    "/images/products/palto-oversayz-cholpon-cover.jpg",
  ];
  for (const url of validUrls) {
    assert.equal(validateProductImageUrl(url).valid, true, `Expected valid: ${url}`);
    assert.equal(AddProductImageSchema.safeParse({ imageUrl: url }).success, true, `Schema expected valid: ${url}`);
  }

  const invalidUrls = [
    "",
    "javascript:alert(1)",
    "data:image/jpeg;base64,/9j/4AAQ",
    "ftp://files.example.com/photo.jpg",
    "http://insecure.example.com/photo.jpg",
    "https://localhost:4000/photo.jpg",
    "https://127.0.0.1/photo.jpg",
    "https://192.168.0.10/photo.jpg",
    "https://storage.lekalozhiide.local/mock-s3/public/product-images/photo.jpg",
    "//evil.example.com/photo.jpg",
    "/images/../etc/passwd.jpg",
    "/not-an-image-path",
  ];
  for (const url of invalidUrls) {
    assert.equal(validateProductImageUrl(url).valid, false, `Expected invalid: ${url}`);
    assert.equal(AddProductImageSchema.safeParse({ imageUrl: url }).success, false, `Schema expected invalid: ${url}`);
  }
});

test("2. Storage=mock in Preview & Production: rejects upload with HTTP 503 and never writes mock URL to DB", async () => {
  let dbCreated = false;
  const mockPrisma: any = {
    product: { findUnique: async () => ({ id: "11111111-1111-4111-8111-111111111111", title: "Test" }) },
    productImage: {
      updateMany: async () => { dbCreated = true; },
      create: async () => { dbCreated = true; },
    },
  };

  const controller = new StorageAdminController(new MockStorageService(), { client: mockPrisma } as any);

  const prevNodeEnv = process.env.NODE_ENV;
  const prevVercelEnv = process.env.VERCEL_ENV;
  try {
    for (const envCase of [
      { NODE_ENV: "production", VERCEL_ENV: "preview" },
      { NODE_ENV: "production", VERCEL_ENV: "production" },
      { NODE_ENV: "development", VERCEL_ENV: "preview" },
    ]) {
      process.env.NODE_ENV = envCase.NODE_ENV;
      process.env.VERCEL_ENV = envCase.VERCEL_ENV;

      await assert.rejects(
        () =>
          controller.uploadImage(
            {
              productId: "11111111-1111-4111-8111-111111111111",
              fileBase64: `data:image/jpeg;base64,${TINY_JPEG_BASE64}`,
              fileName: "dress.jpg",
              contentType: "image/jpeg",
              isCover: true,
            },
            ADMIN_REQ
          ),
        (err: any) =>
          err instanceof ServiceUnavailableError &&
          err.statusCode === 503 &&
          err.code === "STORAGE_NOT_CONFIGURED"
      );
    }

    // Even in local dev, storage.lekalozhiide.local must never be saved
    process.env.NODE_ENV = "development";
    delete process.env.VERCEL_ENV;
    await assert.rejects(
      () =>
        controller.uploadImage(
          {
            fileBase64: `data:image/jpeg;base64,${TINY_JPEG_BASE64}`,
            fileName: "dress.jpg",
            contentType: "image/jpeg",
          },
          ADMIN_REQ
        ),
      (err: any) => err instanceof ServiceUnavailableError && err.code === "INVALID_STORAGE_PUBLIC_URL"
    );

    assert.equal(dbCreated, false, "Mock storage upload must never write to product_images");
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevVercelEnv;
  }
});

test("3. Storage=S3: uploads multiple photos, selects cover, and fails cleanly on S3 outage without saving broken URL", async () => {
  const productId = "22222222-2222-4222-8222-222222222222";
  const storedImages: any[] = [];
  let shouldFailUpload = false;

  const s3Stub: any = {
    uploadFile: async (params: any) => {
      if (shouldFailUpload) {
        throw new Error("Supabase Storage 540 Paused");
      }
      const publicUrl = `https://susoqzykfmwivajdkvtb.storage.supabase.co/storage/v1/object/public/${params.bucket}/${params.key}`;
      return {
        bucket: params.bucket,
        key: params.key,
        publicUrl,
        fileSizeBytes: params.body.length,
        contentType: params.contentType,
        sha256Hash: "abc123",
      };
    },
    getPublicUrl: (bucket: string, key: string) =>
      `https://susoqzykfmwivajdkvtb.storage.supabase.co/storage/v1/object/public/${bucket}/${key}`,
  };

  const fakePrisma: any = {
    product: {
      findUnique: async ({ where }: any) =>
        where.id === productId ? { id: productId, title: "Новое платье «Айлин»" } : null,
    },
    productImage: {
      updateMany: async ({ where, data }: any) => {
        for (const img of storedImages) {
          if (img.productId === where.productId && (!where.isCover || img.isCover)) {
            Object.assign(img, data);
          }
        }
      },
      create: async ({ data }: any) => {
        const rec = { id: `img-${storedImages.length + 1}`, ...data, createdAt: new Date() };
        storedImages.push(rec);
        return rec;
      },
    },
  };

  const controller = new StorageAdminController(s3Stub, { client: fakePrisma } as any);

  // Upload photo #1 (cover)
  const r1 = await controller.uploadImage(
    {
      productId,
      fileBase64: `data:image/jpeg;base64,${TINY_JPEG_BASE64}`,
      fileName: "front.jpg",
      contentType: "image/jpeg",
      isCover: true,
      displayOrder: 0,
    },
    ADMIN_REQ
  );
  assert.equal(r1.success, true);
  assert.ok(r1.data.publicUrl.startsWith("https://susoqzykfmwivajdkvtb.storage.supabase.co/storage/v1/object/public/"));
  assert.equal(storedImages.length, 1);
  assert.equal(storedImages[0].isCover, true);

  // Upload photo #2 (gallery, non-cover)
  const r2 = await controller.uploadImage(
    {
      productId,
      fileBase64: `data:image/jpeg;base64,${TINY_JPEG_BASE64}`,
      fileName: "back.jpg",
      contentType: "image/jpeg",
      isCover: false,
      displayOrder: 1,
    },
    ADMIN_REQ
  );
  assert.equal(r2.success, true);
  assert.equal(storedImages.length, 2);
  assert.equal(storedImages[0].isCover, true);
  assert.equal(storedImages[1].isCover, false);

  // Upload photo #3 as new cover -> photo #1 becomes non-cover, none deleted
  const r3 = await controller.uploadImage(
    {
      productId,
      fileBase64: `data:image/jpeg;base64,${TINY_JPEG_BASE64}`,
      fileName: "detail.jpg",
      contentType: "image/jpeg",
      isCover: true,
      displayOrder: 2,
    },
    ADMIN_REQ
  );
  assert.equal(r3.success, true);
  assert.equal(storedImages.length, 3);
  assert.equal(storedImages[0].isCover, false);
  assert.equal(storedImages[1].isCover, false);
  assert.equal(storedImages[2].isCover, true);

  // Simulate S3 outage -> throws 503 and does NOT add any broken record
  shouldFailUpload = true;
  await assert.rejects(
    () =>
      controller.uploadImage(
        {
          productId,
          fileBase64: `data:image/jpeg;base64,${TINY_JPEG_BASE64}`,
          fileName: "broken.jpg",
          contentType: "image/jpeg",
          isCover: false,
        },
        ADMIN_REQ
      ),
    (err: any) => err instanceof ServiceUnavailableError && err.code === "STORAGE_UPLOAD_ERROR"
  );
  assert.equal(storedImages.length, 3, "Failed S3 upload must not create product_images row");
});

test("4. CatalogService.addProductImage: rejects unsafe URLs and preserves existing images when cover changes", async () => {
  const productId = "33333333-3333-4333-8333-333333333333";
  const storedImages: any[] = [];
  const fakePrisma: any = {
    product: {
      findUnique: async ({ where }: any) =>
        where.id === productId ? { id: productId, title: "Юбка «Асель»" } : null,
    },
    productImage: {
      updateMany: async ({ where, data }: any) => {
        for (const img of storedImages) {
          if (img.productId === where.productId && img.isCover) {
            Object.assign(img, data);
          }
        }
      },
      create: async ({ data }: any) => {
        const rec = { id: `img-${storedImages.length + 1}`, ...data };
        storedImages.push(rec);
        return rec;
      },
    },
  };

  const service = new CatalogService(undefined, fakePrisma);

  await assert.rejects(
    () =>
      service.addProductImage(productId, {
        imageUrl: "https://storage.lekalozhiide.local/mock-s3/public/fake.jpg",
        isCover: true,
        displayOrder: 0,
      }),
    (err: any) => err instanceof BadRequestError && err.code === "INVALID_IMAGE_URL"
  );
  await assert.rejects(
    () =>
      service.addProductImage(productId, {
        imageUrl: "javascript:alert(1)",
        isCover: true,
        displayOrder: 0,
      }),
    (err: any) => err instanceof BadRequestError && err.code === "INVALID_IMAGE_URL"
  );
  assert.equal(storedImages.length, 0);

  // Add valid cover + second photo
  await service.addProductImage(productId, {
    imageUrl: "https://susoqzykfmwivajdkvtb.storage.supabase.co/storage/v1/object/public/product-images/a.jpg",
    isCover: true,
    displayOrder: 0,
  });
  await service.addProductImage(productId, {
    imageUrl: "https://susoqzykfmwivajdkvtb.storage.supabase.co/storage/v1/object/public/product-images/b.jpg",
    isCover: false,
    displayOrder: 1,
  });

  assert.equal(storedImages.length, 2);
  assert.equal(storedImages[0].isCover, true);
  assert.equal(storedImages[1].isCover, false);
});
