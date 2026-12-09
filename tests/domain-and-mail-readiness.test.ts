import test from "node:test";
import * as assert from "node:assert/strict";
import { getAllowedOrigins, isAllowedOrigin } from "../src/config/http.config";
import { isCustomMailDomainConfigured } from "../src/modules/auth/mail.service";
import { HealthService } from "../src/modules/health/health.service";
import { resolvePublicSiteUrl } from "../frontend/src/lib/site-url";

test("1. Custom domain CORS/CSRF: FRONTEND_URL / NEXT_PUBLIC_SITE_URL auto-allow apex and www pair while blocking localhost in prod", () => {
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: "production",
    FRONTEND_URL: "https://lekalojiide.com/",
    NEXT_PUBLIC_SITE_URL: "https://www.lekalozhiide.kg",
    ALLOWED_ORIGINS: "http://localhost:3000, *",
  };

  const origins = getAllowedOrigins(env);
  assert.ok(origins.includes("https://lekalojiide.com"));
  assert.ok(origins.includes("https://www.lekalojiide.com"));
  assert.ok(origins.includes("https://www.lekalozhiide.kg"));
  assert.ok(origins.includes("https://lekalozhiide.kg"));
  assert.strictEqual(isAllowedOrigin("https://lekalojiide.com", env), true);
  assert.strictEqual(isAllowedOrigin("https://www.lekalojiide.com", env), true);
  assert.strictEqual(isAllowedOrigin("http://localhost:3000", env), false);
  assert.strictEqual(isAllowedOrigin("https://evil.example", env), false);
});

test("2. Resend mail domain readiness: distinguishes onboarding@resend.dev from verified custom domain sender", () => {
  assert.strictEqual(
    isCustomMailDomainConfigured({ RESEND_API_KEY: "", MAIL_FROM: "LEKALO ZHIIDE <no-reply@lekalojiide.com>" }),
    false
  );
  assert.strictEqual(
    isCustomMailDomainConfigured({
      RESEND_API_KEY: "re_test_key",
      MAIL_FROM: "LEKALO ZHIIDE <onboarding@resend.dev>",
    }),
    false
  );
  assert.strictEqual(
    isCustomMailDomainConfigured({
      RESEND_API_KEY: "re_test_key",
      MAIL_FROM: "LEKALO ZHIIDE <no-reply@lekalojiide.com>",
    }),
    true
  );
});

test("3. HealthService.checkReadiness: reports mailCustomDomainConfigured accurately without leaking MAIL_FROM", async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFrom = process.env.MAIL_FROM;
  const prismaMock: any = { client: { $queryRaw: async () => [{ "?column?": 1 }] } };
  const health = new HealthService(prismaMock);

  try {
    process.env.RESEND_API_KEY = "re_dummy_key";
    process.env.MAIL_FROM = "LEKALO ZHIIDE <onboarding@resend.dev>";
    const sandboxRes = await health.checkReadiness();
    assert.strictEqual(sandboxRes.infrastructure?.mailConfigured, true);
    assert.strictEqual(sandboxRes.infrastructure?.mailCustomDomainConfigured, false);
    assert.strictEqual(JSON.stringify(sandboxRes).includes("onboarding@resend.dev"), false);

    process.env.MAIL_FROM = "LEKALO ZHIIDE <no-reply@lekalojiide.com>";
    const customRes = await health.checkReadiness();
    assert.strictEqual(customRes.infrastructure?.mailConfigured, true);
    assert.strictEqual(customRes.infrastructure?.mailCustomDomainConfigured, true);
    assert.strictEqual(JSON.stringify(customRes).includes("no-reply@lekalojiide.com"), false);
  } finally {
    if (prevKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
    if (prevFrom === undefined) delete process.env.MAIL_FROM;
    else process.env.MAIL_FROM = prevFrom;
  }
});

test("4. Frontend resolvePublicSiteUrl: normalizes trailing slashes, prepends https, and blocks localhost in prod", () => {
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "production";
    assert.strictEqual(
      resolvePublicSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://lekalojiide.com///" }),
      "https://lekalojiide.com"
    );
    assert.strictEqual(
      resolvePublicSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "lekalojiide.com" }),
      "https://lekalojiide.com"
    );
    assert.strictEqual(
      resolvePublicSiteUrl({ NEXT_PUBLIC_SITE_URL: "http://localhost:3001" }),
      "https://lekalojiide.vercel.app"
    );
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  }
});
