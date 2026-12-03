import { strict as assert } from "assert";
import * as crypto from "crypto";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import fastifyCookie from "@fastify/cookie";
import { AppModule } from "../src/app.module";
import { AppExceptionFilter } from "../src/common/filters/app-exception.filter";
import { prisma } from "../src/lib/prisma";
import { PatternGeometryEngine } from "../src/modules/constructor/geometry/pattern-geometry.engine";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { TechPackService } from "../src/modules/constructor/tech-pack/tech-pack.service";
import { GarmentGeneratorCategory } from "../src/modules/constructor/geometry/generators/garment-generator.interface";
import { GOST_FEMALE_PRESETS } from "../src/modules/measurements/measurement-categories.config";
import { hashPassword } from "../src/utils/crypto";

const ALL_7_CATEGORIES: GarmentGeneratorCategory[] = [
  "SKIRT",
  "TROUSERS",
  "BODICE",
  "SLEEVE",
  "DRESS",
  "JACKET",
  "COAT",
];

async function main() {
  const adapter = new FastifyAdapter({ logger: false, bodyLimit: 55 * 1024 * 1024 });
  const app: NestFastifyApplication = await NestFactory.create(AppModule, adapter, { logger: false });
  await app.register(fastifyCookie as any);
  app.setGlobalPrefix("api/v1", { exclude: ["health", "health/ready"] });
  app.useGlobalFilters(new AppExceptionFilter());
  await app.listen(0, "127.0.0.1");

  const address = app.getHttpServer().address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const constructorService = new ConstructorService();
  const techPackService = new TechPackService(prisma);

  const ts = Date.now();
  const cleanup = {
    userIds: [] as string[],
    categoryIds: [] as string[],
    productIds: [] as string[],
    variantIds: [] as string[],
    orderIds: [] as string[],
    projectIds: [] as string[],
    profileIds: [] as string[],
  };

  let adminToken = "";
  let customerToken = "";
  let testProductId = "";
  let testProductSlug = "";
  let testVariantId = "";
  let testCategoryId = "";
  let createdOrderId = "";

  const api = async (path: string, opts: { method?: string; token?: string; body?: any } = {}) => {
    const headers: Record<string, string> = {};
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    if (opts.token) headers["Authorization"] = `Bearer ${opts.token}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method: opts.method || "GET",
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return { status: res.status, json };
  };

  const tests: Array<{ name: string; fn: () => Promise<void> }> = [
    {
      name: "1. Health & Readiness probes return ok/ready with non-secret infrastructure status",
      fn: async () => {
        const h = await api("/health");
        assert.equal(h.status, 200);
        assert.equal(h.json.status, "ok");

        const r = await api("/health/ready");
        assert.equal(r.status, 200);
        assert.equal(r.json.status, "ready");
        assert.equal(r.json.database.status, "connected");
        assert.ok(r.json.infrastructure);
      },
    },
    {
      name: "2. Customer Storefront E2E (steps 1-6): browse catalog -> register -> RBAC check -> cart -> checkout order",
      fn: async () => {
        // Seed test admin, category, product & variant
        const adminEmail = `stage26-admin-${ts}@test.local`;
        const adminPass = "AdminPass2026!";
        const adminUser = await prisma.user.create({
          data: {
            email: adminEmail,
            passwordHash: await hashPassword(adminPass),
            firstName: "Stage26",
            lastName: "Admin",
            role: "ADMIN",
            isActive: true,
          },
        });
        cleanup.userIds.push(adminUser.id);

        const adminLogin = await api("/api/v1/auth/login", {
          method: "POST",
          body: { email: adminEmail, password: adminPass },
        });
        assert.equal(adminLogin.status, 200, `Admin login failed: ${JSON.stringify(adminLogin.json)}`);
        adminToken = adminLogin.json.data?.accessToken || adminLogin.json.accessToken;
        assert.ok(adminToken, "Admin access token received");

        const cat = await prisma.category.create({
          data: { title: `Stage26 Cat ${ts}`, slug: `stage26-cat-${ts}`, isActive: true },
        });
        testCategoryId = cat.id;
        cleanup.categoryIds.push(cat.id);

        const sizeRow = (await prisma.size.findFirst({ where: { code: "44" } })) || (await prisma.size.findFirst());
        const heightRow = (await prisma.height.findFirst({ where: { code: "164-170" } })) || (await prisma.height.findFirst());
        const formatRow = (await prisma.format.findFirst({ where: { code: "A4" } })) || (await prisma.format.findFirst());
        assert.ok(sizeRow && heightRow && formatRow, "Seeded Size/Height/Format dictionaries must exist");

        const prod = await prisma.product.create({
          data: {
            categoryId: cat.id,
            title: `Stage 26 Skirt Model ${ts}`,
            slug: `stage26-skirt-${ts}`,
            description: "Тестовый товар для сквозной приёмки Stage 26",
            basePrice: 890,
            difficultyLevel: "BEGINNER",
            isActive: true,
            readinessStatus: "READY_FOR_SALE",
          },
        });
        testProductId = prod.id;
        testProductSlug = prod.slug;
        cleanup.productIds.push(prod.id);

        const variant = await prisma.productVariant.create({
          data: {
            productId: prod.id,
            sizeId: sizeRow.id,
            heightId: heightRow.id,
            formatId: formatRow.id,
            sku: `S26-SKIRT-${ts}`,
            isActive: true,
          },
        });
        testVariantId = variant.id;
        cleanup.variantIds.push(variant.id);

        // Attach a DigitalFile + FileVersion so Purchase Guard recognizes the variant as ready for sale
        const df = await prisma.digitalFile.create({
          data: {
            variantId: variant.id,
            fileType: "PATTERN",
            title: "Stage 26 Skirt Pattern A4.pdf",
            isActive: true,
          },
        });
        const fv = await prisma.fileVersion.create({
          data: {
            digitalFileId: df.id,
            versionNumber: 1,
            originalFileName: "stage26-skirt-44-a4.pdf",
            s3Bucket: "lekalojiide-pattern-files-dev",
            s3Key: `tests/stage26-${ts}.pdf`,
            fileSizeBytes: 12345,
            mimeType: "application/pdf",
            checksumSha256: crypto.createHash("sha256").update("stage26-test").digest("hex"),
          },
        });
        await prisma.digitalFile.update({
          where: { id: df.id },
          data: { currentVersionId: fv.id },
        });

        // Step 1-2: Client opens catalog & views product
        const catalogRes = await api("/api/v1/catalog/products");
        assert.equal(catalogRes.status, 200);
        const prodRes = await api(`/api/v1/catalog/products/${testProductSlug}`);
        assert.equal(prodRes.status, 200);

        // Step 3: Client registers
        const custEmail = `stage26-client-${ts}@test.local`;
        const regRes = await api("/api/v1/auth/register", {
          method: "POST",
          body: {
            email: custEmail,
            password: "ClientPass2026!",
            firstName: "Aida",
            lastName: "Testova",
          },
        });
        assert.equal(regRes.status, 201, `Customer register failed: ${JSON.stringify(regRes.json)}`);
        customerToken = regRes.json.data?.accessToken || regRes.json.accessToken;
        const custId = regRes.json.data?.user?.id || regRes.json.user?.id;
        if (custId) cleanup.userIds.push(custId);

        // RBAC check: customer MUST be blocked from admin orders & constructor
        const rbacOrders = await api("/api/v1/admin/orders", { token: customerToken });
        assert.equal(rbacOrders.status, 403, "Customer must get 403 on /admin/orders");
        const rbacConstructor = await api("/api/v1/constructor/projects", { token: customerToken });
        assert.equal(rbacConstructor.status, 403, "Customer must get 403 on /constructor/projects");

        // Step 4: Client adds variant to cart
        const addCart = await api("/api/v1/cart/items", {
          method: "POST",
          token: customerToken,
          body: { variantId: testVariantId, quantity: 1 },
        });
        assert.ok(addCart.status === 200 || addCart.status === 201, `Cart add failed: ${JSON.stringify(addCart.json)}`);

        // Step 5-6: Client checks out and receives order with PENDING_PAYMENT status
        const checkout = await api("/api/v1/orders", {
          method: "POST",
          token: customerToken,
          body: {
            customerEmail: custEmail,
            customerName: "Aida Testova",
            customerPhone: "+996700000001",
          },
        });
        assert.ok(checkout.status === 200 || checkout.status === 201, `Order create failed: ${JSON.stringify(checkout.json)}`);
        const orderObj = checkout.json.data?.order || checkout.json.data || checkout.json;
        createdOrderId = orderObj.orderId || orderObj.id;
        assert.ok(createdOrderId, `Order ID returned, got: ${JSON.stringify(checkout.json)}`);
        cleanup.orderIds.push(createdOrderId);
        assert.equal(orderObj.status, "PENDING", "New unpaid order must be PENDING");
      },
    },
    {
      name: "3. Admin Order & Product Management E2E (steps 7-8): admin sees order and updates product",
      fn: async () => {
        const ordersRes = await api("/api/v1/admin/orders", { token: adminToken });
        assert.equal(ordersRes.status, 200);
        const items = ordersRes.json.data?.items || ordersRes.json.data || [];
        assert.ok(
          items.some((o: any) => o.id === createdOrderId),
          "Admin must see customer's newly created order"
        );

        const patchProd = await api(`/api/v1/admin/products/${testProductId}`, {
          method: "PUT",
          token: adminToken,
          body: { basePrice: 950 },
        });
        assert.equal(patchProd.status, 200, `Admin product update failed: ${JSON.stringify(patchProd.json)}`);
      },
    },
    {
      name: "4. All 7 Garment Generators Audit (SKIRT, TROUSERS, BODICE, SLEEVE, DRESS, JACKET, COAT): CAD, Grading 40-54, PDF/DXF & Tech Pack parity",
      fn: async () => {
        // Step 9: Create individual MeasurementProfile via HTTP
        const gost44 = GOST_FEMALE_PRESETS.find((p) => p.sizeCode === "44") || GOST_FEMALE_PRESETS[0];
        const profRes = await api("/api/v1/measurements/profiles", {
          method: "POST",
          token: adminToken,
          body: {
            name: `Stage 26 Client Profile ${ts}`,
            unit: "MM",
            bodyType: "STANDARD",
            measurements: { ...gost44.measurementsMm },
          },
        });
        assert.equal(profRes.status, 201, `MeasurementProfile create failed: ${JSON.stringify(profRes.json)}`);
        const profileId = profRes.json.data.id;
        cleanup.profileIds.push(profileId);

        for (const category of ALL_7_CATEGORIES) {
          const project = await constructorService.createProject({
            title: `Stage 26 ${category} Audit ${ts}`,
            category,
            constructionType: "PARAMETRIC",
            baseSize: "44",
            baseHeight: "164-170",
            measurementProfileId: profileId,
          });
          cleanup.projectIds.push(project.id);

          // Draft garment via universal registry
          const drafted = await constructorService.draftUniversalGarment(project.id, {
            category,
            measurementProfileId: profileId,
            replaceExistingPieces: true,
          });
          assert.ok(drafted.pieces.length >= 1, `${category}: must generate pattern pieces`);

          // Verify every piece geometry (closed, >= 3 points, 0 self-intersections)
          for (const piece of drafted.pieces) {
            const pts = (piece.geometryJson as any)?.points || [];
            assert.ok(pts.length >= 3, `${category}/${piece.name}: >= 3 points`);
            assert.equal(
              PatternGeometryEngine.hasSelfIntersections(pts),
              false,
              `${category}/${piece.name}: must have 0 self-intersections`
            );
          }

          // Auto-grade 40-54
          const graded: any = await constructorService.autoGradeProject(project.id, {
            sizeGridName: "WOMENS_RU_40_54",
            baseSize: "44",
            heightCode: "164-170",
            persistRules: true,
          });
          assert.equal(
            graded.sizeGrid.length,
            8,
            `${category}: must grade 8 sizes (40-54), got ${graded.sizeGrid?.length}`
          );

          // Multi-size 1:1 PDF A4 + ASTM DXF export
          const pdfExp: any = await constructorService.exportMultiSizeProject(project.id, {
            format: "PDF_A4",
            sizeCodes: ["42", "44", "48"],
          });
          const pdfStr = Buffer.from(pdfExp.base64, "base64").toString("latin1");
          assert.ok(pdfStr.startsWith("%PDF-1.4"), `${category}: valid PDF 1.4`);

          const dxfExp: any = await constructorService.exportMultiSizeProject(project.id, {
            format: "DXF",
            sizeCodes: ["42", "44", "48"],
          });
          const dxfStr = dxfExp.content || Buffer.from(dxfExp.base64, "base64").toString("latin1");
          assert.ok(dxfStr.includes("ENTITIES") && dxfStr.includes("EOF"), `${category}: valid ASTM DXF`);

          // Tech Pack parity check
          const tpPdf = await techPackService.generateTechPackPdf(project.id);
          assert.equal(
            tpPdf.doc.cutPieces.length,
            drafted.pieces.length,
            `${category}: Tech Pack cutPieces must match drafted pieces`
          );
          assert.equal(tpPdf.doc.productionStatus, "ALGORITHMIC_VERIFIED");
          assert.ok(tpPdf.pdfBuffer.toString("latin1").startsWith("%PDF-1.4"));
        }
      },
    },
    {
      name: "5. XPBD 3D Cloth Simulation & Production Gatekeeper Enforcement (steps 10-11): blocks active publish of unverified garment",
      fn: async () => {
        // Use the first created SKIRT project
        const skirtProjectId = cleanup.projectIds[0];
        assert.ok(skirtProjectId);

        const simRes = await api(`/api/v1/constructor/projects/${skirtProjectId}/simulation`, {
          method: "POST",
          token: adminToken,
          body: {
            enginePreference: "XPBD_CLOTH_SOLVER",
            materialCode: "WOOL",
            quality: "LOW",
            frames: 22,
            substeps: 3,
            includeAvatarInGlb: true,
          },
        });
        assert.equal(simRes.status, 201, `XPBD simulation HTTP failed: ${JSON.stringify(simRes.json)}`);
        const sim = simRes.json.data;
        assert.equal(sim.isRealPhysics, true);
        assert.equal(sim.engineType, "XPBD_CLOTH_SOLVER");
        assert.equal(sim.diagnostics.isStable, true);
        assert.ok(sim.glbBase64 && sim.strainGlbBase64);

        // Verify status is DIGITALLY_SIMULATED, strictly NOT PHYSICALLY_VERIFIED
        const tpRes = await api(`/api/v1/constructor/projects/${skirtProjectId}/tech-pack`, {
          token: adminToken,
        });
        assert.equal(tpRes.status, 200);
        assert.equal(tpRes.json.data.productionStatus, "DIGITALLY_SIMULATED");
        assert.equal(tpRes.json.data.statusBreakdown.hasPhysicalVerification, false);

        // Step 11: Gatekeeper MUST block active store publication of unverified garment!
        const blockedPub = await api(`/api/v1/constructor/projects/${skirtProjectId}/publish`, {
          method: "POST",
          token: adminToken,
          body: {
            categoryId: testCategoryId,
            title: "Unverified Skirt Attempt",
            description: "Should be blocked by Production Gatekeeper",
            basePrice: 800,
            sizeCodes: ["42", "44", "46"],
            publishAsActive: true,
            confirmPublish: true,
          },
        });
        assert.equal(
          blockedPub.status,
          400,
          `Gatekeeper MUST return 400 for active publish without PHYSICALLY_VERIFIED, got ${blockedPub.status}`
        );
      },
    },
  ];

  let passed = 0;
  try {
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
  } finally {
    // Thorough cleanup of all test data
    for (const pid of cleanup.projectIds) {
      await prisma.simulationRun.deleteMany({ where: { projectId: pid } });
      await prisma.gradingRule.deleteMany({ where: { projectId: pid } });
      await prisma.gradedPieceRevision.deleteMany({ where: { projectId: pid } });
      await prisma.patternPiece.deleteMany({ where: { projectId: pid } });
      await prisma.constructorAuditLog.deleteMany({ where: { projectId: pid } });
      await prisma.garmentProject.delete({ where: { id: pid } }).catch(() => {});
    }
    for (const profId of cleanup.profileIds) {
      await prisma.measurementProfile.delete({ where: { id: profId } }).catch(() => {});
    }
    for (const oid of cleanup.orderIds) {
      await prisma.orderItem.deleteMany({ where: { orderId: oid } });
      await prisma.payment.deleteMany({ where: { orderId: oid } });
      await prisma.order.delete({ where: { id: oid } }).catch(() => {});
    }
    for (const uid of cleanup.userIds) {
      const userOrders = await prisma.order.findMany({ where: { userId: uid } });
      for (const uo of userOrders) {
        await prisma.orderItem.deleteMany({ where: { orderId: uo.id } });
        await prisma.payment.deleteMany({ where: { orderId: uo.id } });
        await prisma.order.delete({ where: { id: uo.id } }).catch(() => {});
      }
      await prisma.cartItem.deleteMany({ where: { cart: { userId: uid } } });
      await prisma.cart.deleteMany({ where: { userId: uid } });
      await prisma.userSession.deleteMany({ where: { userId: uid } });
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
    for (const vid of cleanup.variantIds) {
      const dfs = await prisma.digitalFile.findMany({ where: { variantId: vid } });
      for (const df of dfs) {
        await prisma.digitalFile.update({ where: { id: df.id }, data: { currentVersionId: null } }).catch(() => {});
        await prisma.fileVersion.deleteMany({ where: { digitalFileId: df.id } });
        await prisma.digitalFile.delete({ where: { id: df.id } }).catch(() => {});
      }
      await prisma.productVariant.delete({ where: { id: vid } }).catch(() => {});
    }
    for (const prodId of cleanup.productIds) {
      await prisma.product.delete({ where: { id: prodId } }).catch(() => {});
    }
    for (const cid of cleanup.categoryIds) {
      await prisma.category.delete({ where: { id: cid } }).catch(() => {});
    }
    await app.close();
    await prisma.$disconnect();
  }

  console.log(`\nStage 26 Final Acceptance E2E Suite: ${passed}/${tests.length} passed.`);
  if (passed !== tests.length) process.exit(1);
}

main();
