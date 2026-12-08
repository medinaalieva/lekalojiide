import * as fs from "node:fs";
import * as path from "node:path";
import * as assert from "node:assert/strict";
import { describe, it, after } from "node:test";
import { Role, OrderStatus, PaymentStatus, FileType, DifficultyLevel } from "@prisma/client";

// Load .env if not already loaded
const envPath = path.resolve(__dirname, "../.env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const idx = t.indexOf("=");
    if (idx !== -1) {
      const k = t.slice(0, idx).trim();
      const v = t.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

// Hard safety assertion: NEVER run against Production DB
const dbUrlStr = process.env.DATABASE_URL || "";
const dbPathname = dbUrlStr ? new URL(dbUrlStr).pathname : "";
if (dbPathname === "/neondb" || process.env.VERCEL_ENV === "production") {
  throw new Error("SAFETY ABORT: TASK 115 test must never run against Production neondb!");
}

import { PrismaClient } from "@prisma/client";
import { AuthService } from "../src/modules/auth/auth.service";
import { PasswordResetService } from "../src/modules/auth/password-reset.service";
import { ConsoleMailService } from "../src/modules/auth/mail.service";
import { CartService } from "../src/modules/cart/cart.service";
import { OrdersService } from "../src/modules/orders/orders.service";
import { PaymentsService } from "../src/modules/payments/payments.service";
import { MockPaymentGateway } from "../src/modules/payments/gateways/mock-payment.gateway";
import { OptimaBankGateway } from "../src/modules/payments/gateways/optima-bank.gateway";
import { CabinetService } from "../src/modules/cabinet/cabinet.service";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { AccessTokenPayload } from "../src/utils/jwt";

const prisma = new PrismaClient();
const runId = `t115_${Date.now()}`;

const createdIds: {
  userIds: string[];
  productIds: string[];
  categoryIds: string[];
  orderIds: string[];
} = {
  userIds: [],
  productIds: [],
  categoryIds: [],
  orderIds: [],
};

describe("TASK 115 — Full Store Flows (Registration, Cabinet, Admin, Orders, PDF, Email, Optima Guard)", () => {
  const mailService = new ConsoleMailService();
  const authService = new AuthService(prisma, undefined, mailService);
  const resetService = new PasswordResetService(prisma, authService, mailService);
  const cartService = new CartService(undefined, prisma);
  const ordersService = new OrdersService(undefined, prisma, mailService);
  const mockGateway = new MockPaymentGateway();
  const paymentsService = new PaymentsService(mockGateway, undefined, prisma, undefined, mailService);
  const storageService = new MockStorageService();
  const cabinetService = new CabinetService(storageService, undefined, prisma);

  let buyerId = "";
  let buyerEmail = `${runId}_buyer@test.local`;
  let otherUserId = "";
  let variantId = "";
  let instructionId = "";
  let orderId = "";
  let orderNumber = "";
  let entitlementId = "";

  after(async () => {
    try {
      for (const oid of createdIds.orderIds) {
        await prisma.paymentWebhookEvent.deleteMany({ where: { payment: { orderId: oid } } });
        await prisma.downloadLog.deleteMany({ where: { entitlement: { orderItem: { orderId: oid } } } });
        await prisma.purchaseEntitlement.deleteMany({ where: { orderItem: { orderId: oid } } });
        await prisma.payment.deleteMany({ where: { orderId: oid } });
        await prisma.orderItem.deleteMany({ where: { orderId: oid } });
        await prisma.order.deleteMany({ where: { id: oid } });
      }
      for (const pid of createdIds.productIds) {
        const variants = await prisma.productVariant.findMany({ where: { productId: pid }, select: { id: true } });
        const vIds = variants.map((v) => v.id);
        if (vIds.length > 0) {
          const dfs = await prisma.digitalFile.findMany({ where: { variantId: { in: vIds } }, select: { id: true } });
          const dfIds = dfs.map((d) => d.id);
          if (dfIds.length > 0) {
            await prisma.digitalFile.updateMany({ where: { id: { in: dfIds } }, data: { currentVersionId: null } });
            await prisma.fileVersion.deleteMany({ where: { digitalFileId: { in: dfIds } } });
            await prisma.digitalFile.deleteMany({ where: { id: { in: dfIds } } });
          }
          await prisma.productVariant.deleteMany({ where: { id: { in: vIds } } });
        }
        await prisma.productInstruction.deleteMany({ where: { productId: pid } });
        await prisma.product.deleteMany({ where: { id: pid } });
      }
      for (const cid of createdIds.categoryIds) {
        await prisma.category.deleteMany({ where: { id: cid } });
      }
      for (const uid of createdIds.userIds) {
        await prisma.user.deleteMany({ where: { id: uid } });
      }
    } catch (cleanupErr) {
      console.warn("Cleanup warning:", cleanupErr);
    } finally {
      await prisma.$disconnect();
    }
  });

  it("1. Registration creates user, session, and dispatches WELCOME email", async () => {
    const reg = await authService.register({
      email: buyerEmail,
      password: "Password123",
      firstName: "Айпери",
      lastName: "Тест",
      phone: "+996555111222",
    });

    assert.ok(reg.user.id);
    assert.ok(reg.accessToken);
    assert.equal(reg.user.email, buyerEmail);
    assert.equal(reg.user.role, Role.CUSTOMER);
    buyerId = reg.user.id;
    createdIds.userIds.push(buyerId);

    const welcomeEmails = mailService
      .getSentHistory()
      .filter((m) => m.template === "WELCOME" && m.to === buyerEmail);
    assert.equal(welcomeEmails.length, 1, "Expected 1 WELCOME email after registration");

    // Register second user for ownership isolation check
    const other = await authService.register({
      email: `${runId}_other@test.local`,
      password: "Password123",
      firstName: "Другой",
    });
    otherUserId = other.user.id;
    createdIds.userIds.push(otherUserId);
  });

  it("2. Personal Cabinet profile update persists firstName, lastName, phone without exposing passwordHash", async () => {
    const updated = await authService.updateProfile(buyerId, {
      firstName: "Медина",
      lastName: "Обновлённая",
      phone: "+996700999888",
    });

    assert.equal(updated.firstName, "Медина");
    assert.equal(updated.lastName, "Обновлённая");
    assert.equal(updated.phone, "+996700999888");
    assert.equal((updated as any).passwordHash, undefined);

    const fetched = await authService.getMe(buyerId);
    assert.equal(fetched.firstName, "Медина");
    assert.equal(fetched.phone, "+996700999888");
  });

  it("3. Checkout creates PENDING order, clears cart, and sends ORDER_CREATED email", async () => {
    // Ensure dictionaries exist
    const size = await prisma.size.findFirst({ where: { code: "44" } })
      || await prisma.size.create({ data: { code: "44", label: "44 RU", displayOrder: 1 } });
    const height = await prisma.height.findFirst({ where: { code: "164-170" } })
      || await prisma.height.create({ data: { code: "164-170", label: "164-170 см", displayOrder: 1 } });
    const format = await prisma.format.findFirst({ where: { code: "A4" } })
      || await prisma.format.create({ data: { code: "A4", label: "A4 (домашний принтер)", displayOrder: 1 } });

    const cat = await prisma.category.create({
      data: {
        title: `Тест категория ${runId}`,
        slug: `cat-${runId}`,
        isActive: true,
      },
    });
    createdIds.categoryIds.push(cat.id);

    const product = await prisma.product.create({
      data: {
        title: `Платье тест ${runId}`,
        slug: `prod-${runId}`,
        description: "Тестовая выкройка для TASK 115",
        basePrice: 650,
        difficultyLevel: DifficultyLevel.INTERMEDIATE,
        categoryId: cat.id,
        isActive: true,
      },
    });
    createdIds.productIds.push(product.id);

    const instr = await prisma.productInstruction.create({
      data: {
        productId: product.id,
        title: "Инструкция по пошиву",
        fileName: "guide.pdf",
        s3Bucket: "lekalo-patterns",
        s3Key: `instructions/${product.id}/guide.pdf`,
        fileSizeBytes: BigInt(102400),
        checksumSha256: "a".repeat(64),
        version: 1,
        isActive: true,
      },
    });
    instructionId = instr.id;

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        sizeId: size.id,
        heightId: height.id,
        formatId: format.id,
        sku: `SKU-${runId}`,
        isActive: true,
      },
    });
    variantId = variant.id;

    const df = await prisma.digitalFile.create({
      data: {
        variantId: variant.id,
        title: "Выкройка PDF A4",
        fileType: FileType.PATTERN,
        isActive: true,
      },
    });
    const fv = await prisma.fileVersion.create({
      data: {
        digitalFileId: df.id,
        versionNumber: 1,
        originalFileName: "pattern-v1.pdf",
        s3Bucket: "lekalo-patterns",
        s3Key: `patterns/${product.id}/${variant.id}/v1.pdf`,
        fileSizeBytes: BigInt(204800),
        checksumSha256: "b".repeat(64),
        isVerified: true,
      },
    });
    await prisma.digitalFile.update({
      where: { id: df.id },
      data: { currentVersionId: fv.id },
    });

    const buyerPayload: AccessTokenPayload = {
      sub: buyerId,
      email: buyerEmail,
      role: Role.CUSTOMER,
      sessionId: "test-session",
    };

    await cartService.addItem(buyerId, { variantId, productId: undefined, isFullBundle: false });
    const orderRes = await ordersService.checkout(buyerPayload, {
      customerName: "Медина Обновлённая",
      customerEmail: buyerEmail,
      customerPhone: "+996700999888",
      acceptedLegalTerms: true,
    });

    assert.ok(orderRes.orderId);
    assert.equal(orderRes.status, OrderStatus.PENDING);
    assert.equal(orderRes.totalAmount, 650);
    orderId = orderRes.orderId;
    orderNumber = orderRes.orderNumber;
    createdIds.orderIds.push(orderId);

    const orderEmails = mailService
      .getSentHistory()
      .filter((m) => m.template === "ORDER_CREATED" && m.to === buyerEmail);
    assert.equal(orderEmails.length, 1, "Expected 1 ORDER_CREATED email");
  });

  it("4. Verified Payment Webhook marks order PAID, grants entitlement, sends PAYMENT_SUCCESS + DIGITAL_DELIVERY emails once (idempotent)", async () => {
    const buyerPayload: AccessTokenPayload = {
      sub: buyerId,
      email: buyerEmail,
      role: Role.CUSTOMER,
      sessionId: "test-session",
    };

    const payment = await paymentsService.initiatePayment(buyerPayload, orderId);
    assert.ok(payment.paymentId);
    assert.ok(payment.idempotencyKey);

    const webhookPayload = {
      orderId,
      orderNumber,
      paymentId: payment.paymentId,
      externalId: `ext_${runId}`,
      idempotencyKey: payment.idempotencyKey,
      amount: 650,
      currency: "KGS",
      status: PaymentStatus.SUCCEEDED,
      timestamp: new Date().toISOString(),
    };
    const sig = mockGateway.generateSignature(webhookPayload);

    const res1 = await paymentsService.handleWebhook("mock", { "x-signature": sig }, webhookPayload);
    assert.equal(res1.status, OrderStatus.PAID);

    // Replay same webhook -> idempotent, must NOT send duplicate emails
    const res2 = await paymentsService.handleWebhook("mock", { "x-signature": sig }, webhookPayload);
    assert.equal((res2 as any).idempotent, true);

    const successEmails = mailService
      .getSentHistory()
      .filter((m) => m.template === "PAYMENT_SUCCESS" && m.to === buyerEmail);
    const deliveryEmails = mailService
      .getSentHistory()
      .filter((m) => m.template === "DIGITAL_DELIVERY" && m.to === buyerEmail);

    assert.equal(successEmails.length, 1, "Expected exactly 1 PAYMENT_SUCCESS email");
    assert.equal(deliveryEmails.length, 1, "Expected exactly 1 DIGITAL_DELIVERY email");
  });

  it("5. Cabinet PDF Library & Secure Presigned Download + Instruction + Ownership Enforcement", async () => {
    const buyerPayload: AccessTokenPayload = {
      sub: buyerId,
      email: buyerEmail,
      role: Role.CUSTOMER,
      sessionId: "test-session",
    };
    const otherPayload: AccessTokenPayload = {
      sub: otherUserId,
      email: `${runId}_other@test.local`,
      role: Role.CUSTOMER,
      sessionId: "other-session",
    };

    const library = await cabinetService.getLibrary(buyerPayload);
    assert.equal(library.length, 1);
    assert.equal(library[0].variantId, variantId);
    assert.equal(library[0].instructionId, instructionId);
    entitlementId = library[0].entitlementId;

    // Buyer downloads pattern PDF
    const dl = await cabinetService.getDownloadUrl(buyerPayload, entitlementId, undefined, {
      ip: "127.0.0.1",
      userAgent: "Task115Test",
    });
    assert.ok(dl.downloadUrl.includes("signature="));
    assert.ok(dl.fileName.endsWith(".pdf"));

    // Buyer downloads sewing instruction PDF
    const instrDl = await cabinetService.getInstructionDownloadUrl(buyerPayload, instructionId);
    assert.ok(instrDl.downloadUrl.includes("signature="));
    assert.ok(instrDl.fileName.endsWith(".pdf"));

    // DownloadLog & downloadCount verified
    const entRecord = await prisma.purchaseEntitlement.findUnique({ where: { id: entitlementId } });
    assert.equal(entRecord?.downloadCount, 1);

    // Other user MUST be blocked (403 FORBIDDEN)
    await assert.rejects(
      () => cabinetService.getDownloadUrl(otherPayload, entitlementId),
      (err: any) => err?.code === "FORBIDDEN" || err?.statusCode === 403
    );
  });

  it("6. Admin Orders search (by email & orderNumber), Order Detail (with payments & snapshots), and Webhook Events", async () => {
    const byEmail = await ordersService.getAdminOrders({
      page: 1,
      limit: 20,
      email: buyerEmail,
    });
    assert.equal(byEmail.items.length, 1);
    assert.equal(byEmail.items[0].orderNumber, orderNumber);
    assert.equal(byEmail.meta.totalItems, 1);

    const byOrderNumber = await ordersService.getAdminOrders({
      page: 1,
      limit: 20,
      search: orderNumber,
    });
    assert.equal(byOrderNumber.items.length, 1);
    assert.equal(byOrderNumber.items[0].id, orderId);

    const detail = await ordersService.getAdminOrderById(orderId);
    assert.equal(detail.userId, buyerId);
    assert.equal(detail.items.length, 1);
    assert.equal(detail.items[0].priceAtPurchase, 650);
    assert.ok(detail.items[0].productSnapshot?.title);
    assert.ok(Array.isArray(detail.payments));
    assert.equal(detail.payments!.length, 1);
    assert.equal(detail.payments![0].status, PaymentStatus.SUCCEEDED);

    const webhooks = await paymentsService.getAdminWebhookEvents({ page: 1, limit: 20, gateway: "mock" });
    assert.ok(webhooks.items.length >= 1);
    assert.ok(webhooks.meta.totalItems >= 1);
  });

  it("7. Password Reset flow creates token in DB, sends PASSWORD_RESET email, and resets password", async () => {
    await resetService.requestReset({ email: buyerEmail }, "127.0.0.1");
    const resetUrl = mailService.getLastResetUrl(buyerEmail);
    assert.ok(resetUrl && resetUrl.includes("token="), "Expected password reset link");

    const token = new URL(resetUrl).searchParams.get("token")!;
    await resetService.resetPassword({ token, newPassword: "NewPassword456" }, "127.0.0.1");

    const loginRes = await authService.login({ email: buyerEmail, password: "NewPassword456" });
    assert.equal(loginRes.user.id, buyerId);
  });

  it("8. Optima Bank gateway remains strictly fail-closed in production until official API spec & Sandbox", () => {
    const optima = new OptimaBankGateway({
      NODE_ENV: "production",
      PAYMENT_GATEWAY: "OPTIMA_BANK",
    } as any);
    assert.throws(
      () => optima.validateStartupConfig({ NODE_ENV: "production" } as any),
      /OPTIMA_BANK/
    );
  });
});
