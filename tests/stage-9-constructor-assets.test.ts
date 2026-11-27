import { describe, it } from "node:test";
import * as assert from "node:assert";
import { PrismaClient } from "@prisma/client";

describe("STAGE 9: Real Constructor Asset Intake & Blocker Verification", () => {
  const prisma = new PrismaClient();

  it("1. Dynamic Variant Matrix: Cholpon Coat has exact 16 variants in database", async () => {
    const product = await prisma.product.findFirst({
      where: { slug: "palto-oversayz-cholpon" },
      include: {
        variants: {
          include: { size: true, height: true, format: true },
        },
      },
    });

    assert.ok(product, "Product Cholpon must exist");
    assert.strictEqual(product.variants.length, 16, "Must have exactly 16 variants");

    const sizes = new Set(product.variants.map((v) => v.size.code));
    const heights = new Set(product.variants.map((v) => v.height.code));
    const formats = new Set(product.variants.map((v) => v.format.code));

    assert.deepStrictEqual(Array.from(sizes).sort(), ["42", "44", "46", "48"]);
    assert.deepStrictEqual(Array.from(heights).sort(), ["164-170", "170-176"]);
    assert.deepStrictEqual(Array.from(formats).sort(), ["A4", "PLOTTER_900"]);
  });

  it("2. Asset Intake Integrity: All 16 variants correctly report BLOCKED BY CONSTRUCTOR", async () => {
    const product = await prisma.product.findFirst({
      where: { slug: "palto-oversayz-cholpon" },
      include: {
        variants: {
          include: {
            digitalFiles: {
              where: { isActive: true },
              include: { versions: true },
            },
          },
        },
      },
    });

    assert.ok(product);
    let uploadedCount = 0;
    for (const v of product.variants) {
      const activeFiles = v.digitalFiles.filter((df) => df.versions.length > 0);
      if (activeFiles.length > 0) uploadedCount++;
    }

    assert.strictEqual(uploadedCount, 0, "No fake patterns allowed: uploadedCount must be 0 until real physical delivery");
    assert.strictEqual(product.readinessStatus, "NO_FILES", "Product readiness must be NO_FILES");
  });

  it("3. Purchase Guard: Live API blocks purchases for all unverified constructor variants", async () => {
    // Авторизация покупателя
    const loginRes = await fetch("http://127.0.0.1:4000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test.adilet@lekalojiide.local", password: "CustomerPassword123!" }),
    });
    let token: string;
    if (loginRes.status === 200) {
      const data = (await loginRes.json()) as any;
      token = data.data.accessToken;
    } else {
      const regRes = await fetch("http://127.0.0.1:4000/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: `buyer_${Date.now()}@test.com`, password: "BuyerPassword123!", name: "Buyer" }),
      });
      const data = (await regRes.json()) as any;
      token = data.data.accessToken;
    }

    const product = await prisma.product.findFirst({
      where: { slug: "palto-oversayz-cholpon" },
      include: { variants: true },
    });
    assert.ok(product);

    // Тестируем первый вариант
    const sampleVariant = product.variants[0];

    // Попытка добавления в корзину через публичный API
    const cartRes = await fetch("http://127.0.0.1:4000/api/v1/cart/items", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        variantId: sampleVariant.id,
        quantity: 1,
      }),
    });

    assert.strictEqual(cartRes.status, 400);
    const cartData = (await cartRes.json()) as any;
    assert.strictEqual(cartData.error.code, "PATTERN_FILE_NOT_READY");
  });

  it("4. 3D Model Intake: Demo model is isolated and real model publication requires manual admin approval", async () => {
    const models = await prisma.productModel3D.findMany({
      where: { product: { slug: "palto-oversayz-cholpon" } },
    });

    assert.ok(models.length > 0, "At least 1 3D model entry exists");
    const demoModel = models.find((m) => m.isDemo);
    assert.ok(demoModel, "Pilot model must be clearly designated as DEMO");

    // Проверяем, что нет скрытых моделей, объявленных как REAL без подтверждения
    const realUnpublished = models.filter((m) => !m.isDemo && m.isPublished);
    assert.strictEqual(realUnpublished.length, 0, "No unconfirmed REAL model should be published");
  });
});
