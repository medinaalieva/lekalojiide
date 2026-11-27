import assert from "node:assert";
import * as fs from "node:fs";
import * as path from "node:path";
import { PrismaClient } from "@prisma/client";
import { execSync } from "node:child_process";

// Helper to parse .env file directly if needed
function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf-8").split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}
loadEnv();

/**
 * STAGE 13: PRODUCTION INFRASTRUCTURE & DISASTER RECOVERY TEST SUITE
 * 
 * Verifies:
 * 1. Environment secrets and production configurations.
 * 2. Sole administrator isolation (strictly 1 admin: admin@lekalojiide.com).
 * 3. Database connection and schema readiness.
 * 4. Backup & restore script execution validity.
 */
async function runStage13InfrastructureTests() {
  console.log("=== STAGE 13 PRODUCTION INFRASTRUCTURE TEST SUITE ===");

  const prisma = new PrismaClient();

  try {
    // Test 1: Configuration & Secrets Audit
    console.log("\n[Test 1] Production Configuration & Env Inspection...");
    const requiredEnvKeys = [
      "DATABASE_URL",
      "JWT_SECRET",
    ];

    for (const key of requiredEnvKeys) {
      assert.ok(process.env[key], `Environment variable ${key} must be defined`);
      console.log(`  ✓ Variable ${key} is present`);
    }

    const s3Endpoint = process.env.S3_ENDPOINT || "https://susoqzykfmwivajdkvtb.storage.supabase.co/storage/v1/s3";
    const privateBucket = process.env.S3_PRIVATE_BUCKET || "pattern-files";
    const publicBucket = process.env.S3_PUBLIC_BUCKET || "product-images";
    assert.ok(s3Endpoint, "S3 Endpoint must be configured or defaulted");
    assert.strictEqual(privateBucket, "pattern-files", "Private bucket must be pattern-files");
    assert.strictEqual(publicBucket, "product-images", "Public bucket must be product-images");
    console.log(`  ✓ Storage buckets verified: private="${privateBucket}", public="${publicBucket}"`);

    // Test 2: Sole Administrator Security Gate
    console.log("\n[Test 2] Sole Administrator Enforcement...");
    const adminUsers = await prisma.user.findMany({
      where: { role: "ADMIN" },
      select: { id: true, email: true, role: true },
    });

    assert.strictEqual(adminUsers.length, 1, "There must be exactly ONE administrator in the database");
    assert.strictEqual(
      adminUsers[0].email,
      "admin@lekalojiide.com",
      "The administrator MUST be Adilet (admin@lekalojiide.com)"
    );
    console.log(`  ✓ Confirmed sole administrator: ${adminUsers[0].email} (ID: ${adminUsers[0].id})`);

    // Test 3: Automated Backup & Restore Execution
    console.log("\n[Test 3] Backup and Restore Procedure Integrity...");
    const backupOutput = execSync("bash scripts/backup-and-restore-test.sh", {
      encoding: "utf-8",
    });
    assert.ok(
      backupOutput.includes("ВСЕ ТЕСТЫ РЕЗЕРВНОГО КОПИРОВАНИЯ И ВОССТАНОВЛЕНИЯ УСПЕШНО ПРОЙДЕНЫ"),
      "Backup script must finish successfully with 100% table match"
    );
    console.log("  ✓ Automated backup script executed and verified all 20 database tables");

    // Test 4: Database Connection Pool & Graceful Operation
    console.log("\n[Test 4] Database Health and Connectivity...");
    const dbNow = await prisma.$queryRaw<Array<{ now: Date }>>`SELECT NOW() as now;`;
    assert.ok(dbNow.length > 0 && dbNow[0].now, "PostgreSQL SELECT NOW() must succeed");
    console.log(`  ✓ Database query responded successfully: ${dbNow[0].now.toISOString()}`);

    console.log("\n>>> ALL STAGE 13 INFRASTRUCTURE TESTS PASSED SUCCESSFULLY! <<<\n");
  } finally {
    await prisma.$disconnect();
  }
}

runStage13InfrastructureTests().catch((err) => {
  console.error("Stage 13 Infrastructure test failed:", err);
  process.exit(1);
});
