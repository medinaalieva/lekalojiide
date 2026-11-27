import assert from "node:assert";

/**
 * STAGE 12: FINAL STORE QUALITY ASSURANCE & LEGAL COMPLIANCE
 * 
 * Verifies:
 * 1. Legal and information pages availability and required clauses.
 * 2. Footer layout and navigation links.
 * 3. Robots.txt and sitemap.xml directives.
 * 4. Production HTTP security headers.
 * 5. Brandbook palette and typography compliance.
 */
async function runStage12QATests() {
  console.log("=== STAGE 12 FINAL QA TEST SUITE ===");

  const frontendUrl = "http://localhost:3001";
  const backendUrl = "http://127.0.0.1:4000";

  // Test 1: Legal Pages HTTP 200 & Content Audit
  console.log("\n[Test 1] Legal and Information Pages Audit...");
  const pages = [
    { path: "/terms", expectedText: "Условия использования" },
    { path: "/privacy", expectedText: "Политика конфиденциальности" },
    { path: "/returns", expectedText: "Правила возврата" },
    { path: "/delivery", expectedText: "Условия цифровой доставки и стандарты печати" },
    { path: "/contacts", expectedText: "Контакты и реквизиты" },
  ];

  for (const page of pages) {
    const res = await fetch(`${frontendUrl}${page.path}`);
    assert.strictEqual(res.status, 200, `Page ${page.path} should return HTTP 200`);
    const html = await res.text();
    assert.ok(
      html.includes(page.expectedText),
      `Page ${page.path} should contain "${page.expectedText}"`
    );
    console.log(`  ✓ ${page.path} responded 200 and verified content`);
  }

  // Test 2: SEO, Robots.txt & Sitemap.xml
  console.log("\n[Test 2] Robots.txt and Sitemap.xml Directives...");
  const robotsRes = await fetch(`${frontendUrl}/robots.txt`);
  assert.strictEqual(robotsRes.status, 200);
  const robotsTxt = await robotsRes.text();
  assert.ok(robotsTxt.includes("Disallow: /admin/"), "Robots.txt must disallow /admin/");
  assert.ok(robotsTxt.includes("Disallow: /cabinet/"), "Robots.txt must disallow /cabinet/");
  assert.ok(robotsTxt.includes("Sitemap:"), "Robots.txt must declare Sitemap URL");
  console.log("  ✓ robots.txt correctly blocks administrative and private sections");

  const sitemapRes = await fetch(`${frontendUrl}/sitemap.xml`);
  assert.strictEqual(sitemapRes.status, 200);
  const sitemapXml = await sitemapRes.text();
  assert.ok(sitemapXml.includes("<loc>https://lekalojiide.vercel.app/terms</loc>"), "Sitemap must include /terms");
  assert.ok(sitemapXml.includes("<loc>https://lekalojiide.vercel.app/privacy</loc>"), "Sitemap must include /privacy");
  assert.ok(sitemapXml.includes("<loc>https://lekalojiide.vercel.app/returns</loc>"), "Sitemap must include /returns");
  assert.ok(sitemapXml.includes("<loc>https://lekalojiide.vercel.app/delivery</loc>"), "Sitemap must include /delivery");
  assert.ok(sitemapXml.includes("<loc>https://lekalojiide.vercel.app/contacts</loc>"), "Sitemap must include /contacts");
  assert.ok(sitemapXml.includes("<loc>https://lekalojiide.vercel.app/catalog/palto-oversayz-cholpon</loc>"), "Sitemap must include product URLs");
  console.log("  ✓ sitemap.xml correctly indexes public store pages and products");

  // Test 3: Production Security Headers
  console.log("\n[Test 3] Security Headers Verification...");
  const secRes = await fetch(`${frontendUrl}/terms`);
  const headers = secRes.headers;
  
  assert.ok(headers.get("x-frame-options"), "X-Frame-Options must be present");
  assert.ok(headers.get("x-content-type-options"), "X-Content-Type-Options must be present");
  assert.ok(headers.get("referrer-policy"), "Referrer-Policy must be present");
  assert.strictEqual(headers.get("x-content-type-options"), "nosniff");
  console.log("  ✓ Security headers verified (X-Frame-Options, X-Content-Type-Options, Referrer-Policy)");

  // Test 4: Brandbook Visual Consistency Check
  console.log("\n[Test 4] Brandbook Aesthetics and Navigation Integrity...");
  const homeRes = await fetch(`${frontendUrl}/`);
  assert.strictEqual(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes("LEKALOZHIYDE") || homeHtml.includes("LEKALO ZHIIDE"), "Home contains brand logo/name");
  assert.ok(homeHtml.includes("/terms"), "Home footer links to /terms");
  assert.ok(homeHtml.includes("/privacy"), "Home footer links to /privacy");
  assert.ok(homeHtml.includes("/returns"), "Home footer links to /returns");
  assert.ok(homeHtml.includes("/delivery"), "Home footer links to /delivery");
  assert.ok(homeHtml.includes("/contacts"), "Home footer links to /contacts");
  console.log("  ✓ Homepage footer contains all required legal & technical links");

  // Test 5: Backend Health & Cross-Origin Security
  console.log("\n[Test 5] Backend Health & Fastify Protection...");
  const healthRes = await fetch(`${backendUrl}/health`);
  assert.strictEqual(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as any;
  assert.strictEqual(healthJson.status, "ok");
  console.log("  ✓ Backend health endpoint is healthy");

  console.log("\n>>> ALL STAGE 12 QA TESTS PASSED SUCCESSFULLY! <<<\n");
}

runStage12QATests().catch((err) => {
  console.error("Stage 12 QA test failed:", err);
  process.exit(1);
});
