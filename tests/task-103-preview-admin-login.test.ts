import { strict as assert } from "assert";
import { isAllowedOrigin } from "../src/config/http.config";
import { resolveStorageService } from "../src/modules/storage/storage.module";
import { MockStorageService } from "../src/modules/storage/mock-storage.service";
import { S3StorageService } from "../src/modules/storage/s3-storage.service";
import { R2StorageService } from "../src/modules/storage/r2-storage.service";
import { resolvePaymentGateway } from "../src/modules/payments/payments.module";
import { MockPaymentGateway } from "../src/modules/payments/gateways/mock-payment.gateway";
import { FreedomPayGateway } from "../src/modules/payments/gateways/freedom-pay.gateway";

async function main() {
  const mockStorage = new MockStorageService();
  const s3Storage = new S3StorageService();
  const r2Storage = new R2StorageService();
  const mockGw = new MockPaymentGateway();
  const fpGw = new FreedomPayGateway();

  const tests: Array<{ name: string; fn: () => void }> = [
    {
      name: "1. Vercel Preview (NODE_ENV=production, VERCEL_ENV=preview) allows backend startup without crashing when R2/FreedomPay are unconfigured",
      fn: () => {
        const previewEnv: NodeJS.ProcessEnv = {
          NODE_ENV: "production",
          VERCEL_ENV: "preview",
        };
        assert.equal(resolveStorageService(mockStorage, s3Storage, r2Storage, previewEnv), mockStorage);
        assert.equal(resolvePaymentGateway(mockGw, fpGw, previewEnv), mockGw);
      },
    },
    {
      name: "2. Real Production (VERCEL_ENV=production or unset) remains strictly fail-closed for Storage and Payments",
      fn: () => {
        for (const prodEnv of [
          { NODE_ENV: "production" },
          { NODE_ENV: "production", VERCEL_ENV: "production" },
        ] as NodeJS.ProcessEnv[]) {
          assert.throws(
            () => resolveStorageService(mockStorage, s3Storage, r2Storage, prodEnv),
            /STORAGE_UNCONFIGURED_IN_PRODUCTION/
          );
          assert.throws(
            () => resolvePaymentGateway(mockGw, fpGw, prodEnv),
            /PAYMENT_GATEWAY_UNCONFIGURED_IN_PRODUCTION/
          );
        }
      },
    },
    {
      name: "3. VERCEL_BRANCH_URL is accepted by CORS/CSRF isAllowedOrigin() while localhost remains blocked in production",
      fn: () => {
        const previewOrigin = "https://lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app";
        const env: NodeJS.ProcessEnv = {
          NODE_ENV: "production",
          VERCEL_ENV: "preview",
          VERCEL_BRANCH_URL: "lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app",
        };
        assert.equal(isAllowedOrigin(previewOrigin, env), true);
        assert.equal(isAllowedOrigin("http://localhost:3000", env), false);
        assert.equal(isAllowedOrigin("https://evil.example.com", env), false);
      },
    },
  ];

  let passed = 0;
  for (const t of tests) {
    try {
      t.fn();
      console.log(`✅ PASS: ${t.name}`);
      passed++;
    } catch (err: any) {
      console.error(`❌ FAIL: ${t.name}`);
      console.error(err?.stack || err);
      process.exitCode = 1;
    }
  }
  console.log(`\nTask 103 Preview Admin Login Suite: ${passed}/${tests.length} passed.`);
  if (passed !== tests.length) process.exit(1);
}

main();
