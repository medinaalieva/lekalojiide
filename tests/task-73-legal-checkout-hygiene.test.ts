import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { CheckoutDtoSchema, assertCheckoutLegalConsent } from "../src/modules/orders/orders.dto";
import { assertTestEnvironmentSafe } from "../src/utils/test-data-guard";

const LEGAL_PAGES = [
  "frontend/src/app/terms/page.tsx",
  "frontend/src/app/privacy/page.tsx",
  "frontend/src/app/delivery/page.tsx",
  "frontend/src/app/returns/page.tsx",
  "frontend/src/app/contacts/page.tsx",
];

let passed = 0;

async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    console.log(`  [PASS] ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  [FAIL] ${name}:`, err?.message || err);
    process.exitCode = 1;
    throw err;
  }
}

async function runTests() {
  assertTestEnvironmentSafe("tests/task-73-legal-checkout-hygiene.test.ts");
  console.log("=== TASK 73: CHECKOUT LEGAL CONSENT & LEGAL PAGES HYGIENE SUITE ===");

  const checkoutSrc = fs.readFileSync(
    path.join(process.cwd(), "frontend/src/app/checkout/page.tsx"),
    "utf8"
  );
  const legalConfigSrc = fs.readFileSync(
    path.join(process.cwd(), "frontend/src/config/legal.ts"),
    "utf8"
  );

  await test("1. Checkout initializes consent checkbox unchecked (false) with accessible controls", () => {
    assert.ok(checkoutSrc.includes("useState(false)"), "acceptedLegalTerms must default to false");
    assert.ok(checkoutSrc.includes('id="checkout-legal-consent"'), "Checkbox id required");
    assert.ok(checkoutSrc.includes('aria-required="true"'), "aria-required required");
    assert.ok(checkoutSrc.includes('aria-describedby="checkout-legal-consent-hint"'), "aria-describedby required");
    assert.ok(checkoutSrc.includes('role={consentError ? "alert" : undefined}'), "Screen-reader alert role required");
  });

  await test("2. Checkout contains links to /terms, /privacy, and /returns", () => {
    assert.ok(checkoutSrc.includes("LEGAL_CONFIG.routes.terms"), "Link to /terms required");
    assert.ok(checkoutSrc.includes("LEGAL_CONFIG.routes.privacy"), "Link to /privacy required");
    assert.ok(checkoutSrc.includes("LEGAL_CONFIG.routes.returns"), "Link to /returns required");
  });

  await test("3. Checkout submit button is disabled until consent is checked and sends acceptedLegalTerms: true", () => {
    assert.ok(
      checkoutSrc.includes("disabled={isSubmitting || !acceptedLegalTerms}"),
      "Submit button must be disabled when !acceptedLegalTerms"
    );
    assert.ok(checkoutSrc.includes("acceptedLegalTerms: true"), "Checkout payload must send acceptedLegalTerms: true");
  });

  await test("4. Backend CheckoutDtoSchema & assertCheckoutLegalConsent enforce consent fail-closed", () => {
    // Explicit false rejected by DTO in any env
    const badRes = CheckoutDtoSchema.safeParse({ acceptedLegalTerms: false });
    assert.strictEqual(badRes.success, false, "acceptedLegalTerms: false must fail DTO validation");

    // Explicit false rejected by assertCheckoutLegalConsent
    assert.throws(
      () => assertCheckoutLegalConsent({ acceptedLegalTerms: false }, { NODE_ENV: "development" }),
      (err: any) => err?.code === "LEGAL_CONSENT_REQUIRED"
    );

    // Omitted consent in production fails closed
    assert.throws(
      () => assertCheckoutLegalConsent({}, { NODE_ENV: "production" }),
      (err: any) => err?.code === "LEGAL_CONSENT_REQUIRED"
    );

    // Explicit true passes in production
    assert.doesNotThrow(() =>
      assertCheckoutLegalConsent({ acceptedLegalTerms: true }, { NODE_ENV: "production" })
    );

    // Omitted consent in dev/test preserves backward compatibility for existing test suites
    assert.doesNotThrow(() =>
      assertCheckoutLegalConsent({}, { NODE_ENV: "development" })
    );
  });

  await test("5. All 5 legal pages contain ZERO developer notes or internal owner callouts", () => {
    const forbiddenNotes = [
      /Адилет/i,
      /Заполняется владельцем/i,
      /Юридическая пометка для владельца/i,
      /Production Launch/i,
      /Указать наименование ИП/i,
      /Указать ИНН/i,
    ];
    for (const rel of LEGAL_PAGES) {
      const content = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
      for (const re of forbiddenNotes) {
        assert.strictEqual(re.test(content), false, `Forbidden internal note ${re} found in ${rel}`);
      }
    }
  });

  await test("6. All 5 legal pages contain ZERO raw DB model/table names (DownloadLog, PurchaseEntitlement)", () => {
    for (const rel of LEGAL_PAGES) {
      const content = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
      assert.strictEqual(/DownloadLog/.test(content), false, `DownloadLog found in ${rel}`);
      assert.strictEqual(/PurchaseEntitlement/.test(content), false, `PurchaseEntitlement found in ${rel}`);
    }
  });

  await test("7. Uniform brand spelling LEKALO ZHIIDE (zero LEKALOZHIYDE) across legal config & 5 pages", () => {
    assert.ok(legalConfigSrc.includes('brandName: "LEKALO ZHIIDE"'), "Canonical brandName required");
    assert.strictEqual(/LEKALOZHIYDE/i.test(legalConfigSrc), false);
    for (const rel of LEGAL_PAGES) {
      const content = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
      assert.strictEqual(/LEKALOZHIYDE/i.test(content), false, `Legacy typo LEKALOZHIYDE found in ${rel}`);
      assert.ok(content.includes("LEGAL_CONFIG"), `${rel} must use unified LEGAL_CONFIG`);
    }
  });

  await test("8. Seller config uses explicit honest pending status with ZERO fabricated requisites", () => {
    assert.ok(
      legalConfigSrc.includes("Реквизиты уточняются до коммерческого запуска"),
      "Explicit pending status required"
    );
    assert.ok(legalConfigSrc.includes("isVerifiedForLaunch: false"), "Must not claim verified legal status");
    assert.strictEqual(/\b\d{14}\b/.test(legalConfigSrc), false, "Must not contain fabricated 14-digit INN");
    assert.strictEqual(/\+996\s?\d{3}/.test(legalConfigSrc), false, "Must not contain fabricated KG phone");
  });

  console.log(`\nTASK 73 Legal Consent & Hygiene suite finished: ${passed}/8 passed.`);
}

runTests();
