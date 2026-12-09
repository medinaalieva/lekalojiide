import test from "node:test";
import * as assert from "node:assert/strict";
import { Role } from "@prisma/client";
import { ForbiddenException } from "@nestjs/common";
import { AppExceptionFilter } from "../src/common/filters/app-exception.filter";
import { UsersAdminController } from "../src/modules/auth/users-admin.controller";
import { StatsAdminController } from "../src/modules/auth/stats-admin.controller";
import { OrdersAdminController } from "../src/modules/orders/orders-admin.controller";
import { CatalogAdminController } from "../src/modules/catalog/catalog-admin.controller";
import { StorageAdminController } from "../src/modules/storage/storage-admin.controller";
import { ConstructorController } from "../src/modules/constructor/constructor.controller";
import { OrdersService } from "../src/modules/orders/orders.service";
import { CabinetService } from "../src/modules/cabinet/cabinet.service";
import { MeasurementsService } from "../src/modules/measurements/measurements.service";
import { CartService } from "../src/modules/cart/cart.service";
import { AuthService } from "../src/modules/auth/auth.service";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { signAccessToken, AccessTokenPayload } from "../src/utils/jwt";
import { ForbiddenError, NotFoundError, UnauthorizedError } from "../src/utils/errors";

const CUSTOMER_A: AccessTokenPayload = {
  sub: "00000000-0000-4000-8000-0000000000a1",
  email: "audit-a@test.local",
  role: Role.CUSTOMER,
  sessionId: "00000000-0000-4000-8000-0000000000a2",
};

const CUSTOMER_B: AccessTokenPayload = {
  sub: "00000000-0000-4000-8000-0000000000b1",
  email: "audit-b@test.local",
  role: Role.CUSTOMER,
  sessionId: "00000000-0000-4000-8000-0000000000b2",
};

const CUSTOMER_A_TOKEN = signAccessToken(CUSTOMER_A);
const CUSTOMER_REQ: any = {
  headers: { authorization: `Bearer ${CUSTOMER_A_TOKEN}` },
  query: {},
};
const GUEST_REQ: any = {
  headers: {},
  query: {},
};

test("1. AppExceptionFilter: masks raw 500 Prisma/SQL internal errors in production while preserving AppError", () => {
  const filter = new AppExceptionFilter();
  const prevNodeEnv = process.env.NODE_ENV;
  let capturedStatus = 0;
  let capturedBody: any = null;

  const mockHost: any = {
    switchToHttp: () => ({
      getResponse: () => ({
        status: (code: number) => {
          capturedStatus = code;
          return {
            send: (body: any) => {
              capturedBody = body;
              return body;
            },
          };
        },
      }),
    }),
  };

  try {
    process.env.NODE_ENV = "production";
    filter.catch(
      new Error("Invalid prisma.product.findMany() invocation: The column products.secret_col does not exist"),
      mockHost
    );
    assert.equal(capturedStatus, 500);
    assert.equal(capturedBody.error.code, "INTERNAL_SERVER_ERROR");
    assert.equal(capturedBody.error.message, "Внутренняя ошибка сервера");
    assert.equal(String(capturedBody.error.message).includes("prisma"), false);

    // Explicit domain AppError preserves status & user-safe message
    filter.catch(new ForbiddenError("FORBIDDEN", "Доступ запрещён"), mockHost);
    assert.equal(capturedStatus, 403);
    assert.equal(capturedBody.error.code, "FORBIDDEN");
    assert.equal(capturedBody.error.message, "Доступ запрещён");
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  }
});

test("2. Admin & Constructor Controllers: reject unauthenticated (401) and CUSTOMER JWT (403)", async () => {
  const dummyPrismaSvc: any = { client: {} };
  const usersAdmin = new UsersAdminController(dummyPrismaSvc);
  const statsAdmin = new StatsAdminController(dummyPrismaSvc);
  const ordersAdmin = new OrdersAdminController({} as any);
  const catalogAdmin = new CatalogAdminController({} as any);
  const storageAdmin = new StorageAdminController(new MockStorageService(), dummyPrismaSvc);
  const constructorCtrl = new ConstructorController({} as any);

  const checks: Array<{ name: string; fn: (req: any) => Promise<any> }> = [
    { name: "UsersAdmin.getUsers", fn: (r) => usersAdmin.getUsers(r) },
    { name: "StatsAdmin.getDashboardStats", fn: (r) => statsAdmin.getDashboardStats(r) },
    { name: "OrdersAdmin.getAdminOrders", fn: (r) => ordersAdmin.getAdminOrders(r) },
    { name: "CatalogAdmin.getProductsForAdmin", fn: (r) => catalogAdmin.getProductsForAdmin({}, r) },
    { name: "CatalogAdmin.getHomepageAdmin", fn: (r) => catalogAdmin.getHomepageAdmin(r) },
    { name: "StorageAdmin.uploadImage", fn: (r) => storageAdmin.uploadImage({}, r) },
    { name: "StorageAdmin.getTestDownloadUrl", fn: (r) => storageAdmin.getTestDownloadUrl("v1", "f1", r) },
    { name: "StorageAdmin.getInstructionTestDownloadUrl", fn: (r) => storageAdmin.getInstructionTestDownloadUrl("i1", r) },
    { name: "Constructor.listProjects", fn: (r) => constructorCtrl.listProjects(r) },
  ];

  for (const c of checks) {
    await assert.rejects(
      () => c.fn(GUEST_REQ),
      (err: any) => err instanceof UnauthorizedError && err.statusCode === 401,
      `${c.name} must reject unauthenticated request with 401`
    );
    await assert.rejects(
      () => c.fn(CUSTOMER_REQ),
      (err: any) => err instanceof ForbiddenError && err.statusCode === 403,
      `${c.name} must reject CUSTOMER JWT with 403`
    );
  }
});

test("3. Buyer Data Isolation (IDOR): Customer B cannot access Customer A orders, PDFs, instructions, measurements, cart, or sessions", async () => {
  // 3a. Order IDOR
  const ordersPrisma: any = {
    order: {
      findUnique: async () => ({
        id: "00000000-0000-4000-8000-000000000501",
        userId: CUSTOMER_A.sub,
        items: [],
        payments: [],
        entitlements: [],
      }),
    },
  };
  const ordersService = new OrdersService(undefined, ordersPrisma);
  await assert.rejects(
    () => ordersService.getOrderById(CUSTOMER_B, "00000000-0000-4000-8000-000000000501"),
    (err: any) => err instanceof ForbiddenError && err.statusCode === 403
  );

  // 3b. Private PDF Entitlement & Instruction IDOR
  const cabinetPrisma: any = {
    purchaseEntitlement: {
      findUnique: async () => ({
        id: "00000000-0000-4000-8000-000000000601",
        userId: CUSTOMER_A.sub,
        status: "ACTIVE",
        variant: { product: {}, size: {}, height: {}, format: {}, digitalFiles: [] },
      }),
      findFirst: async () => null, // Customer B has no entitlement for instruction's product
    },
    productInstruction: {
      findUnique: async () => ({
        id: "00000000-0000-4000-8000-000000000602",
        productId: "00000000-0000-4000-8000-000000000603",
        isActive: true,
        s3Bucket: "pattern-files",
        s3Key: "instructions/secret.pdf",
        version: 1,
        product: { title: "Платье Аида" },
      }),
    },
  };
  const cabinetService = new CabinetService(new MockStorageService(), undefined, cabinetPrisma);
  await assert.rejects(
    () => cabinetService.getDownloadUrl(CUSTOMER_B, "00000000-0000-4000-8000-000000000601"),
    (err: any) => err instanceof ForbiddenError && err.statusCode === 403
  );
  await assert.rejects(
    () => cabinetService.getInstructionDownloadUrl(CUSTOMER_B, "00000000-0000-4000-8000-000000000602"),
    (err: any) => err instanceof ForbiddenError && err.statusCode === 403
  );

  // 3c. MeasurementProfile IDOR
  const measurementsPrisma: any = {
    measurementProfile: {
      findUnique: async () => ({
        id: "00000000-0000-4000-8000-000000000701",
        userId: CUSTOMER_A.sub,
        name: "Private A",
        measurementsJson: { bust: 880 },
        unit: "MM",
      }),
    },
  };
  const measurementsService = new MeasurementsService({ client: measurementsPrisma } as any);
  await assert.rejects(
    () => measurementsService.getProfile("00000000-0000-4000-8000-000000000701", CUSTOMER_B),
    (err: any) => err instanceof ForbiddenException
  );
  await assert.rejects(
    () => measurementsService.archiveProfile("00000000-0000-4000-8000-000000000701", CUSTOMER_B),
    (err: any) => err instanceof ForbiddenException
  );

  // 3d. Cart item & Session IDOR
  const cartPrisma: any = {
    cart: {
      findFirst: async ({ where }: any) => ({
        id: where.userId === CUSTOMER_B.sub ? "cart-b" : "cart-a",
        userId: where.userId,
      }),
    },
    cartItem: {
      findFirst: async ({ where }: any) => (where.cartId === "cart-a" ? { id: where.id } : null),
    },
  };
  const cartService = new CartService(undefined, cartPrisma);
  await assert.rejects(
    () => cartService.removeItem(CUSTOMER_B.sub, "item-belonging-to-a"),
    (err: any) => err instanceof NotFoundError && err.code === "CART_ITEM_NOT_FOUND"
  );

  const authPrisma: any = {
    userSession: {
      findFirst: async ({ where }: any) => (where.userId === CUSTOMER_A.sub ? { id: where.id } : null),
    },
  };
  const authService = new AuthService(authPrisma);
  await assert.rejects(
    () => authService.revokeSession(CUSTOMER_B.sub, CUSTOMER_A.sessionId),
    (err: any) => err instanceof NotFoundError
  );
});
