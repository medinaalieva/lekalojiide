import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { assertTestEnvironmentSafe } from "../src/utils/test-data-guard";

function walkTsxFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkTsxFiles(full, out);
    else if (ent.name.endsWith(".tsx") || ent.name.endsWith(".ts")) out.push(full);
  }
  return out;
}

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
  assertTestEnvironmentSafe("tests/task-74-brand-and-auth-refresh.test.ts");
  console.log("=== TASK 74: GLOBAL BRAND UNIFICATION & AUTH REFRESH EMPTY-BODY FIX SUITE ===");

  await test("1. Zero legacy LEKALOZHIYDE spelling remains across frontend/src/app and frontend/src/components", () => {
    const files = [
      ...walkTsxFiles(path.join(process.cwd(), "frontend/src/app")),
      ...walkTsxFiles(path.join(process.cwd(), "frontend/src/components")),
    ];
    const offenders: string[] = [];
    for (const f of files) {
      const content = fs.readFileSync(f, "utf8");
      if (/LEKALOZHIYDE/i.test(content)) {
        offenders.push(path.relative(process.cwd(), f));
      }
    }
    assert.deepStrictEqual(offenders, [], `Found legacy LEKALOZHIYDE in: ${offenders.join(", ")}`);
  });

  await test("2. Shared Logo, RootLayout, HomePage, CatalogPage, ProductPage and 5 legal pages use LEGAL_CONFIG.brandName", () => {
    const required = [
      "frontend/src/components/ui/Logo.tsx",
      "frontend/src/app/layout.tsx",
      "frontend/src/app/page.tsx",
      "frontend/src/app/catalog/page.tsx",
      "frontend/src/app/catalog/[slug]/page.tsx",
      "frontend/src/app/terms/page.tsx",
      "frontend/src/app/privacy/page.tsx",
      "frontend/src/app/delivery/page.tsx",
      "frontend/src/app/returns/page.tsx",
      "frontend/src/app/contacts/page.tsx",
    ];
    for (const rel of required) {
      const content = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
      assert.ok(content.includes("LEGAL_CONFIG.brandName"), `${rel} must reference LEGAL_CONFIG.brandName`);
    }
  });

  await test("3. auth-context.tsx sends '{}' JSON body for /api/v1/auth/refresh and /api/v1/auth/logout", () => {
    const authSrc = fs.readFileSync(
      path.join(process.cwd(), "frontend/src/lib/auth-context.tsx"),
      "utf8"
    );
    assert.ok(
      authSrc.includes('"/api/v1/auth/refresh", {}'),
      "POST /api/v1/auth/refresh must pass {} so Fastify JSON parser never throws 400 empty body"
    );
    assert.ok(
      authSrc.includes('"/api/v1/auth/logout", {}'),
      "POST /api/v1/auth/logout must pass {} so Fastify JSON parser never throws 400 empty body"
    );
    assert.strictEqual(
      authSrc.includes('"/api/v1/auth/refresh")'),
      false,
      "Empty-body call to /api/v1/auth/refresh must not exist"
    );
  });

  await test("4. auth-context.tsx handles refresh errors without retry loops and preserves 5xx visibility", () => {
    const authSrc = fs.readFileSync(
      path.join(process.cwd(), "frontend/src/lib/auth-context.tsx"),
      "utf8"
    );
    // Single refresh attempt inside catch (err.status === 401), followed by clearing stale token and returning
    const refreshCalls = (authSrc.match(/\/api\/v1\/auth\/refresh/g) || []).length;
    assert.strictEqual(refreshCalls, 1, "Refresh endpoint should be called in exactly one guarded place");
    assert.ok(
      authSrc.includes('console.error("Auth refresh failed:", refreshErr)'),
      "5xx/network refresh errors must remain visible"
    );
    assert.ok(
      authSrc.includes('localStorage.removeItem("lekalo_token")'),
      "Failed refresh must clear stale token to prevent repeated 401 loops"
    );
  });

  await test("5. api.ts serializes {} as '{}' when passed to api.post", () => {
    const apiSrc = fs.readFileSync(
      path.join(process.cwd(), "frontend/src/lib/api.ts"),
      "utf8"
    );
    assert.ok(
      apiSrc.includes("body: body ? JSON.stringify(body) : undefined"),
      "api.post serializes truthy {} into '{}' JSON body"
    );
  });

  console.log(`\nTASK 74 Brand Unification & Auth Refresh suite finished: ${passed}/5 passed.`);
}

runTests();
