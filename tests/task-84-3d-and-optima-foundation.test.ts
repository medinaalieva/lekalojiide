import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { OptimaBankGateway } from "../src/modules/payments/gateways/optima-bank.gateway";
import { resolvePaymentGateway } from "../src/modules/payments/payments.module";
import { MockPaymentGateway } from "../src/modules/payments/gateways/mock-payment.gateway";
import { FreedomPayGateway } from "../src/modules/payments/gateways/freedom-pay.gateway";

test("TASK 84 — Optima Bank Fail-Closed Technical Foundation & 3D Viewer Hardening", async (t) => {
  await t.test("1. OptimaBankGateway fails closed when unconfigured and never confirms forged webhooks", async () => {
    const gw = new OptimaBankGateway({});
    assert.equal(gw.gatewayName, "OPTIMA_BANK");
    assert.equal(gw.hasCredentials(), false);
    assert.equal(gw.verifyWebhookSignature({ "x-signature": "anything" }, { status: "PAID" }), false);

    assert.throws(
      () => gw.validateStartupConfig({}),
      /OPTIMA_BANK_CONFIG_INVALID/
    );

    await assert.rejects(
      () =>
        gw.initiatePayment({
          orderId: "ord-1",
          orderNumber: "LZ-1",
          amount: 550,
          currency: "KGS",
          idempotencyKey: "idem-1",
          customerName: "Test Buyer",
          customerEmail: "buyer@test.local",
        }),
      /OPTIMA_BANK_OFFICIAL_API_SPEC_PENDING/
    );

    assert.throws(
      () => gw.parseWebhookPayload({ status: "PAID" }),
      /OPTIMA_BANK_OFFICIAL_API_SPEC_PENDING/
    );

    await assert.rejects(
      () => gw.fetchPaymentStatus("ext-1"),
      /OPTIMA_BANK_OFFICIAL_API_SPEC_PENDING/
    );
  });

  await t.test("2. OptimaBankGateway remains fail-closed in production even with env vars set (awaiting PAY-03 official spec)", () => {
    const env: NodeJS.ProcessEnv = {
      NODE_ENV: "production",
      PAYMENT_GATEWAY: "OPTIMA_BANK",
      OPTIMA_BANK_MERCHANT_ID: "merchant-test-01",
      OPTIMA_BANK_TERMINAL_ID: "term-test-01",
      OPTIMA_BANK_API_URL: "https://sandbox.example.kg",
      OPTIMA_BANK_SECRET_KEY: "super-secret-value-never-leak",
    };
    const gw = new OptimaBankGateway(env);
    assert.equal(gw.hasCredentials(), true);

    assert.throws(
      () => resolvePaymentGateway(new MockPaymentGateway(), new FreedomPayGateway(), env, gw),
      (err: any) =>
        err instanceof Error &&
        err.message.includes("OPTIMA_BANK_OFFICIAL_API_SPEC_PENDING") &&
        !err.message.includes("super-secret-value-never-leak")
    );
  });

  await t.test("3. GarmentModelViewer & ClothSimulationViewer include error handling, retry, zoom, camera presets, and mobile touch-action", () => {
    const garmentViewer = fs.readFileSync(
      path.resolve(__dirname, "../frontend/src/components/catalog/GarmentModelViewer.tsx"),
      "utf8"
    );
    assert.ok(garmentViewer.includes("viewerInitError"), "Must handle WebGL engine init failure");
    assert.ok(garmentViewer.includes("modelLoadError"), "Must handle GLB file load failure");
    assert.ok(garmentViewer.includes("handleRetryLoad"), "Must provide retry action on GLB error");
    assert.ok(garmentViewer.includes("adjustZoom"), "Must provide explicit zoom controls");
    assert.ok(garmentViewer.includes("setPresetAngle"), "Must provide front/back/side camera presets");
    assert.ok(garmentViewer.includes('touch-action="pan-y"'), "Must preserve vertical mobile page scroll");

    const clothViewer = fs.readFileSync(
      path.resolve(__dirname, "../frontend/src/components/constructor/ClothSimulationViewer.tsx"),
      "utf8"
    );
    assert.ok(clothViewer.includes("viewerError"), "Cloth viewer must handle WebGL/GLB decode errors");
    assert.ok(clothViewer.includes('touch-action="pan-y"'), "Cloth viewer must set touch-action pan-y");
  });
});
