import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { CatalogService } from "../src/modules/catalog/catalog.service";
import {
  assertTestEnvironmentSafe,
  isTestOrE2EProduct,
  E2E_FIXTURE_SLUG_PREFIXES,
} from "../src/utils/test-data-guard";

const prisma = new PrismaClient();
const catalogService = new CatalogService(undefined, prisma);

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
  assertTestEnvironmentSafe("tests/task-61-ux-isolation-safety.test.ts");
  console.log("=== TASK 61: GUEST 401, MOBILE REGISTER UX, TEST ISOLATION & CATALOG SAFETY ===");

  try {
    await test("1. assertTestEnvironmentSafe blocks NODE_ENV=production", () => {
      assert.throws(
        () =>
          assertTestEnvironmentSafe("seed-test", {
            NODE_ENV: "production",
            DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
          }),
        /TEST_ENV_FORBIDDEN_IN_PRODUCTION/
      );
    });

    await test("2. assertTestEnvironmentSafe blocks non-local DB host and allows localhost", () => {
      assert.throws(
        () =>
          assertTestEnvironmentSafe("seed-test", {
            NODE_ENV: "development",
            DATABASE_URL: "postgresql://user:pass@ep-prod-db.neon.tech:5432/lekalo",
          }),
        /TEST_DB_NOT_LOCAL/
      );
      assert.doesNotThrow(() =>
        assertTestEnvironmentSafe("seed-test", {
          NODE_ENV: "development",
          DATABASE_URL: "postgresql://user:pass@localhost:5432/lekalo_zhiide",
        })
      );
    });

    await test("3. isTestOrE2EProduct detects all E2E fixtures and never flags Cholpon", () => {
      assert.strictEqual(
        isTestOrE2EProduct({
          slug: "palto-oversayz-cholpon",
          title: "Пальто оверсайз «Чолпон» (Лимитированная серия)",
          category: { slug: "zhakety-verkhnyaya-odezhda", title: "Жакеты и пальто" },
        }),
        false
      );
      for (const prefix of E2E_FIXTURE_SLUG_PREFIXES) {
        assert.strictEqual(
          isTestOrE2EProduct({ slug: `${prefix}12345`, title: "Fixture" }),
          true,
          `Expected prefix ${prefix} to be detected as test product`
        );
      }
    });

    await test("4. Public catalog hides leaked E2E fixtures and keeps real Cholpon visible", async () => {
      const publicCatalog = await catalogService.getProducts({ page: 1, limit: 100, sort: "newest" }, true);
      const slugs = publicCatalog.items.map((p: any) => p.slug);
      assert.ok(slugs.includes("palto-oversayz-cholpon"), "Real product Cholpon must remain visible");
      for (const s of slugs) {
        const isFixture = E2E_FIXTURE_SLUG_PREFIXES.some((prefix) => s.startsWith(prefix));
        assert.strictEqual(isFixture, false, `E2E fixture "${s}" must NOT appear in public catalog`);
      }

      const publicCategories = await catalogService.getCategories(false);
      for (const c of publicCategories) {
        assert.strictEqual(
          c.slug.startsWith("task51-cat-") || c.slug.startsWith("t54-cat-") || c.slug.startsWith("test-cat-e2e-"),
          false,
          `E2E category "${c.slug}" must NOT appear in public categories`
        );
      }
    });

    await test("5. Direct public URL to an E2E fixture returns PRODUCT_NOT_FOUND (404)", async () => {
      const anyFixture = await prisma.product.findFirst({
        where: {
          OR: E2E_FIXTURE_SLUG_PREFIXES.map((prefix) => ({ slug: { startsWith: prefix } })),
        },
        select: { slug: true },
      });
      if (anyFixture) {
        await assert.rejects(
          () => catalogService.getProductBySlug(anyFixture.slug, true),
          (err: any) => err?.code === "PRODUCT_NOT_FOUND"
        );
      }
    });

    await test("6. Active real Cholpon without verified files/instruction is blocked by Purchase Guard", async () => {
      const cholpon: any = await catalogService.getProductBySlug("palto-oversayz-cholpon", true);
      assert.strictEqual(cholpon.slug, "palto-oversayz-cholpon");
      assert.strictEqual(cholpon.bundleAvailability?.isAvailable, false);
      assert.ok(
        cholpon.bundleAvailability?.reason === "MISSING_INSTRUCTIONS" ||
          cholpon.bundleAvailability?.reason === "NO_DIGITAL_FILE" ||
          cholpon.bundleAvailability?.reason === "PATTERN_FILE_NOT_READY"
      );
      for (const v of cholpon.variants) {
        assert.strictEqual(v.isAvailable, false, `Variant ${v.sku} without verified files must be unavailable`);
      }
    });

    await test("7. Frontend Guest 401 handling validates token before exposing it and preserves 5xx errors", () => {
      const authSrc = fs.readFileSync(
        path.join(process.cwd(), "frontend/src/lib/auth-context.tsx"),
        "utf8"
      );
      const cartSrc = fs.readFileSync(
        path.join(process.cwd(), "frontend/src/lib/cart-context.tsx"),
        "utf8"
      );
      // AuthContext validates savedToken before setToken
      assert.ok(
        !authSrc.includes('if (savedToken) {\n      setToken(savedToken);'),
        "AuthContext must not eagerly expose unvalidated savedToken"
      );
      assert.ok(
        authSrc.includes('console.error("Failed to verify user session:"'),
        "AuthContext must preserve visibility of real 5xx/network errors"
      );
      // CartContext waits for authLoading === false && token && user, silences expected 401 only
      assert.ok(cartSrc.includes("if (authLoading) return;"), "CartProvider must wait for authLoading");
      assert.ok(cartSrc.includes("if (token && user)"), "CartProvider must require validated user");
      assert.ok(cartSrc.includes("if (err?.status === 401)"), "CartProvider must handle expected 401 quietly");
      assert.ok(
        cartSrc.includes('console.error("Failed to load user cart:"'),
        "CartProvider must keep 5xx/network errors visible"
      );
    });

    await test("8. Mobile /register UX uses non-clipping placeholder, touch targets & mobile keyboards", () => {
      const regSrc = fs.readFileSync(
        path.join(process.cwd(), "frontend/src/app/register/page.tsx"),
        "utf8"
      );
      assert.ok(
        !regSrc.includes('placeholder="Минимум 8 символов (A-Z, a-z, 0-9)"'),
        "Long clipping password placeholder must be removed"
      );
      assert.ok(regSrc.includes('placeholder="Минимум 8 символов"'), "Short password placeholder expected");
      assert.ok(regSrc.includes('inputMode="email"'), "Email mobile keyboard required");
      assert.ok(regSrc.includes('inputMode="tel"'), "Tel mobile keyboard required");
      assert.ok(regSrc.includes('autoComplete="new-password"'), "Password autofill attribute required");
      assert.ok(regSrc.includes("min-h-[44px]"), "Accessible 44px touch targets required");
      assert.ok(regSrc.includes("grid-cols-1 sm:grid-cols-2"), "Responsive single-column mobile name fields");
    });

    console.log(`\nTASK 61 UX, Guest Error Handling & Isolation suite finished: ${passed}/8 passed.`);
  } finally {
    await prisma.$disconnect();
  }
}

runTests();
