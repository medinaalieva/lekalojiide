import "reflect-metadata";
import { strict as assert } from "assert";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import fastifyCookie from "@fastify/cookie";
import { Role } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { AppExceptionFilter } from "../src/common/filters/app-exception.filter";
import { resolvePaymentGateway } from "../src/modules/payments/payments.module";
import { PaymentsService } from "../src/modules/payments/payments.service";
import { MockPaymentGateway } from "../src/modules/payments/gateways/mock-payment.gateway";
import { FreedomPayGateway } from "../src/modules/payments/gateways/freedom-pay.gateway";
import { OptimaBankGateway } from "../src/modules/payments/gateways/optima-bank.gateway";
import {
  DisabledPaymentGateway,
  PAYMENT_DISABLED_CODE,
  PAYMENT_DISABLED_MESSAGE,
} from "../src/modules/payments/gateways/disabled-payment.gateway";
import { ServiceUnavailableError } from "../src/utils/errors";
import { signAccessToken } from "../src/utils/jwt";

async function main() {
  const mockGw = new MockPaymentGateway();
  const fpGw = new FreedomPayGateway();
  const optimaGw = new OptimaBankGateway({});
  const disabledGw = new DisabledPaymentGateway();

  const tests: Array<{ name: string; fn: () => Promise<void> | void }> = [
    {
      name: "1. Production (VERCEL_ENV=production & unset) with PAYMENT_GATEWAY=DISABLED boots cleanly with DisabledPaymentGateway",
      fn: () => {
        for (const env of [
          { NODE_ENV: "production", PAYMENT_GATEWAY: "DISABLED" },
          { NODE_ENV: "production", VERCEL_ENV: "production", PAYMENT_GATEWAY: "disabled" },
          { NODE_ENV: "production", VERCEL_ENV: "production", PAYMENT_GATEWAY_PROVIDER: " DISABLED " },
        ] as NodeJS.ProcessEnv[]) {
          const gw = resolvePaymentGateway(mockGw, fpGw, env, optimaGw, disabledGw);
          assert.equal(gw, disabledGw);
          assert.equal(gw.gatewayName, "DISABLED");
        }
      },
    },
    {
      name: "2. Production without PAYMENT_GATEWAY or with MOCK stays strictly fail-closed (no fake payments)",
      fn: () => {
        for (const env of [
          { NODE_ENV: "production" },
          { NODE_ENV: "production", VERCEL_ENV: "production" },
        ] as NodeJS.ProcessEnv[]) {
          assert.throws(
            () => resolvePaymentGateway(mockGw, fpGw, env, optimaGw, disabledGw),
            /PAYMENT_GATEWAY_UNCONFIGURED_IN_PRODUCTION/
          );
        }
        assert.throws(
          () =>
            resolvePaymentGateway(
              mockGw,
              fpGw,
              { NODE_ENV: "production", VERCEL_ENV: "production", PAYMENT_GATEWAY: "MOCK" },
              optimaGw,
              disabledGw
            ),
          /PAYMENT_MOCK_FORBIDDEN_IN_PRODUCTION/
        );
      },
    },
    {
      name: "3. Preview (VERCEL_ENV=preview) supports PAYMENT_GATEWAY=DISABLED and keeps fallback when unset",
      fn: () => {
        const previewDisabled = resolvePaymentGateway(
          mockGw,
          fpGw,
          { NODE_ENV: "production", VERCEL_ENV: "preview", PAYMENT_GATEWAY: "DISABLED" },
          optimaGw,
          disabledGw
        );
        assert.equal(previewDisabled, disabledGw);

        const previewDefault = resolvePaymentGateway(
          mockGw,
          fpGw,
          { NODE_ENV: "production", VERCEL_ENV: "preview" },
          optimaGw,
          disabledGw
        );
        assert.equal(previewDefault, mockGw);
      },
    },
    {
      name: "4. DisabledPaymentGateway rejects initiate/parse/status with HTTP 503 and always fails webhook signature",
      fn: async () => {
        await assert.rejects(
          () =>
            disabledGw.initiatePayment({
              orderId: "ord-1",
              orderNumber: "LZ-TEST-1",
              amount: 500,
              currency: "KGS",
              customerEmail: "buyer@test.local",
              customerName: "Buyer",
              idempotencyKey: "key-1",
            }),
          (err: any) =>
            err instanceof ServiceUnavailableError &&
            err.statusCode === 503 &&
            err.code === PAYMENT_DISABLED_CODE &&
            err.message === PAYMENT_DISABLED_MESSAGE
        );

        assert.equal(disabledGw.verifyWebhookSignature({ "x-signature": "any" }, { status: "SUCCEEDED" }), false);

        assert.throws(
          () => disabledGw.parseWebhookPayload({ orderId: "ord-1", status: "SUCCEEDED" }),
          (err: any) => err instanceof ServiceUnavailableError && err.statusCode === 503
        );

        await assert.rejects(
          () => disabledGw.fetchPaymentStatus("ext-1"),
          (err: any) => err instanceof ServiceUnavailableError && err.statusCode === 503
        );
      },
    },
    {
      name: "5. PaymentsService in DISABLED mode blocks initiate, retry, fake simulation, and all webhooks without mutating DB",
      fn: async () => {
        let dbTouched = false;
        const trapPrisma: any = {
          order: {
            findUnique: async () => {
              dbTouched = true;
              return null;
            },
            update: async () => {
              dbTouched = true;
              return null;
            },
          },
          payment: {
            create: async () => {
              dbTouched = true;
              return null;
            },
            update: async () => {
              dbTouched = true;
              return null;
            },
            updateMany: async () => {
              dbTouched = true;
              return null;
            },
          },
          paymentWebhookEvent: {
            create: async () => {
              dbTouched = true;
              return null;
            },
          },
          $transaction: async () => {
            dbTouched = true;
            return null;
          },
        };

        const service = new PaymentsService(disabledGw, undefined, trapPrisma, fpGw);
        const user = { sub: "u-1", email: "buyer@test.local", role: Role.CUSTOMER };

        assert.equal(service.isPaymentsDisabled(), true);
        assert.equal(service.getGateway("FREEDOM_PAY"), disabledGw);
        assert.equal(service.getGateway("MOCK"), disabledGw);

        const assert503 = (err: any) =>
          err instanceof ServiceUnavailableError &&
          err.statusCode === 503 &&
          err.code === PAYMENT_DISABLED_CODE &&
          err.message === PAYMENT_DISABLED_MESSAGE;

        await assert.rejects(() => service.initiatePayment(user, "ord-1"), assert503);
        await assert.rejects(() => service.initiatePayment(user, "ord-1", false, "FREEDOM_PAY"), assert503);
        await assert.rejects(() => service.retryPayment(user, "ord-1"), assert503);
        await assert.rejects(() => service.simulatePaymentResult(user, "ord-1", "SUCCEEDED"), assert503);

        const signedMockPayload = {
          orderId: "ord-1",
          amount: 500,
          currency: "KGS",
          status: "SUCCEEDED",
        };
        const validMockSig = mockGw.generateSignature(signedMockPayload);

        for (const gwName of ["mock", "freedompay", "optima_bank", "disabled"]) {
          await assert.rejects(
            () => service.handleWebhook(gwName, { "x-signature": validMockSig }, signedMockPayload),
            assert503
          );
        }

        assert.equal(dbTouched, false, "DISABLED mode must never mutate or confirm payment/order state");
      },
    },
    {
      name: "6. Full NestJS Production HTTP boot with PAYMENT_GATEWAY=DISABLED & Supabase S3 works and rejects payments/webhooks with 503",
      fn: async () => {
        const envBackup: Record<string, string | undefined> = {
          NODE_ENV: process.env.NODE_ENV,
          VERCEL_ENV: process.env.VERCEL_ENV,
          PAYMENT_GATEWAY: process.env.PAYMENT_GATEWAY,
          PAYMENT_GATEWAY_PROVIDER: process.env.PAYMENT_GATEWAY_PROVIDER,
          APP_STORAGE_DRIVER: process.env.APP_STORAGE_DRIVER,
          STORAGE_DRIVER: process.env.STORAGE_DRIVER,
          S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
          S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
          JWT_SECRET: process.env.JWT_SECRET,
        };

        let app: NestFastifyApplication | null = null;
        try {
          process.env.NODE_ENV = "production";
          process.env.VERCEL_ENV = "production";
          process.env.PAYMENT_GATEWAY = "DISABLED";
          delete process.env.PAYMENT_GATEWAY_PROVIDER;
          // Имитируем текущую рабочую конфигурацию Supabase S3 без изменения её параметров
          process.env.APP_STORAGE_DRIVER = "s3";
          delete process.env.STORAGE_DRIVER;
          process.env.S3_ACCESS_KEY_ID = process.env.S3_ACCESS_KEY_ID || "test-s3-access-key";
          process.env.S3_SECRET_ACCESS_KEY = process.env.S3_SECRET_ACCESS_KEY || "test-s3-secret-key";
          process.env.JWT_SECRET = process.env.JWT_SECRET || "task110-test-jwt-secret-key-at-least-32-chars";

          const adapter = new FastifyAdapter({ logger: false });
          app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
            logger: false,
          });
          await app.register(fastifyCookie as any);
          app.setGlobalPrefix("api/v1", { exclude: ["health", "health/ready"] });
          app.useGlobalFilters(new AppExceptionFilter());
          await app.init();
          await app.getHttpAdapter().getInstance().ready();

          // 1. Health endpoints
          const healthRes = await app.inject({ method: "GET", url: "/health" });
          assert.equal(healthRes.statusCode, 200);

          const readyRes = await app.inject({ method: "GET", url: "/health/ready" });
          const readyJson = readyRes.json();
          assert.equal(readyJson.infrastructure?.paymentProvider, "DISABLED");
          assert.equal(readyJson.infrastructure?.storageDriver, "s3");

          // 2. Основные модули смонтированы и отвечают (каталог, авторизация, кабинет, админка, конструктор)
          const authGuardRes = await app.inject({ method: "GET", url: "/api/v1/auth/me" });
          assert.equal(authGuardRes.statusCode, 401);

          const cabinetGuardRes = await app.inject({ method: "GET", url: "/api/v1/cabinet/library" });
          assert.equal(cabinetGuardRes.statusCode, 401);

          const adminGuardRes = await app.inject({ method: "GET", url: "/api/v1/admin/stats" });
          assert.equal(adminGuardRes.statusCode, 401);

          const constructorGuardRes = await app.inject({ method: "GET", url: "/api/v1/constructor/templates" });
          assert.equal(constructorGuardRes.statusCode, 401);

          // 3. Любая попытка оплаты -> HTTP 503 «Онлайн-оплата временно недоступна»
          const buyerToken = signAccessToken({
            sub: "task110-user-id",
            email: "buyer@test.local",
            role: Role.CUSTOMER,
          });
          const authHeader = { authorization: `Bearer ${buyerToken}` };

          const payRes = await app.inject({
            method: "POST",
            url: "/api/v1/orders/00000000-0000-0000-0000-000000000001/payment",
            headers: authHeader,
            payload: {},
          });
          assert.equal(payRes.statusCode, 503);
          assert.equal(payRes.json().error?.code, PAYMENT_DISABLED_CODE);
          assert.equal(payRes.json().error?.message, PAYMENT_DISABLED_MESSAGE);

          const retryRes = await app.inject({
            method: "POST",
            url: "/api/v1/orders/00000000-0000-0000-0000-000000000001/retry-payment",
            headers: authHeader,
            payload: {},
          });
          assert.equal(retryRes.statusCode, 503);
          assert.equal(retryRes.json().error?.message, PAYMENT_DISABLED_MESSAGE);

          const simRes = await app.inject({
            method: "POST",
            url: "/api/v1/orders/00000000-0000-0000-0000-000000000001/mock-simulate",
            headers: authHeader,
            payload: { status: "SUCCEEDED" },
          });
          assert.equal(simRes.statusCode, 503);
          assert.equal(simRes.json().error?.message, PAYMENT_DISABLED_MESSAGE);

          // 4. Webhooks отклоняются с HTTP 503 и не подтверждают оплату
          for (const url of [
            "/api/v1/webhooks/payments/mock",
            "/api/v1/webhooks/payments/freedompay",
            "/api/v1/webhooks/payments/disabled",
          ]) {
            const whRes = await app.inject({
              method: "POST",
              url,
              payload: { orderId: "00000000-0000-0000-0000-000000000001", status: "SUCCEEDED", amount: 500 },
            });
            assert.equal(whRes.statusCode, 503, `Expected 503 for ${url}, got ${whRes.statusCode}`);
            assert.equal(whRes.json().error?.code, PAYMENT_DISABLED_CODE);
            assert.equal(whRes.json().error?.message, PAYMENT_DISABLED_MESSAGE);
          }
        } finally {
          if (app) {
            await app.close();
          }
          for (const [k, v] of Object.entries(envBackup)) {
            if (v === undefined) delete process.env[k];
            else process.env[k] = v;
          }
        }
      },
    },
  ];

  let passed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`✅ PASS: ${t.name}`);
      passed++;
    } catch (err: any) {
      console.error(`❌ FAIL: ${t.name}`);
      console.error(err?.stack || err);
      process.exitCode = 1;
    }
  }

  console.log(`\nTask 110 Payment Disabled Mode Suite: ${passed}/${tests.length} passed.`);
  if (passed !== tests.length) process.exit(1);
}

main();
