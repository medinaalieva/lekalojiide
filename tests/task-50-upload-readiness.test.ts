import * as assert from "node:assert";
import { validatePdfBuffer, validatePatternFormatMatch } from "../src/utils/pdf-validator";
import { validateR2Config, getR2Config } from "../src/config/r2.config";
import { R2StorageService } from "../src/modules/storage/r2-storage.service";
import { StorageAdminController } from "../src/modules/storage/storage-admin.controller";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { signAccessToken } from "../src/utils/jwt";
import { Role, FileType } from "@prisma/client";

function buildValidPdfBuffer(widthPt: number, heightPt: number, extraText = ""): Buffer {
  const objs: string[] = [];
  objs.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  objs.push(`2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n`);
  objs.push(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] /Contents 4 0 R >>\nendobj\n`
  );
  const streamData = `BT /F1 12 Tf 50 50 Td (10x10 cm test square ${extraText} ${"X".repeat(1200)}) Tj ET`;
  objs.push(
    `4 0 obj\n<< /Length ${streamData.length} >>\nstream\n${streamData}\nendstream\nendobj\n`
  );

  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(body, "latin1"));
    body += obj;
  }
  const xrefOffset = Buffer.byteLength(body, "latin1");
  body += `xref\n0 ${objs.length + 1}\n`;
  body += `0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    body += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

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

  console.log("=== TASK 50 REGRESSION TESTS: UPLOAD, PDF, R2, RBAC ===");

  // 1. PDF validation: single-page A4 rejected in PLOTTER_900 slot (Fix #4)
  await test("PDF format guard rejects 1-page A4 inside PLOTTER_900 slot", () => {
    const a4Buf = buildValidPdfBuffer(595.28, 841.89);
    const info = validatePdfBuffer(a4Buf);
    assert.strictEqual(info.detectedFormat, "A4");
    assert.strictEqual(info.pageCount, 1);

    const checkPlotter = validatePatternFormatMatch("PLOTTER_900", info);
    assert.strictEqual(checkPlotter.matches, false, "1-page A4 must NOT pass PLOTTER_900 slot");

    const checkA4 = validatePatternFormatMatch("A4", info);
    assert.strictEqual(checkA4.matches, true, "A4 must pass A4 slot");
  });

  // 2. PDF validation: PLOTTER_900 rejected in A4 slot, accepted in PLOTTER_900 slot
  await test("PDF format guard rejects PLOTTER_900 inside A4 slot and accepts in PLOTTER_900", () => {
    const plotterBuf = buildValidPdfBuffer(2551, 3400);
    const info = validatePdfBuffer(plotterBuf);
    assert.strictEqual(info.detectedFormat, "PLOTTER_900");

    assert.strictEqual(validatePatternFormatMatch("A4", info).matches, false);
    assert.strictEqual(validatePatternFormatMatch("PLOTTER_900", info).matches, true);
  });

  // 3. PDF validation: encrypted, corrupted, polyglot rejected
  await test("PDF validator rejects encrypted (/Encrypt), truncated (no %%EOF), and HTML polyglot", () => {
    const encrypted = Buffer.from(buildValidPdfBuffer(595, 842).toString("latin1").replace("/Root 1 0 R", "/Root 1 0 R /Encrypt 5 0 R"), "latin1");
    assert.throws(() => validatePdfBuffer(encrypted), /ENCRYPTED_PDF_REJECTED|зашифрован/i);

    const truncated = buildValidPdfBuffer(595, 842).subarray(0, 200);
    assert.throws(() => validatePdfBuffer(truncated), /%%EOF|поврежден/i);

    const htmlFake = Buffer.from("<!DOCTYPE html><html><body>fake pdf</body></html>" + " ".repeat(200));
    assert.throws(() => validatePdfBuffer(htmlFake), /HTML|веб-документ/i);
  });

  // 4. R2 config validation & private bucket safety
  await test("R2 config rejects -dev buckets in NODE_ENV=production and blocks public access to pattern bucket", async () => {
    const prodCheck = validateR2Config({
      NODE_ENV: "production",
      R2_ENDPOINT: "https://example.r2.cloudflarestorage.com",
      R2_ACCESS_KEY_ID: "test-key",
      R2_SECRET_ACCESS_KEY: "test-secret",
      R2_PATTERN_BUCKET: "lekalojiide-pattern-files-dev",
      R2_IMAGES_BUCKET: "lekalojiide-product-images-dev",
      R2_PUBLIC_IMAGES_URL: "https://cdn.example.com",
    });
    assert.strictEqual(prodCheck.isValid, false);
    assert.ok(prodCheck.missingFields.some((f) => f.includes("R2_PATTERN_BUCKET")));

    const r2 = new R2StorageService();
    assert.throws(
      () => r2.getPublicUrl(r2.config.patternBucket, "patterns/secret.pdf"),
      /PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS|строго запрещен/i
    );
    await assert.rejects(
      () =>
        r2.uploadFile({
          bucket: r2.config.patternBucket,
          key: "patterns/secret.pdf",
          body: buildValidPdfBuffer(595, 842),
          contentType: "application/pdf",
          isPublic: true,
        }),
      /PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS|строго запрещена/i
    );
  });

  // 5. Bucket fallback alignment when STORAGE_DRIVER=r2 (Fix #1)
  await test("StorageAdminController.getPatternBucket aligns with getR2Config() when STORAGE_DRIVER=r2", () => {
    const prevDriver = process.env.STORAGE_DRIVER;
    const prevBucket = process.env.R2_PATTERN_BUCKET;
    try {
      process.env.STORAGE_DRIVER = "r2";
      delete process.env.R2_PATTERN_BUCKET;
      const ctrl = new StorageAdminController(new MockStorageService(), { client: {} } as any);
      const resolved = (ctrl as any).getPatternBucket();
      assert.strictEqual(resolved, getR2Config().patternBucket);
    } finally {
      if (prevDriver === undefined) delete process.env.STORAGE_DRIVER;
      else process.env.STORAGE_DRIVER = prevDriver;
      if (prevBucket === undefined) delete process.env.R2_PATTERN_BUCKET;
      else process.env.R2_PATTERN_BUCKET = prevBucket;
    }
  });

  // 6. RBAC: CUSTOMER cannot access StorageAdminController endpoints
  await test("StorageAdminController blocks CUSTOMER role with ForbiddenError", async () => {
    const ctrl = new StorageAdminController(new MockStorageService(), { client: {} } as any);
    const customerToken = signAccessToken({
      sub: "00000000-0000-4000-8000-000000000001",
      email: "buyer@example.com",
      role: Role.CUSTOMER,
      sessionId: "sess-customer-1",
    });
    const fakeReq = { headers: { authorization: `Bearer ${customerToken}` } } as any;
    await assert.rejects(
      () => ctrl.getProductStorageDetails("eea36d83-a7b8-4466-a855-699b7455aeae", fakeReq),
      /FORBIDDEN|доступ|прав/i
    );
  });

  // 7. Case-insensitive bulk upload + unverified readiness matrix accuracy (Fixes #2 & #3)
  await test("uploadPatternsBulk matches canonical filename case-insensitively and getProductStorageDetails marks unverified as NOT ready", async () => {
    const productId = "eea36d83-a7b8-4466-a855-699b7455aeae";
    const variantId = "6a400ade-75ce-4bd5-a738-7832b39bb161";
    const mockStorage = new MockStorageService();
    let createdVersion: any = null;
    let createdDigitalFile: any = null;

    const variantStub = {
      id: variantId,
      productId,
      sku: "CHOLPON-42-164-170-A4",
      isActive: true,
      priceOverride: null,
      sizeId: "s42",
      heightId: "h164",
      size: { id: "s42", code: "42", label: "42", displayOrder: 1 },
      height: { id: "h164", code: "164-170", label: "164-170", displayOrder: 1 },
      format: { id: "fa4", code: "A4", label: "A4", displayOrder: 1 },
      digitalFiles: [] as any[],
    };

    const productStub = {
      id: productId,
      title: "Пальто оверсайз «Чолпон»",
      slug: "palto-oversayz-cholpon",
      isActive: true,
      readinessStatus: "NO_FILES",
      category: { id: "cat1", title: "Жакеты и пальто", slug: "zhakety" },
      images: [],
      instructions: [],
      models3d: [],
      technicalDrawings: [],
      variants: [variantStub],
    };

    const mockPrisma: any = {
      product: {
        findUnique: async () => productStub,
        update: async () => productStub,
      },
      digitalFile: {
        create: async ({ data }: any) => {
          createdDigitalFile = { id: "df-1", ...data, versions: [], currentVersion: null };
          variantStub.digitalFiles = [createdDigitalFile];
          return createdDigitalFile;
        },
        update: async ({ data }: any) => {
          if (createdDigitalFile) {
            createdDigitalFile.currentVersionId = data.currentVersionId;
            createdDigitalFile.currentVersion = createdVersion;
          }
          return createdDigitalFile;
        },
      },
      fileVersion: {
        create: async ({ data }: any) => {
          createdVersion = { id: "fv-1", ...data, createdAt: new Date() };
          if (createdDigitalFile) {
            createdDigitalFile.versions = [createdVersion];
          }
          return createdVersion;
        },
      },
    };

    const ctrl = new StorageAdminController(mockStorage, { client: mockPrisma } as any);
    const adminToken = signAccessToken({
      sub: "00000000-0000-4000-8000-000000000099",
      email: "admin@lekalozhiide.kg",
      role: Role.ADMIN,
      sessionId: "sess-admin-1",
    });
    const adminReq = { headers: { authorization: `Bearer ${adminToken}` } } as any;

    // Lowercase "-a4.pdf" (case-insensitive check)
    const a4Base64 = buildValidPdfBuffer(595.28, 841.89).toString("base64");
    const bulkRes = await ctrl.uploadPatternsBulk(
      {
        productId,
        items: [
          {
            fileName: "palto-oversayz-cholpon-42-164-170-a4.pdf",
            fileBase64: a4Base64,
          },
        ],
      },
      adminReq
    );

    assert.strictEqual(bulkRes.data.successful, 1, "Case-insensitive canonical filename must succeed in bulk upload");
    assert.strictEqual(createdVersion.isVerified, false, "Newly uploaded file must default to isVerified=false");

    // Now inspect getProductStorageDetails: file is uploaded (hasFile=true), but unverified -> preparedVariants MUST be 0!
    const details = await ctrl.getProductStorageDetails(productId, adminReq);
    assert.strictEqual(details.data.readiness.preparedVariants, 0, "Unverified PDF must NOT count as preparedVariant");
    assert.strictEqual(details.data.readiness.missingVariants, 1);
    const cell = details.data.readiness.matrix[0].sizes[0];
    assert.strictEqual(cell.a4.hasFile, true);
    assert.strictEqual(cell.a4.isVerified, false);
    assert.strictEqual(cell.a4.isReady, false);
    assert.strictEqual(cell.a4.reason, "UNVERIFIED_PATTERN_FILE");
    assert.strictEqual(cell.isComplete, false);
  });

  console.log(`\nTASK 50 regression tests finished: ${passed}/7 passed.`);
}

runTests();
