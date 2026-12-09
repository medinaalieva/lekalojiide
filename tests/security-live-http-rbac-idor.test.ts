import test from "node:test";
import * as assert from "node:assert/strict";
import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import fastifyCookie from "@fastify/cookie";
import { Role } from "@prisma/client";
import { AppExceptionFilter } from "../src/common/filters/app-exception.filter";
import { PrismaService } from "../src/lib/prisma.service";
import { AuthHttpController } from "../src/modules/auth/auth-http.controller";
import { AuthService } from "../src/modules/auth/auth.service";
import { PasswordResetService } from "../src/modules/auth/password-reset.service";
import { UsersAdminController } from "../src/modules/auth/users-admin.controller";
import { StatsAdminController } from "../src/modules/auth/stats-admin.controller";
import { CatalogAdminController } from "../src/modules/catalog/catalog-admin.controller";
import { CatalogService } from "../src/modules/catalog/catalog.service";
import { OrdersAdminController } from "../src/modules/orders/orders-admin.controller";
import { OrdersController } from "../src/modules/orders/orders.controller";
import { OrdersService } from "../src/modules/orders/orders.service";
import { PaymentsService } from "../src/modules/payments/payments.service";
import { CabinetController } from "../src/modules/cabinet/cabinet.controller";
import { CabinetService } from "../src/modules/cabinet/cabinet.service";
import { MeasurementsController } from "../src/modules/measurements/measurements.controller";
import { MeasurementsService } from "../src/modules/measurements/measurements.service";
import { CartController } from "../src/modules/cart/cart.controller";
import { CartService } from "../src/modules/cart/cart.service";
import { StorageAdminController } from "../src/modules/storage/storage-admin.controller";
import { STORAGE_SERVICE } from "../src/modules/storage/storage.interface";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { ConstructorController } from "../src/modules/constructor/constructor.controller";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { signAccessToken, AccessTokenPayload } from "../src/utils/jwt";

const IDS = {
  userA: "10000000-0000-4000-8000-0000000000a1",
  sessA: "10000000-0000-4000-8000-0000000000a2",
  userB: "10000000-0000-4000-8000-0000000000b1",
  sessB: "10000000-0000-4000-8000-0000000000b2",
  admin: "10000000-0000-4000-8000-0000000000ad",
  sessAdmin: "10000000-0000-4000-8000-0000000000ae",
  orderA: "20000000-0000-4000-8000-000000000001",
  entitlementA: "30000000-0000-4000-8000-000000000001",
  instructionA: "40000000-0000-4000-8000-000000000001",
  productA: "50000000-0000-4000-8000-000000000001",
  variantA: "60000000-0000-4000-8000-000000000001",
  variantB: "60000000-0000-4000-8000-000000000002",
  profileA: "70000000-0000-4000-8000-000000000001",
  cartA: "80000000-0000-4000-8000-0000000000a1",
  cartB: "80000000-0000-4000-8000-0000000000b1",
  cartItemA: "90000000-0000-4000-8000-0000000000a1",
};

const CUSTOMER_A: AccessTokenPayload = {
  sub: IDS.userA,
  email: "customer-a@audit.local",
  role: Role.CUSTOMER,
  sessionId: IDS.sessA,
};
const CUSTOMER_B: AccessTokenPayload = {
  sub: IDS.userB,
  email: "customer-b@audit.local",
  role: Role.CUSTOMER,
  sessionId: IDS.sessB,
};
const ADMIN_USER: AccessTokenPayload = {
  sub: IDS.admin,
  email: "admin@audit.local",
  role: Role.ADMIN,
  sessionId: IDS.sessAdmin,
};

const TOKEN_A = signAccessToken(CUSTOMER_A);
const TOKEN_B = signAccessToken(CUSTOMER_B);
const TOKEN_ADMIN = signAccessToken(ADMIN_USER);

function createIsolatedHttpPrisma(options?: { throwOnStats?: boolean }) {
  const cartItems: Array<{
    id: string;
    cartId: string;
    variantId: string;
    createdAt: Date;
  }> = [];

  const variantRecord = {
    id: IDS.variantA,
    productId: IDS.productA,
    price: 450,
    isActive: true,
    isBundleAll: false,
    sku: "AUDIT-A4-44",
    product: {
      id: IDS.productA,
      title: "Аудит Платье",
      slug: "audit-dress",
      coverImage: null,
      discountPercent: 0,
      discountActive: false,
      discountStartsAt: null,
      discountEndsAt: null,
      isActive: true,
      status: "PUBLISHED",
      images: [],
      instructions: [
        {
          id: IDS.instructionA,
          productId: IDS.productA,
          isActive: true,
          s3Bucket: "pattern-files",
          s3Key: "instructions/private-instruction.pdf",
          fileName: "private-instruction.pdf",
          mimeType: "application/pdf",
          fileSizeBytes: 2048,
          version: 1,
        },
      ],
    },
    size: { id: "sz-1", value: "44", label: "44" },
    height: { id: "ht-1", value: "164-170", label: "164-170" },
    format: { id: "fmt-1", code: "A4", name: "A4" },
    digitalFiles: [
      {
        id: "df-1",
        isActive: true,
        isVerified: true,
        fileType: "PATTERN",
        currentVersionId: "fv-1",
        currentVersion: {
          id: "fv-1",
          versionNumber: 1,
          isVerified: true,
          s3Bucket: "pattern-files",
          s3Key: "patterns/pattern-44-a4.pdf",
          originalFileName: "pattern-44-a4.pdf",
          mimeType: "application/pdf",
          fileSizeBytes: 2048,
        },
        versions: [
          {
            id: "fv-1",
            versionNumber: 1,
            isVerified: true,
            s3Bucket: "pattern-files",
            s3Key: "patterns/pattern-44-a4.pdf",
            originalFileName: "pattern-44-a4.pdf",
            mimeType: "application/pdf",
            fileSizeBytes: 2048,
          },
        ],
      },
    ],
  };

  return {
    user: {
      count: async () => {
        if (options?.throwOnStats) {
          throw new Error(
            "Invalid prisma.user.count() invocation: relation \"users_secret\" does not exist"
          );
        }
        return 2;
      },
      findUnique: async ({ where }: any) => {
        if (where.id === IDS.userA) {
          return {
            id: IDS.userA,
            email: CUSTOMER_A.email,
            role: Role.CUSTOMER,
            isActive: true,
            firstName: "A",
            lastName: "Buyer",
            passwordHash: "$argon2id$SECRET_HASH_MUST_NEVER_LEAK",
          };
        }
        return null;
      },
      findMany: async () => [],
    },
    userSession: {
      findFirst: async ({ where }: any) => {
        if (where.id === IDS.sessA && where.userId === IDS.userA) {
          return { id: IDS.sessA, userId: IDS.userA, isRevoked: false };
        }
        return null;
      },
      update: async ({ where, data }: any) => ({ id: where.id, ...data }),
    },
    order: {
      count: async () => 1,
      aggregate: async () => ({ _sum: { totalAmount: 450 } }),
      findMany: async () => [],
      findUnique: async ({ where }: any) => {
        if (where.id === IDS.orderA) {
          return {
            id: IDS.orderA,
            orderNumber: "LZ-AUDIT-001",
            userId: IDS.userA,
            status: "PAID",
            totalAmount: 450,
            currency: "KGS",
            items: [],
            payments: [],
            entitlements: [],
          };
        }
        return null;
      },
    },
    product: {
      count: async () => 1,
      findMany: async () => [],
    },
    purchaseEntitlement: {
      count: async () => 1,
      findMany: async ({ where }: any) => {
        if (where?.userId === IDS.userA) {
          return [
            {
              id: IDS.entitlementA,
              userId: IDS.userA,
              status: "ACTIVE",
              grantedAt: new Date(),
              orderItem: { id: "oi-1", isFullBundle: false, productSnapshot: null },
              variant: variantRecord,
              order: {
                id: IDS.orderA,
                orderNumber: "LZ-AUDIT-001",
                createdAt: new Date(),
              },
            },
          ];
        }
        return [];
      },
      findUnique: async ({ where }: any) => {
        if (where.id === IDS.entitlementA) {
          return {
            id: IDS.entitlementA,
            userId: IDS.userA,
            status: "ACTIVE",
            variant: variantRecord,
          };
        }
        return null;
      },
      findFirst: async ({ where }: any) => {
        if (where?.userId === IDS.userA) {
          return { id: IDS.entitlementA, userId: IDS.userA, status: "ACTIVE" };
        }
        return null;
      },
    },
    productInstruction: {
      findMany: async () => [
        {
          id: IDS.instructionA,
          productId: IDS.productA,
          isActive: true,
          s3Bucket: "pattern-files",
          s3Key: "instructions/private-instruction.pdf",
          fileName: "private-instruction.pdf",
          mimeType: "application/pdf",
          fileSizeBytes: 2048,
          version: 1,
        },
      ],
      findUnique: async ({ where }: any) => {
        if (where.id === IDS.instructionA) {
          return {
            id: IDS.instructionA,
            productId: IDS.productA,
            isActive: true,
            s3Bucket: "pattern-files",
            s3Key: "instructions/private-instruction.pdf",
            fileSize: 498,
            version: 1,
            product: { title: "Аудит Платье" },
          };
        }
        return null;
      },
    },
    measurementProfile: {
      findUnique: async ({ where }: any) => {
        if (where.id === IDS.profileA) {
          return {
            id: IDS.profileA,
            userId: IDS.userA,
            name: "Личные мерки А",
            measurementsJson: { bust: 880, waist: 660, hips: 940 },
            unit: "MM",
            isArchived: false,
          };
        }
        return null;
      },
    },
    productVariant: {
      findUnique: async ({ where }: any) => {
        if (where.id === IDS.variantA) return variantRecord;
        return null;
      },
      findMany: async () => [],
    },
    cart: {
      findFirst: async ({ where }: any) => {
        const cartId = where.userId === IDS.userA ? IDS.cartA : IDS.cartB;
        const items = cartItems
          .filter((it) => it.cartId === cartId)
          .map((it) => ({
            ...it,
            variant: variantRecord,
          }));
        return {
          id: cartId,
          userId: where.userId,
          items,
        };
      },
      findUnique: async ({ where }: any) => {
        const cartId = where.id || (where.userId === IDS.userA ? IDS.cartA : IDS.cartB);
        const userId = cartId === IDS.cartA ? IDS.userA : IDS.userB;
        const items = cartItems
          .filter((it) => it.cartId === cartId)
          .map((it) => ({
            ...it,
            variant: variantRecord,
          }));
        return {
          id: cartId,
          userId,
          items,
        };
      },
      create: async ({ data }: any) => ({
        id: data.userId === IDS.userA ? IDS.cartA : IDS.cartB,
        userId: data.userId,
        items: [],
      }),
      update: async ({ where, data }: any) => ({ id: where.id, ...data }),
    },
    cartItem: {
      findFirst: async ({ where }: any) => {
        return (
          cartItems.find((it) => {
            if (where.id && it.id !== where.id) return false;
            if (where.cartId && it.cartId !== where.cartId) return false;
            if (where.variantId && it.variantId !== where.variantId) return false;
            return true;
          }) || null
        );
      },
      findUnique: async ({ where }: any) => {
        const key = where.cartId_variantId;
        if (!key) return null;
        return (
          cartItems.find(
            (it) => it.cartId === key.cartId && it.variantId === key.variantId
          ) || null
        );
      },
      create: async ({ data }: any) => {
        const created = {
          id: IDS.cartItemA,
          cartId: data.cartId,
          variantId: data.variantId,
          createdAt: new Date(),
        };
        cartItems.push(created);
        return created;
      },
      delete: async ({ where }: any) => {
        const idx = cartItems.findIndex((it) => it.id === where.id);
        if (idx >= 0) cartItems.splice(idx, 1);
        return { id: where.id };
      },
      deleteMany: async ({ where }: any) => {
        const before = cartItems.length;
        for (let i = cartItems.length - 1; i >= 0; i--) {
          if (cartItems[i].cartId === where.cartId) cartItems.splice(i, 1);
        }
        return { count: before - cartItems.length };
      },
    },
    downloadLog: {
      create: async () => ({ id: "dl-1" }),
    },
  };
}

async function createSecurityHttpApp(options?: { throwOnStats?: boolean }) {
  const mockPrisma = createIsolatedHttpPrisma(options);
  const mockPrismaService = { client: mockPrisma };
  const mockStorage = new MockStorageService();

  @Module({
    controllers: [
      AuthHttpController,
      UsersAdminController,
      StatsAdminController,
      CatalogAdminController,
      OrdersAdminController,
      OrdersController,
      CabinetController,
      MeasurementsController,
      CartController,
      StorageAdminController,
      ConstructorController,
    ],
    providers: [
      { provide: PrismaService, useValue: mockPrismaService },
      { provide: STORAGE_SERVICE, useValue: mockStorage },
      { provide: AuthService, useFactory: () => new AuthService(mockPrisma as any) },
      {
        provide: PasswordResetService,
        useFactory: () => new PasswordResetService(mockPrisma as any, new AuthService(mockPrisma as any)),
      },
      { provide: CatalogService, useValue: {} },
      { provide: OrdersService, useFactory: () => new OrdersService(undefined, mockPrisma as any) },
      { provide: PaymentsService, useValue: {} },
      {
        provide: CabinetService,
        useFactory: () => new CabinetService(mockStorage, undefined, mockPrisma as any),
      },
      {
        provide: MeasurementsService,
        useFactory: () => new MeasurementsService(mockPrismaService as any),
      },
      { provide: CartService, useFactory: () => new CartService(undefined, mockPrisma as any) },
      { provide: ConstructorService, useValue: {} },
    ],
  })
  class SecurityTestAppModule {}

  const app = await NestFactory.create<NestFastifyApplication>(
    SecurityTestAppModule,
    new FastifyAdapter(),
    { logger: false }
  );
  await app.register(fastifyCookie as any);
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new AppExceptionFilter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return { app };
}

test("HTTP RBAC: ALL Admin & Constructor endpoints reject unauthenticated (401) and CUSTOMER JWT (403)", async () => {
  const { app } = await createSecurityHttpApp();
  try {
    const adminEndpoints: Array<{ method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; url: string; payload?: any }> = [
      { method: "GET", url: "/api/v1/admin/users" },
      { method: "PATCH", url: `/api/v1/admin/users/${IDS.userA}/role`, payload: { role: "ADMIN" } },
      { method: "PATCH", url: `/api/v1/admin/users/${IDS.userA}/status`, payload: { isActive: false } },
      { method: "GET", url: "/api/v1/admin/stats" },
      { method: "GET", url: "/api/v1/admin/orders" },
      { method: "GET", url: `/api/v1/admin/orders/${IDS.orderA}` },
      { method: "GET", url: "/api/v1/admin/products" },
      { method: "POST", url: "/api/v1/admin/products", payload: {} },
      { method: "PUT", url: `/api/v1/admin/products/${IDS.productA}`, payload: {} },
      { method: "PATCH", url: `/api/v1/admin/products/${IDS.productA}/status`, payload: {} },
      { method: "GET", url: "/api/v1/admin/homepage" },
      { method: "PUT", url: "/api/v1/admin/homepage/hero_featured", payload: {} },
      { method: "POST", url: "/api/v1/admin/categories", payload: {} },
      { method: "DELETE", url: `/api/v1/admin/categories/${IDS.productA}` },
      { method: "POST", url: "/api/v1/admin/sizes", payload: {} },
      { method: "DELETE", url: `/api/v1/admin/sizes/${IDS.productA}` },
      { method: "POST", url: "/api/v1/admin/heights", payload: {} },
      { method: "DELETE", url: `/api/v1/admin/heights/${IDS.productA}` },
      { method: "POST", url: "/api/v1/admin/formats", payload: {} },
      { method: "DELETE", url: `/api/v1/admin/formats/${IDS.productA}` },
      { method: "POST", url: "/api/v1/admin/storage/upload-image", payload: {} },
      { method: "GET", url: `/api/v1/admin/storage/variants/${IDS.variantA}/files/df-1/download-test` },
      { method: "GET", url: `/api/v1/admin/storage/instructions/${IDS.instructionA}/download-test` },
      { method: "POST", url: "/api/v1/admin/storage/upload-model-3d", payload: {} },
      { method: "POST", url: "/api/v1/admin/storage/upload-technical-drawing", payload: {} },
      { method: "GET", url: "/api/v1/constructor/projects" },
      { method: "POST", url: "/api/v1/constructor/projects", payload: {} },
    ];

    for (const ep of adminEndpoints) {
      const guestRes = await app.inject({
        method: ep.method,
        url: ep.url,
        payload: ep.payload,
      });
      assert.strictEqual(
        guestRes.statusCode,
        401,
        `Guest ${ep.method} ${ep.url} must return 401, got ${guestRes.statusCode}: ${guestRes.body}`
      );

      const custRes = await app.inject({
        method: ep.method,
        url: ep.url,
        headers: { authorization: `Bearer ${TOKEN_A}` },
        payload: ep.payload,
      });
      assert.strictEqual(
        custRes.statusCode,
        403,
        `CUSTOMER ${ep.method} ${ep.url} must return 403, got ${custRes.statusCode}: ${custRes.body}`
      );
    }

    // Disallowed cross-site Origin rejected with 403 even with ADMIN JWT
    const csrfRes = await app.inject({
      method: "GET",
      url: "/api/v1/admin/users",
      headers: {
        authorization: `Bearer ${TOKEN_ADMIN}`,
        origin: "https://evil-attacker.example",
      },
    });
    assert.strictEqual(csrfRes.statusCode, 403);
  } finally {
    await app.close();
  }
});

test("HTTP IDOR & Cart Isolation: Customer B cannot access Customer A orders, PDFs, instructions, measurements, cart, or sessions", async () => {
  const { app } = await createSecurityHttpApp();
  try {
    // 1. Order IDOR -> 403
    const orderRes = await app.inject({
      method: "GET",
      url: `/api/v1/orders/${IDS.orderA}`,
      headers: { authorization: `Bearer ${TOKEN_B}` },
    });
    assert.strictEqual(orderRes.statusCode, 403);

    // 2. Private PDF entitlement IDOR -> 403 + private Cache-Control
    const pdfRes = await app.inject({
      method: "POST",
      url: `/api/v1/cabinet/files/${IDS.entitlementA}/download-url`,
      headers: { authorization: `Bearer ${TOKEN_B}` },
      payload: {},
    });
    assert.strictEqual(pdfRes.statusCode, 403);
    assert.strictEqual(pdfRes.headers["cache-control"], "private, no-store, max-age=0");

    // 3. Private Instruction PDF IDOR -> 403
    const instrRes = await app.inject({
      method: "GET",
      url: `/api/v1/cabinet/instructions/${IDS.instructionA}/download-url`,
      headers: { authorization: `Bearer ${TOKEN_B}` },
    });
    assert.strictEqual(instrRes.statusCode, 403);
    assert.strictEqual(instrRes.headers["cache-control"], "private, no-store, max-age=0");

    // 4. Measurement profile IDOR (GET + DELETE) -> 403
    const measGetRes = await app.inject({
      method: "GET",
      url: `/api/v1/measurements/profiles/${IDS.profileA}`,
      headers: { authorization: `Bearer ${TOKEN_B}` },
    });
    assert.strictEqual(measGetRes.statusCode, 403);

    const measDelRes = await app.inject({
      method: "DELETE",
      url: `/api/v1/measurements/profiles/${IDS.profileA}`,
      headers: { authorization: `Bearer ${TOKEN_B}` },
    });
    assert.strictEqual(measDelRes.statusCode, 403);

    // 5. Session revocation IDOR -> 404
    const sessDelRes = await app.inject({
      method: "DELETE",
      url: `/api/v1/auth/sessions/${IDS.sessA}`,
      headers: { authorization: `Bearer ${TOKEN_B}` },
    });
    assert.strictEqual(sessDelRes.statusCode, 404);

    // 6. Cart lifecycle & cross-account isolation
    const addRes = await app.inject({
      method: "POST",
      url: "/api/v1/cart/items",
      headers: { authorization: `Bearer ${TOKEN_A}` },
      payload: { variantId: IDS.variantA },
    });
    assert.strictEqual(addRes.statusCode, 201, `Customer A add cart item failed: ${addRes.body}`);

    const cartARes = await app.inject({
      method: "GET",
      url: "/api/v1/cart",
      headers: { authorization: `Bearer ${TOKEN_A}` },
    });
    assert.strictEqual(cartARes.statusCode, 200);
    assert.strictEqual(JSON.parse(cartARes.body).data.items.length, 1);

    const cartBRes = await app.inject({
      method: "GET",
      url: "/api/v1/cart",
      headers: { authorization: `Bearer ${TOKEN_B}` },
    });
    assert.strictEqual(cartBRes.statusCode, 200);
    assert.strictEqual(JSON.parse(cartBRes.body).data.items.length, 0);

    const cartBDelARes = await app.inject({
      method: "DELETE",
      url: `/api/v1/cart/items/${IDS.cartItemA}`,
      headers: { authorization: `Bearer ${TOKEN_B}` },
    });
    assert.strictEqual(cartBDelARes.statusCode, 404);

    // Customer A's cart item remains untouched
    const cartAAfterRes = await app.inject({
      method: "GET",
      url: "/api/v1/cart",
      headers: { authorization: `Bearer ${TOKEN_A}` },
    });
    assert.strictEqual(JSON.parse(cartAAfterRes.body).data.items.length, 1);

    // 7. Cabinet library Cache-Control & zero secret/PII leakage
    const libRes = await app.inject({
      method: "GET",
      url: "/api/v1/cabinet/library",
      headers: { authorization: `Bearer ${TOKEN_A}` },
    });
    assert.strictEqual(libRes.statusCode, 200);
    assert.strictEqual(libRes.headers["cache-control"], "private, no-store, max-age=0");
    assert.strictEqual(libRes.body.includes("passwordHash"), false);
    assert.strictEqual(libRes.body.includes("s3Key"), false);
  } finally {
    await app.close();
  }
});

test("HTTP Production Error Masking: unexpected internal error returns masked 500 without Prisma/SQL leakage", async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const { app } = await createSecurityHttpApp({ throwOnStats: true });
  try {
    const res = await app.inject({
      method: "GET",
      url: "/api/v1/admin/stats",
      headers: { authorization: `Bearer ${TOKEN_ADMIN}` },
    });
    assert.strictEqual(res.statusCode, 500);
    const json = JSON.parse(res.body);
    assert.strictEqual(json.success, false);
    assert.strictEqual(json.error.code, "INTERNAL_SERVER_ERROR");
    assert.strictEqual(json.error.message, "Внутренняя ошибка сервера");
    assert.strictEqual(res.body.toLowerCase().includes("prisma"), false);
    assert.strictEqual(res.body.includes("users_secret"), false);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    await app.close();
  }
});
