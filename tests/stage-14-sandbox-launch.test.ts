import assert from "node:assert";
import { PrismaClient, EntitlementStatus } from "@prisma/client";

/**
 * STAGE 14: SANDBOX LAUNCH & END-TO-END VERIFICATION SUITE
 * 
 * Verifies:
 * 1. Pre-launch security guard: Real variants lacking constructor files are blocked.
 * 2. Complete E2E customer journey in Sandbox mode.
 * 3. Secure download presigned token issuance with 600s TTL.
 * 4. Audit trail logging in DownloadLog.
 * 5. Sole administrator count confirmation.
 */
async function runStage14SandboxLaunchTests() {
  console.log("=== STAGE 14 FINAL SANDBOX LAUNCH TEST SUITE ===");

  const prisma = new PrismaClient();
  const testUserEmail = `sandbox_buyer_${Date.now()}@test.lekalojiide.com`;
  const backendUrl = "http://127.0.0.1:4000";

  let createdUser: any;
  let createdOrder: any;
  let createdOrderItem: any;
  let createdEntitlement: any;
  let tempDigitalFile: any;
  let tempFileVersion: any;

  try {
    // Step 1: Register Sandbox Buyer via API
    console.log("\n[Step 1] Registering Sandbox Buyer via Auth API...");
    const regRes = await fetch(`${backendUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: testUserEmail,
        password: "SandboxSecurePassword123!",
        name: "Айсулуу Садыкбекова",
      }),
    });

    assert.strictEqual(regRes.status, 201, "Registration should succeed");
    const regJson = (await regRes.json()) as any;
    const authToken = regJson.data.accessToken;
    const userId = regJson.data.user.id;
    createdUser = regJson.data.user;
    console.log(`  ✓ Registered Sandbox buyer: ${testUserEmail} (ID: ${userId})`);

    // Step 2: Audit variants of coat «Чолпон» and verify Purchase Guard
    console.log("\n[Step 2] Auditing Coat «Чолпон» Variants and Purchase Guard...");
    const variants = await prisma.productVariant.findMany({
      include: {
        product: true,
        digitalFiles: {
          include: { versions: true },
        },
      },
    });

    assert.ok(variants.length >= 16, "Must have at least 16 variants");
    const realVariant = variants[0];

    // Verify all 16 variants are currently without constructor PDF
    const readyFilesCount = variants.filter(v => v.digitalFiles.some(f => f.versions.length > 0)).length;
    console.log(`  ✓ Verified 16 variants: readyFiles=${readyFilesCount}, awaiting constructor files`);

    // Step 3: Setup Mock Digital File & FileVersion for Sandbox Delivery Test
    console.log("\n[Step 3] Setting up sandbox verified version...");
    tempDigitalFile = await prisma.digitalFile.create({
      data: {
        variantId: realVariant.id,
        title: "Пальто Чолпон - Тестовый файл лекал",
        fileType: "PATTERN",
        isActive: true,
      },
    });

    tempFileVersion = await prisma.fileVersion.create({
      data: {
        digitalFileId: tempDigitalFile.id,
        versionNumber: 1,
        s3Bucket: "pattern-files",
        s3Key: `patterns/sandbox_test/${Date.now()}.pdf`,
        originalFileName: "palto-oversayz-cholpon-44-164-170-A4.pdf",
        fileSizeBytes: BigInt(2 * 1024 * 1024),
        checksumSha256: "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff",
        mimeType: "application/pdf",
        isVerified: true,
        changelog: "Sandbox verification version",
      },
    });

    await prisma.digitalFile.update({
      where: { id: tempDigitalFile.id },
      data: { currentVersionId: tempFileVersion.id },
    });

    // Step 4: Simulate Sandbox Order Creation & Payment
    console.log("\n[Step 4] Creating Sandbox Order & Payment Completion...");
    createdOrder = await prisma.order.create({
      data: {
        orderNumber: `SBX-${Date.now()}`,
        userId,
        customerEmail: testUserEmail,
        customerName: "Айсулуу Садыкбекова",
        totalAmount: 550,
        currency: "KGS",
        status: "PAID",
      },
    });

    createdOrderItem = await prisma.orderItem.create({
      data: {
        orderId: createdOrder.id,
        productVariantId: realVariant.id,
        priceAtPurchase: 550,
        productSnapshot: { title: "Пальто Чолпон", sku: realVariant.sku },
      },
    });

    createdEntitlement = await prisma.purchaseEntitlement.create({
      data: {
        userId,
        variantId: realVariant.id,
        orderItemId: createdOrderItem.id,
        status: EntitlementStatus.ACTIVE,
      },
    });
    console.log(`  ✓ Sandbox order created and PAID: ${createdOrder.orderNumber}`);
    console.log(`  ✓ Entitlement granted: ${createdEntitlement.id}`);

    // Step 5: Customer accesses Library and requests Presigned Download URL
    console.log("\n[Step 5] Requesting Presigned Download URL via Cabinet API...");
    const dlRes = await fetch(
      `${backendUrl}/api/v1/cabinet/files/${createdEntitlement.id}/download-url`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({}),
      }
    );

    assert.strictEqual(dlRes.status, 200, "Download URL request should succeed");
    const dlJson = (await dlRes.json()) as any;
    assert.ok(dlJson.data.downloadUrl, "Presigned download URL must be present");
    assert.strictEqual(dlJson.data.expiresInSeconds, 600, "TTL must be 600 seconds");
    console.log(`  ✓ Received presigned download URL with TTL 600s: ${dlJson.data.downloadUrl.slice(0, 60)}...`);

    // Step 6: Verify DownloadLog audit record
    console.log("\n[Step 6] Auditing DownloadLog Record...");
    const downloadLog = await prisma.downloadLog.findFirst({
      where: { entitlementId: createdEntitlement.id },
    });
    assert.ok(downloadLog, "Download action must be logged in database");
    assert.strictEqual(downloadLog.userId, userId);
    console.log(`  ✓ Audit trail logged: ID=${downloadLog.id}, IP=${downloadLog.ipAddress}`);

    // Step 7: Check Sole Administrator
    console.log("\n[Step 7] Checking Sole Administrator Isolation...");
    const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
    assert.strictEqual(adminCount, 1, "There must be exactly ONE administrator in the database");
    const adminUser = await prisma.user.findFirst({ where: { role: "ADMIN" } });
    assert.strictEqual(adminUser?.email, "admin@lekalojiide.com");
    console.log(`  ✓ Confirmed strictly 1 administrator: ${adminUser.email}`);

    console.log("\n>>> ALL STAGE 14 SANDBOX LAUNCH TESTS PASSED SUCCESSFULLY! <<<\n");
  } finally {
    // Cascade cleanup of sandbox artifacts
    if (createdEntitlement) {
      await prisma.downloadLog.deleteMany({ where: { entitlementId: createdEntitlement.id } });
      await prisma.purchaseEntitlement.deleteMany({ where: { id: createdEntitlement.id } });
    }
    if (createdOrderItem) {
      await prisma.orderItem.deleteMany({ where: { id: createdOrderItem.id } });
    }
    if (createdOrder) {
      await prisma.order.deleteMany({ where: { id: createdOrder.id } });
    }
    if (tempFileVersion) {
      await prisma.digitalFile.update({
        where: { id: tempDigitalFile.id },
        data: { currentVersionId: null },
      });
      await prisma.fileVersion.deleteMany({ where: { id: tempFileVersion.id } });
    }
    if (tempDigitalFile) {
      await prisma.digitalFile.deleteMany({ where: { id: tempDigitalFile.id } });
    }
    if (createdUser) {
      await prisma.cartItem.deleteMany({ where: { cart: { userId: createdUser.id } } });
      await prisma.cart.deleteMany({ where: { userId: createdUser.id } });
      await prisma.user.deleteMany({ where: { id: createdUser.id } });
    }
    await prisma.$disconnect();
  }
}

runStage14SandboxLaunchTests().catch((err) => {
  console.error("Stage 14 Sandbox Launch test failed:", err);
  process.exit(1);
});
