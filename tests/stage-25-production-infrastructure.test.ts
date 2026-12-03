import { strict as assert } from "assert";
import { R2StorageService } from "../src/modules/storage/r2-storage.service";
import { FreedomPayGateway } from "../src/modules/payments/gateways/freedom-pay.gateway";
import { ResendMailService, ConsoleMailService, createMailService } from "../src/modules/auth/mail.service";
import { HealthService } from "../src/modules/health/health.service";
import { PrismaService } from "../src/lib/prisma.service";

async function main() {
  const tests: Array<{ name: string; fn: () => void | Promise<void> }> = [
    {
      name: "1. R2 Magic-Byte Validation: accepts real PDF/GLB/PNG/JPEG/WebP/DXF and blocks spoofed files",
      fn: () => {
        R2StorageService.validateMagicBytes(".pdf", Buffer.from("%PDF-1.4\n..."));
        const glbBuf = Buffer.alloc(12);
        glbBuf.writeUInt32LE(0x46546c67, 0);
        R2StorageService.validateMagicBytes(".glb", glbBuf);
        R2StorageService.validateMagicBytes(".png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]));
        R2StorageService.validateMagicBytes(".jpg", Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
        R2StorageService.validateMagicBytes(".webp", Buffer.from("RIFF1234WEBP"));
        R2StorageService.validateMagicBytes(".dxf", Buffer.from("0\nSECTION\n2\nHEADER\n"));

        // Spoofed executable disguised as .pdf or .glb MUST fail
        assert.throws(() => R2StorageService.validateMagicBytes(".pdf", Buffer.from("MZ\x90\x00#!/bin/sh")));
        assert.throws(() => R2StorageService.validateMagicBytes(".glb", Buffer.from("<html><script>alert(1)</script></html>")));
        assert.throws(() => R2StorageService.validateMagicBytes(".png", Buffer.from("not-a-png-file")));
        assert.throws(() => R2StorageService.validateMagicBytes(".dxf", Buffer.from("binary-junk-not-dxf")));
      },
    },
    {
      name: "2. Freedom Pay Production Fail-Closed: blocks fake sandbox URL when NODE_ENV=production & live mode",
      fn: async () => {
        const prevEnv = process.env.NODE_ENV;
        const prevTest = process.env.FREEDOM_PAY_TEST_MODE;
        const prevMerch = process.env.FREEDOM_PAY_MERCHANT_ID;
        const prevSec = process.env.FREEDOM_PAY_SECRET_KEY;

        try {
          process.env.NODE_ENV = "production";
          process.env.FREEDOM_PAY_TEST_MODE = "false";
          process.env.FREEDOM_PAY_MERCHANT_ID = "";
          process.env.FREEDOM_PAY_SECRET_KEY = "";

          const gw = new FreedomPayGateway();
          await assert.rejects(
            () =>
              gw.initiatePayment({
                orderId: "ord-1",
                orderNumber: "LZ-2026-0001",
                amount: 1000,
                currency: "KGS",
                customerEmail: "test@example.com",
                customerName: "Test Buyer",
                idempotencyKey: "idem-key-1234567890",
              }),
            /FREEDOM_PAY_CREDENTIALS_MISSING/,
            "Production live mode without credentials MUST fail closed"
          );
        } finally {
          process.env.NODE_ENV = prevEnv;
          process.env.FREEDOM_PAY_TEST_MODE = prevTest;
          process.env.FREEDOM_PAY_MERCHANT_ID = prevMerch;
          process.env.FREEDOM_PAY_SECRET_KEY = prevSec;
        }
      },
    },
    {
      name: "3. MailService Factory: selects ResendMailService when RESEND_API_KEY present, ConsoleMailService otherwise",
      fn: async () => {
        const prevKey = process.env.RESEND_API_KEY;
        try {
          process.env.RESEND_API_KEY = "re_test_dummy_key_for_factory_check";
          const prodMail = createMailService();
          assert.ok(prodMail instanceof ResendMailService, "Must select ResendMailService when API key present");

          delete process.env.RESEND_API_KEY;
          const devMail = createMailService();
          assert.ok(devMail instanceof ConsoleMailService, "Must select ConsoleMailService when API key absent");

          const unconfiguredResend = new ResendMailService({ apiKey: "" });
          await assert.rejects(
            () => unconfiguredResend.sendRegistrationWelcomeEmail("u@example.com", "Test"),
            /MAIL_PROVIDER_UNCONFIGURED/
          );
        } finally {
          if (prevKey !== undefined) process.env.RESEND_API_KEY = prevKey;
          else delete process.env.RESEND_API_KEY;
        }
      },
    },
    {
      name: "4. HealthService Readiness Probe: reports DB latency + non-secret infrastructure flags",
      fn: async () => {
        const prismaService = new PrismaService();
        const health = new HealthService(prismaService);
        const res = await health.checkReadiness();
        assert.equal(res.status, "ready");
        assert.equal(res.database.status, "connected");
        assert.equal(typeof res.database.latencyMs, "number");
        assert.ok(res.infrastructure, "Readiness must include non-secret infrastructure status");
        const serialized = JSON.stringify(res);
        assert.ok(!serialized.includes("SECRET_KEY"), "Must never leak secrets in health response");
        await prismaService.onModuleDestroy();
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
  console.log(`\nStage 25 Production Infrastructure Suite: ${passed}/${tests.length} passed.`);
  if (passed !== tests.length) process.exit(1);
}

main();
