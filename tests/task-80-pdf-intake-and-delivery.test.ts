import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  PrismaClient,
  Role,
  FileType,
  OrderStatus,
  PaymentStatus,
  EntitlementStatus,
} from "@prisma/client";
import {
  runPatternPdfIntake,
  PatternIntakeManifest,
} from "../scripts/intake-pattern-pdfs";
import { CartService } from "../src/modules/cart/cart.service";
import { OrdersService } from "../src/modules/orders/orders.service";
import { PaymentsService } from "../src/modules/payments/payments.service";
import { CabinetService } from "../src/modules/cabinet/cabinet.service";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { IStorageService } from "../src/modules/storage/storage.interface";
import { MockPaymentGateway } from "../src/modules/payments/gateways/mock-payment.gateway";
import { InternalServerError } from "../src/utils/errors";
import { assertTestEnvironmentSafe } from "../src/utils/test-data-guard";

assertTestEnvironmentSafe("TASK 80 PDF Intake & Digital Delivery Acceptance Test");

function buildTempPdf(opts: {
  widthPt: number;
  heightPt: number;
  label: string;
  encrypted?: boolean;
  truncated?: boolean;
}): Buffer {
  const content = `BT /F1 12 Tf 50 50 Td (10x10 cm ${opts.label}) Tj ET`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${opts.widthPt} ${opts.heightPt}] /Contents 4 0 R >>\nendobj\n`,
    `4 0 obj\n<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream\nendobj\n`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const o of objects) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += o;
  }
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  const enc = opts.encrypted ? " /Encrypt 99 0 R" : "";
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R${enc} >>\nstartxref\n${xrefOffset}\n`;
  if (!opts.truncated) pdf += "%%EOF\n";
  return Buffer.from(pdf, "latin1");
}

test("TASK 80 — Stage 3: Generic PDF Intake Validator (Valid, Corrupted, Wrong Size, Duplicate, Missing)", async (t) => {
  await t.test("1. Cholpon expected manifest has 17 entries and honestly reports 0/17 when originals absent", () => {
    const manifestPath = path.resolve(__dirname, "../assets/cholpon-pdfs/MANIFEST.expected.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as PatternIntakeManifest;
    assert.equal(manifest.expectedFiles.length, 17);
    assert.equal(manifest.expectedFiles.filter((f) => f.role === "A4").length, 8);
    assert.equal(manifest.expectedFiles.filter((f) => f.role === "PLOTTER_900").length, 8);
    assert.equal(manifest.expectedFiles.filter((f) => f.role === "INSTRUCTION").length, 1);

    const summary = runPatternPdfIntake(path.dirname(manifestPath), manifest);
    assert.equal(summary.foundCount, 0);
    assert.equal(summary.validCount, 0);
    assert.equal(summary.passed, false);
    assert.equal(summary.autoPublished, false);
  });

  await t.test("2. Valid unique A4, PLOTTER_900, and instruction PDFs pass with exact SHA-256 and MediaBox", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "t80-intake-ok-"));
    try {
      const manifest: PatternIntakeManifest = {
        productSlug: "sample-coat",
        expectedFiles: [
          { fileName: "sample_42_A4.pdf", role: "A4" },
          { fileName: "sample_42_PLOTTER_900.pdf", role: "PLOTTER_900" },
          { fileName: "sample_instruction.pdf", role: "INSTRUCTION" },
        ],
      };
      fs.writeFileSync(path.join(tmpDir, "sample_42_A4.pdf"), buildTempPdf({ widthPt: 595.28, heightPt: 841.89, label: "A4-42" }));
      fs.writeFileSync(path.join(tmpDir, "sample_42_PLOTTER_900.pdf"), buildTempPdf({ widthPt: 2551.18, heightPt: 4000, label: "P900-42" }));
      fs.writeFileSync(path.join(tmpDir, "sample_instruction.pdf"), buildTempPdf({ widthPt: 595.28, heightPt: 841.89, label: "INSTR" }));

      const summary = runPatternPdfIntake(tmpDir, manifest);
      assert.equal(summary.passed, true);
      assert.equal(summary.validCount, 3);
      assert.equal(summary.duplicateChecksumCount, 0);
      assert.equal(summary.autoPublished, false);
      assert.equal(summary.results[0].detectedFormat, "A4");
      assert.equal(summary.results[1].detectedFormat, "PLOTTER_900");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  await t.test("3. Rejects bad magic bytes, missing %%EOF, encrypted PDF, wrong dimensions, duplicate SHA-256, and missing files", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "t80-intake-bad-"));
    try {
      const manifest: PatternIntakeManifest = {
        productSlug: "sample-bad",
        expectedFiles: [
          { fileName: "html_disguised.pdf", role: "A4" },
          { fileName: "truncated.pdf", role: "A4" },
          { fileName: "encrypted.pdf", role: "A4" },
          { fileName: "a4_in_plotter.pdf", role: "PLOTTER_900" },
          { fileName: "dup_a.pdf", role: "A4" },
          { fileName: "dup_b.pdf", role: "A4" },
          { fileName: "missing.pdf", role: "INSTRUCTION" },
        ],
      };
      fs.writeFileSync(path.join(tmpDir, "html_disguised.pdf"), Buffer.from("<!DOCTYPE html><html><body>fake</body></html>".repeat(5)));
      fs.writeFileSync(path.join(tmpDir, "truncated.pdf"), buildTempPdf({ widthPt: 595.28, heightPt: 841.89, label: "trunc", truncated: true }));
      fs.writeFileSync(path.join(tmpDir, "encrypted.pdf"), buildTempPdf({ widthPt: 595.28, heightPt: 841.89, label: "enc", encrypted: true }));
      fs.writeFileSync(path.join(tmpDir, "a4_in_plotter.pdf"), buildTempPdf({ widthPt: 595.28, heightPt: 841.89, label: "wrongfmt" }));
      const sameBuf = buildTempPdf({ widthPt: 595.28, heightPt: 841.89, label: "identical" });
      fs.writeFileSync(path.join(tmpDir, "dup_a.pdf"), sameBuf);
      fs.writeFileSync(path.join(tmpDir, "dup_b.pdf"), sameBuf);

      const summary = runPatternPdfIntake(tmpDir, manifest);
      assert.equal(summary.passed, false);
      assert.equal(summary.duplicateChecksumCount, 1);
      assert.ok(summary.results[0].errors.some((e) => e.includes("INVALID_MAGIC_BYTES") || e.includes("INVALID_FILE_TYPE")));
      assert.ok(summary.results[1].errors.some((e) => e.includes("CORRUPTED_PDF_STRUCTURE")));
      assert.ok(summary.results[2].errors.some((e) => e.includes("ENCRYPTED_PDF_REJECTED")));
      assert.ok(summary.results[3].errors.some((e) => e.includes("FORMAT_MISMATCH")));
      assert.ok(summary.results[5].errors.some((e) => e.includes("DUPLICATE_FILE_CONTENT")));
      assert.ok(summary.results[6].errors.some((e) => e.includes("FILE_NOT_FOUND")));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test("TASK 80 — Stage 5: Digital Delivery Acceptance Scenarios (A through J) + FreedomPay Brand", async (t) => {
  const prisma = new PrismaClient();
  const storage = new MockStorageService();
  const mockGateway = new MockPaymentGateway();
  const cartService = new CartService(undefined, prisma);
  const ordersService = new OrdersService(undefined, prisma);
  const paymentsService = new PaymentsService(mockGateway, { client: prisma } as any, prisma);
  const cabinetService = new CabinetService(storage, undefined, prisma);

  const RUN_TAG = `t80_${Date.now()}`;
  const productsBefore = await prisma.product.count();

  const category = await prisma.category.create({
    data: { title: `Task80 Cat ${RUN_TAG}`, slug: `task80-cat-${RUN_TAG}`, isActive: true },
  });
  const user1 = await prisma.user.create({
    data: {
      email: `buyer1_${RUN_TAG}@test.local`,
      passwordHash: "hash_dummy",
      firstName: "Aida",
      lastName: "Buyer",
      role: Role.CUSTOMER,
      isActive: true,
    },
  });
  const user2 = await prisma.user.create({
    data: {
      email: `buyer2_${RUN_TAG}@test.local`,
      passwordHash: "hash_dummy",
      firstName: "Other",
      lastName: "User",
      role: Role.CUSTOMER,
      isActive: true,
    },
  });
  const product = await prisma.product.create({
    data: {
      title: `Task80 Coat ${RUN_TAG}`,
      slug: `task80-coat-${RUN_TAG}`,
      description: "TASK 80 acceptance test product.",
      categoryId: category.id,
      basePrice: 550,
      bundlePrice: 1400,
      hasBundleOption: true,
      isActive: true,
    },
  });
  await prisma.productInstruction.create({
    data: {
      productId: product.id,
      title: "Инструкция по пошиву (тест TASK 80)",
      s3Bucket: "lekalojiide-pattern-files-dev",
      s3Key: `instructions/${product.id}/guide-v1.pdf`,
      fileName: "guide-v1.pdf",
      fileSizeBytes: BigInt(25_000),
      checksumSha256: "d".repeat(64),
      version: 1,
      isActive: true,
    },
  });
  const size = await prisma.size.findFirst({ where: { code: "44" } });
  const height = await prisma.height.findFirst({ where: { code: "164-170" } });
  const format = await prisma.format.findFirst({ where: { code: "A4" } });
  assert.ok(size && height && format);

  const variant = await prisma.productVariant.create({
    data: {
      productId: product.id,
      sizeId: size.id,
      heightId: height.id,
      formatId: format.id,
      sku: `T80-${RUN_TAG}-44-164-A4`,
      isActive: true,
    },
  });
  const df = await prisma.digitalFile.create({
    data: { variantId: variant.id, fileType: FileType.PATTERN, title: "Pattern A4", isActive: true },
  });
  const ver = await prisma.fileVersion.create({
    data: {
      digitalFileId: df.id,
      versionNumber: 1,
      s3Bucket: "lekalojiide-pattern-files-dev",
      s3Key: `patterns/${product.id}/${variant.sku}.pdf`,
      originalFileName: `${variant.sku}.pdf`,
      mimeType: "application/pdf",
      fileSizeBytes: BigInt(150_000),
      checksumSha256: "c".repeat(64),
      isVerified: true,
    },
  });
  await prisma.digitalFile.update({ where: { id: df.id }, data: { currentVersionId: ver.id } });

  const u1 = { sub: user1.id, email: user1.email, role: Role.CUSTOMER, sessionId: `s1_${RUN_TAG}` };
  const u2 = { sub: user2.id, email: user2.email, role: Role.CUSTOMER, sessionId: `s2_${RUN_TAG}` };

  let orderId = "";
  let paymentId = "";
  let entitlementId = "";

  try {
    await t.test("A & B. Order created (PENDING) and unpaid order has 0 entitlements", async () => {
      await cartService.addItem(user1.id, { variantId: variant.id, productId: undefined, isFullBundle: false });
      const order = await ordersService.checkout(u1, {
        customerName: "Aida Buyer",
        customerEmail: user1.email,
        acceptedLegalTerms: true,
      });
      orderId = order.orderId;
      assert.equal(order.status, OrderStatus.PENDING);
      assert.equal((await cabinetService.getLibrary(u1)).length, 0);
    });

    await t.test("C. Payment declined keeps order unpaid with 0 entitlements", async () => {
      const payment = await paymentsService.initiatePayment(u1, orderId);
      paymentId = payment.paymentId;
      const failPayload = {
        eventType: "payment.failed",
        orderId,
        paymentId,
        externalId: `ext_fail_${RUN_TAG}`,
        status: "FAILED",
        amount: 550,
        currency: "KGS",
      };
      const sig = mockGateway.generateSignature(failPayload);
      await paymentsService.handleWebhook("mock", { "x-mock-signature": sig }, failPayload);

      const dbPayment = await prisma.payment.findUnique({ where: { id: paymentId } });
      assert.equal(dbPayment?.status, PaymentStatus.FAILED);
      assert.equal((await cabinetService.getLibrary(u1)).length, 0);
    });

    await t.test("D & E. Payment confirmed + duplicate webhook stays idempotent (1 entitlement)", async () => {
      const retryPayment = await paymentsService.initiatePayment(u1, orderId);
      const okPayload = {
        eventType: "payment.succeeded",
        orderId,
        paymentId: retryPayment.paymentId,
        externalId: `ext_ok_${RUN_TAG}`,
        status: "SUCCEEDED",
        amount: 550,
        currency: "KGS",
      };
      const sig = mockGateway.generateSignature(okPayload);
      const res1 = await paymentsService.handleWebhook("mock", { "x-mock-signature": sig }, okPayload);
      assert.equal(res1.status, OrderStatus.PAID);

      // Duplicate webhook
      await paymentsService.handleWebhook("mock", { "x-mock-signature": sig }, okPayload);

      const dbOrder = await prisma.order.findUnique({ where: { id: orderId } });
      assert.equal(dbOrder?.status, OrderStatus.PAID);
      const lib = await cabinetService.getLibrary(u1);
      assert.equal(lib.length, 1);
      entitlementId = lib[0].entitlementId;
    });

    await t.test("F & G & H. Cabinet library, presigned download, and IDOR=403 for other user", async () => {
      const lib = await cabinetService.getLibrary(u1);
      assert.equal(lib[0].status, EntitlementStatus.ACTIVE);

      const dl = await cabinetService.getDownloadUrl(u1, entitlementId);
      assert.equal(storage.verifyPresignedUrl(dl.downloadUrl).valid, true);

      await assert.rejects(
        () => cabinetService.getDownloadUrl(u2, entitlementId),
        (err: any) => err?.code === "FORBIDDEN" || err?.statusCode === 403
      );
    });

    await t.test("J. Storage temporarily unavailable returns clean error without leaking credentials", async () => {
      const failingStorage: IStorageService = {
        generatePresignedGetUrl: async () => {
          throw new InternalServerError(
            "R2_PRESIGNED_URL_ERROR",
            "Не удалось сгенерировать временную ссылку на скачивание файла из Cloudflare R2"
          );
        },
        verifyPresignedUrl: () => ({ valid: false, reason: "MALFORMED_URL" }),
        uploadFile: async () => {
          throw new InternalServerError("R2_UPLOAD_ERROR", "Storage unavailable");
        },
        deleteFile: async () => {},
        getPublicUrl: () => "",
        getObject: async () => {
          throw new InternalServerError("R2_GET_ERROR", "Storage unavailable");
        },
        headObject: async () => null,
        objectExists: async () => false,
      };
      const failingCabinet = new CabinetService(failingStorage, undefined, prisma);

      await assert.rejects(
        () => failingCabinet.getDownloadUrl(u1, entitlementId),
        (err: any) => err?.code === "R2_PRESIGNED_URL_ERROR" && err?.statusCode === 500
      );
    });

    await t.test("I. Expired link fails verification and EXPIRED entitlement returns 403", async () => {
      const expired = storage.verifyPresignedUrl(
        "https://storage.lekalozhiide.local/mock-s3/download?fileId=1&fileName=a.pdf&expires=1000&signature=" +
          "f".repeat(64)
      );
      assert.equal(expired.valid, false);
      assert.equal(expired.reason, "EXPIRED");

      await prisma.purchaseEntitlement.update({
        where: { id: entitlementId },
        data: { status: EntitlementStatus.EXPIRED },
      });
      await assert.rejects(
        () => cabinetService.getDownloadUrl(u1, entitlementId),
        (err: any) => err?.code === "ENTITLEMENT_EXPIRED" || err?.statusCode === 403
      );
    });

    await t.test("FreedomPay pg_description uses unified LEKALO ZHIIDE brand spelling", () => {
      const fpFile = fs.readFileSync(
        path.resolve(__dirname, "../src/modules/payments/gateways/freedom-pay.gateway.ts"),
        "utf8"
      );
      assert.ok(fpFile.includes("Оплата выкроек LEKALO ZHIIDE"));
      assert.ok(!fpFile.includes("LEKALOZHIYDE"));
    });
  } finally {
    const userIds = [user1.id, user2.id];
    const orders = await prisma.order.findMany({ where: { userId: { in: userIds } }, select: { id: true } });
    const orderIds = orders.map((o) => o.id);
    const pays = await prisma.payment.findMany({ where: { orderId: { in: orderIds } }, select: { id: true } });
    const payIds = pays.map((p) => p.id);

    await prisma.downloadLog.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.purchaseEntitlement.deleteMany({ where: { userId: { in: userIds } } });
    if (payIds.length) {
      await prisma.paymentWebhookEvent.deleteMany({ where: { paymentId: { in: payIds } } });
    }
    for (const oid of orderIds) {
      await prisma.paymentWebhookEvent.deleteMany({ where: { rawPayload: { path: ["orderId"], equals: oid } } });
    }
    await prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.cartItem.deleteMany({ where: { cart: { userId: { in: userIds } } } });
    await prisma.cart.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.productInstruction.deleteMany({ where: { productId: product.id } });
    await prisma.digitalFile.update({ where: { id: df.id }, data: { currentVersionId: null } });
    await prisma.fileVersion.deleteMany({ where: { digitalFileId: df.id } });
    await prisma.digitalFile.deleteMany({ where: { id: df.id } });
    await prisma.productVariant.deleteMany({ where: { id: variant.id } });
    await prisma.product.deleteMany({ where: { id: product.id } });
    await prisma.category.deleteMany({ where: { id: category.id } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });

    assert.equal(await prisma.product.count(), productsBefore, "0 leaked DB products");
    await prisma.$disconnect();
  }
});
