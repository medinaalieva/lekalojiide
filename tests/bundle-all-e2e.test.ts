import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient, Role, FileType, OrderStatus, PaymentStatus } from "@prisma/client";
import { CartService } from "../src/modules/cart/cart.service";
import { OrdersService } from "../src/modules/orders/orders.service";
import { PaymentsService } from "../src/modules/payments/payments.service";
import { CabinetService } from "../src/modules/cabinet/cabinet.service";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";

const prisma = new PrismaClient();
const storage = new MockStorageService();
const cartService = new CartService(undefined, prisma);
const ordersService = new OrdersService(undefined, prisma);
const paymentsService = new PaymentsService(undefined, { client: prisma } as any);
const cabinetService = new CabinetService(storage, undefined, prisma);

const RUN_TAG = `t48_${Date.now()}`;

test("TASK 48 — Bundle ALL (16 variants, 1400 KGS) Full E2E & Security Suite", async (t) => {
  // Setup isolated test data (cleaned up strictly in finally; never touches existing products/orders)
  const category = await prisma.category.create({
    data: {
      title: `Task48 Cat ${RUN_TAG}`,
      slug: `task48-cat-${RUN_TAG}`,
      isActive: true,
    },
  });

  const user1 = await prisma.user.create({
    data: {
      email: `buyer1_${RUN_TAG}@test.local`,
      passwordHash: "hash_dummy_not_used",
      firstName: "Aiperi",
      lastName: "Bundle",
      role: Role.CUSTOMER,
      isActive: true,
    },
  });

  const user2 = await prisma.user.create({
    data: {
      email: `buyer2_${RUN_TAG}@test.local`,
      passwordHash: "hash_dummy_not_used",
      firstName: "Other",
      lastName: "User",
      role: Role.CUSTOMER,
      isActive: true,
    },
  });

  const product = await prisma.product.create({
    data: {
      title: `Пальто Тест Комплект ${RUN_TAG}`,
      slug: `palto-bundle-${RUN_TAG}`,
      description: "Тестовая модель для проверки полного комплекта ALL (16 вариантов).",
      categoryId: category.id,
      basePrice: 550,
      bundlePrice: 1400,
      hasBundleOption: true,
      isActive: true,
    },
  });

  // TASK 51: Обязательная валидная инструкция по пошиву для прохождения Purchase Guard
  await prisma.productInstruction.create({
    data: {
      productId: product.id,
      title: "Инструкция по пошиву пальто",
      s3Bucket: "lekalojiide-pattern-files-dev",
      s3Key: `instructions/${product.id}/guide-v1.pdf`,
      fileName: "guide-v1.pdf",
      fileSizeBytes: BigInt(25000),
      checksumSha256: "a".repeat(64),
      version: 1,
      isActive: true,
    },
  });

  // Load 4 sizes (42, 44, 46, 48), 2 heights (164-170, 170-176), 2 formats (A4, PLOTTER_900)
  const sizes = await prisma.size.findMany({ where: { code: { in: ["42", "44", "46", "48"] } } });
  const heights = await prisma.height.findMany({ where: { code: { in: ["164-170", "170-176"] } } });
  const formats = await prisma.format.findMany({ where: { code: { in: ["A4", "PLOTTER_900"] } } });

  assert.equal(sizes.length, 4, "Need 4 sizes (42,44,46,48)");
  assert.equal(heights.length, 2, "Need 2 heights (164-170,170-176)");
  assert.equal(formats.length, 2, "Need 2 formats (A4,PLOTTER_900)");

  const createdVariants: any[] = [];
  const createdDigitalFiles: any[] = [];

  for (const s of sizes) {
    for (const h of heights) {
      for (const f of formats) {
        const v = await prisma.productVariant.create({
          data: {
            productId: product.id,
            sizeId: s.id,
            heightId: h.id,
            formatId: f.id,
            sku: `T48-${RUN_TAG}-${s.code}-${h.code}-${f.code}`,
            isActive: true,
          },
        });
        createdVariants.push({ ...v, sizeCode: s.code, heightCode: h.code, formatCode: f.code });
      }
    }
  }
  assert.equal(createdVariants.length, 16, "Must create exactly 16 variants");

  // Attach verified production-sized PDFs to 15 of 16 variants first (leaving 1 blocked!)
  for (let i = 0; i < 15; i++) {
    const v = createdVariants[i];
    const df = await prisma.digitalFile.create({
      data: {
        variantId: v.id,
        fileType: FileType.PATTERN,
        title: `Pattern ${v.sku}`,
        isActive: true,
      },
    });
    const ver = await prisma.fileVersion.create({
      data: {
        digitalFileId: df.id,
        versionNumber: 1,
        s3Bucket: "pattern-files",
        s3Key: `patterns/${product.id}/${v.sku}_v1.pdf`,
        originalFileName: `${v.sku}.pdf`,
        mimeType: "application/pdf",
        fileSizeBytes: BigInt(150_000),
        checksumSha256: "a".repeat(64),
        isVerified: true,
      },
    });
    await prisma.digitalFile.update({
      where: { id: df.id },
      data: { currentVersionId: ver.id },
    });
    createdDigitalFiles.push(df);
  }

  const user1Payload = { sub: user1.id, email: user1.email, role: Role.CUSTOMER, sessionId: `s1_${RUN_TAG}` };
  const user2Payload = { sub: user2.id, email: user2.email, role: Role.CUSTOMER, sessionId: `s2_${RUN_TAG}` };

  try {
    await t.test("4. Недоступность комплекта при 1 заблокированном варианте (15/16 готовы)", async () => {
      await assert.rejects(
        () => cartService.addItem(user1.id, { variantId: undefined, productId: product.id, isFullBundle: true }),
        (err: any) => err?.code === "PATTERN_FILE_NOT_READY"
      );
    });

    // Now make the 16th variant ready too!
    const v16 = createdVariants[15];
    const df16 = await prisma.digitalFile.create({
      data: {
        variantId: v16.id,
        fileType: FileType.PATTERN,
        title: `Pattern ${v16.sku}`,
        isActive: true,
      },
    });
    const ver16 = await prisma.fileVersion.create({
      data: {
        digitalFileId: df16.id,
        versionNumber: 1,
        s3Bucket: "pattern-files",
        s3Key: `patterns/${product.id}/${v16.sku}_v1.pdf`,
        originalFileName: `${v16.sku}.pdf`,
        mimeType: "application/pdf",
        fileSizeBytes: BigInt(150_000),
        checksumSha256: "b".repeat(64),
        isVerified: true,
      },
    });
    await prisma.digitalFile.update({
      where: { id: df16.id },
      data: { currentVersionId: ver16.id },
    });
    createdDigitalFiles.push(df16);

    let bundleCartItemId = "";

    await t.test("1, 2, 3. Покупка полного комплекта: цена 1400 KGS, все 16 вариантов, без фиктивного ProductVariant", async () => {
      const cart = await cartService.addItem(user1.id, { variantId: undefined, productId: product.id, isFullBundle: true });
      assert.equal(cart.items.length, 1);
      assert.equal(cart.totalAmount, 1400);
      const item = cart.items[0];
      bundleCartItemId = item.id;
      assert.equal(item.variantId, null);
      assert.equal(item.productId, product.id);
      assert.equal(item.isFullBundle, true);
      assert.equal(item.price, 1400);
      assert.equal(item.bundleVariantsCount, 16);
      assert.equal(item.isAvailable, true);
    });

    await t.test("12. Повторное добавление одинакового комплекта отклоняется (409)", async () => {
      await assert.rejects(
        () => cartService.addItem(user1.id, { variantId: undefined, productId: product.id, isFullBundle: true }),
        (err: any) => err?.code === "VARIANT_ALREADY_IN_CART" || err?.statusCode === 409
      );
    });

    await t.test("11. Удаление комплекта из корзины работает корректно", async () => {
      const cartAfterRemove = await cartService.removeItem(user1.id, bundleCartItemId);
      assert.equal(cartAfterRemove.items.length, 0);
      assert.equal(cartAfterRemove.totalAmount, 0);
    });

    // Re-add bundle and checkout
    let bundleOrderId = "";
    let bundlePaymentIdempotency = "";

    await t.test("6. Оформление заказа фиксирует 1400 KGS и не выдаёт прав до оплаты (0 entitlements)", async () => {
      await cartService.addItem(user1.id, { variantId: undefined, productId: product.id, isFullBundle: true });
      const order = await ordersService.checkout(user1Payload, {
        customerName: "Aiperi Bundle",
        customerEmail: user1.email,
      });
      bundleOrderId = order.orderId;
      assert.equal(order.totalAmount, 1400);
      assert.equal(order.status, OrderStatus.PENDING);

      const libBeforePay = await cabinetService.getLibrary(user1Payload);
      assert.equal(libBeforePay.length, 0, "Must have 0 entitlements before payment");
    });

    await t.test("5 & 7. Успешная оплата выдаёт ровно 16 прав, повторный callback идемпотентен (без дублей)", async () => {
      const payment = await paymentsService.initiatePayment(user1Payload, bundleOrderId);
      bundlePaymentIdempotency = payment.idempotencyKey;

      await paymentsService.simulatePaymentResult(user1Payload, bundleOrderId, "SUCCEEDED");

      const libAfterPay = await cabinetService.getLibrary(user1Payload);
      assert.equal(libAfterPay.length, 16, "Must grant exactly 16 entitlements (8 A4 + 8 PLOTTER_900)");
      assert.equal(libAfterPay.filter((i) => i.format === "A4").length, 8);
      assert.equal(libAfterPay.filter((i) => i.format === "PLOTTER_900").length, 8);
      assert.ok(libAfterPay.every((i) => i.isFullBundle === true));
      assert.ok(libAfterPay.every((i) => i.bundleLabel === "Комплект ALL — все размеры и ростовки"));

      // Simulate duplicate callback / webhook
      await paymentsService.simulatePaymentResult(user1Payload, bundleOrderId, "SUCCEEDED");
      const libAfterDuplicate = await cabinetService.getLibrary(user1Payload);
      assert.equal(libAfterDuplicate.length, 16, "Duplicate callback must remain idempotent (still 16)");
    });

    await t.test("8. IDOR защита: второй пользователь не видит и не может скачать чужие файлы (403)", async () => {
      const libUser2 = await cabinetService.getLibrary(user2Payload);
      assert.equal(libUser2.length, 0);

      const libUser1 = await cabinetService.getLibrary(user1Payload);
      const targetEntitlementId = libUser1[0].entitlementId;

      // Owner can download
      const dlOwner = await cabinetService.getDownloadUrl(user1Payload, targetEntitlementId);
      assert.ok(dlOwner.downloadUrl.length > 10);

      // Other user blocked with 403
      await assert.rejects(
        () => cabinetService.getDownloadUrl(user2Payload, targetEntitlementId),
        (err: any) => err?.code === "FORBIDDEN" || err?.statusCode === 403
      );
    });

    await t.test("9. Отдельная покупка одного размера (550 KGS) работает и выдаёт ровно 1 право", async () => {
      const singleVar = createdVariants[0];
      const cart2 = await cartService.addItem(user2.id, { variantId: singleVar.id, productId: undefined, isFullBundle: false });
      assert.equal(cart2.totalAmount, 550);
      assert.equal(cart2.items[0].isFullBundle, false);

      const singleOrder = await ordersService.checkout(user2Payload, {
        customerName: "Other User",
        customerEmail: user2.email,
      });
      assert.equal(singleOrder.totalAmount, 550);

      await paymentsService.initiatePayment(user2Payload, singleOrder.orderId);
      await paymentsService.simulatePaymentResult(user2Payload, singleOrder.orderId, "SUCCEEDED");

      const libUser2After = await cabinetService.getLibrary(user2Payload);
      assert.equal(libUser2After.length, 1);
      assert.equal(libUser2After[0].variantId, singleVar.id);
      assert.equal(libUser2After[0].isFullBundle, false);
    });

    await t.test("10. Старые заказы (legacy OrderItem с variantId != null, isFullBundle: false) корректно читаются", async () => {
      const ordersU2 = await ordersService.getUserOrders(user2.id);
      assert.ok(ordersU2.length >= 1);
      assert.equal(ordersU2[0].items[0].variantId, createdVariants[0].id);
      const ordersU1 = await ordersService.getUserOrders(user1.id);
      assert.ok(ordersU1.length >= 1);
      assert.equal(ordersU1[0].items[0].variantId, null);
    });

    await t.test("13 (TASK 49). Отменённый заказ (CANCELLED) не получает права при SUCCEEDED callback", async () => {
      await cartService.addItem(user2.id, { variantId: undefined, productId: product.id, isFullBundle: true });
      const cancelledOrder = await ordersService.checkout(user2Payload, {
        customerName: "Cancelled User",
        customerEmail: user2.email,
      });
      await paymentsService.initiatePayment(user2Payload, cancelledOrder.orderId);
      await prisma.order.update({
        where: { id: cancelledOrder.orderId },
        data: { status: OrderStatus.CANCELLED },
      });

      await paymentsService.simulatePaymentResult(user2Payload, cancelledOrder.orderId, "SUCCEEDED");
      const orderAfter = await prisma.order.findUnique({ where: { id: cancelledOrder.orderId } });
      assert.equal(orderAfter?.status, OrderStatus.CANCELLED, "Cancelled order must remain CANCELLED");

      const libAfterCancel = await cabinetService.getLibrary(user2Payload);
      assert.equal(libAfterCancel.length, 1, "Cancelled bundle order must NOT grant 16 entitlements (only prior 1 single-size entitlement remains)");
    });
  } finally {
    // Strictly clean up ONLY temporary Task 48 test records
    const userIds = [user1.id, user2.id];
    await prisma.downloadLog.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
    await prisma.purchaseEntitlement.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
    const testOrders = await prisma.order.findMany({ where: { userId: { in: userIds } }, select: { id: true } });
    const testOrderIds = testOrders.map((o) => o.id);
    if (testOrderIds.length > 0) {
      await prisma.payment.deleteMany({ where: { orderId: { in: testOrderIds } } }).catch(() => {});
      await prisma.orderItem.deleteMany({ where: { orderId: { in: testOrderIds } } }).catch(() => {});
      await prisma.order.deleteMany({ where: { id: { in: testOrderIds } } }).catch(() => {});
    }
    await prisma.cart.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
    const dfIds = createdDigitalFiles.map((d) => d.id);
    if (dfIds.length > 0) {
      await prisma.digitalFile.updateMany({ where: { id: { in: dfIds } }, data: { currentVersionId: null } }).catch(() => {});
      await prisma.fileVersion.deleteMany({ where: { digitalFileId: { in: dfIds } } }).catch(() => {});
      await prisma.digitalFile.deleteMany({ where: { id: { in: dfIds } } }).catch(() => {});
    }
    await prisma.productVariant.deleteMany({ where: { productId: product.id } }).catch(() => {});
    await prisma.product.delete({ where: { id: product.id } }).catch(() => {});
    await prisma.category.delete({ where: { id: category.id } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
    await prisma.$disconnect();
  }
});
