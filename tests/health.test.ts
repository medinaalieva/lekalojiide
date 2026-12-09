import test from "node:test";
import assert from "node:assert/strict";
import {
  HealthService,
  resolveEffectiveStorageDriver,
} from "../src/modules/health/health.service";

test("HealthService: checkLiveness returns status ok and server metadata", () => {
  const mockPrismaService: any = { client: {} };
  const service = new HealthService(mockPrismaService);

  const result = service.checkLiveness();

  assert.strictEqual(result.status, "ok");
  assert.strictEqual(result.service, "lekalo-zhiide-backend");
  assert.ok(typeof result.uptime === "number");
  assert.ok(result.timestamp);
});

test("HealthService: checkReadiness reports not_ready when PostgreSQL is unreachable", async () => {
  const mockPrismaService: any = {
    client: {
      async $queryRaw() {
        throw new Error("Can't reach database server at 127.0.0.1:5432");
      },
    },
  };
  const service = new HealthService(mockPrismaService);

  const result = await service.checkReadiness();

  assert.strictEqual(result.status, "not_ready");
  assert.strictEqual(result.database.status, "disconnected");
  assert.strictEqual(result.database.provider, "postgresql");
  assert.ok(result.database.error?.includes("127.0.0.1:5432"));
});

test("HealthService: checkReadiness reports ready when PostgreSQL responds", async () => {
  const mockPrismaService: any = {
    client: {
      async $queryRaw() {
        return [{ "?column?": 1 }];
      },
    },
  };
  const service = new HealthService(mockPrismaService);

  const result = await service.checkReadiness();

  assert.strictEqual(result.status, "ready");
  assert.strictEqual(result.database.status, "connected");
  assert.strictEqual(result.database.provider, "postgresql");
});

test("resolveEffectiveStorageDriver: matches StorageModule explicit & auto-detection logic", () => {
  // 1. Явный APP_STORAGE_DRIVER имеет приоритет над STORAGE_DRIVER и автоопределением
  assert.strictEqual(
    resolveEffectiveStorageDriver({
      APP_STORAGE_DRIVER: "s3",
      STORAGE_DRIVER: "vfs",
      R2_ACCOUNT_ID: "acc",
      R2_ACCESS_KEY_ID: "rk",
      R2_SECRET_ACCESS_KEY: "rs",
    }),
    "s3"
  );

  // 2. Fallback на STORAGE_DRIVER при отсутствии APP_STORAGE_DRIVER
  assert.strictEqual(
    resolveEffectiveStorageDriver({
      STORAGE_DRIVER: "r2",
    }),
    "r2"
  );

  // 3. Автоопределение R2 (имеет приоритет над S3, как в StorageModule)
  assert.strictEqual(
    resolveEffectiveStorageDriver({
      R2_ENDPOINT: "https://example.r2.cloudflarestorage.com",
      R2_ACCESS_KEY_ID: "rk",
      R2_SECRET_ACCESS_KEY: "rs",
      S3_ACCESS_KEY_ID: "sk",
      S3_SECRET_ACCESS_KEY: "ss",
    }),
    "r2"
  );

  // 4. Автоопределение S3 при наличии S3_ACCESS_KEY_ID и S3_SECRET_ACCESS_KEY без APP_STORAGE_DRIVER
  assert.strictEqual(
    resolveEffectiveStorageDriver({
      S3_ACCESS_KEY_ID: "sk",
      S3_SECRET_ACCESS_KEY: "ss",
    }),
    "s3"
  );

  // 5. Fallback на mock, если ничего не настроено
  assert.strictEqual(resolveEffectiveStorageDriver({}), "mock");
});

test("HealthService: checkReadiness reports auto-detected s3 when S3 keys are set without APP_STORAGE_DRIVER", async () => {
  const backup: Record<string, string | undefined> = {
    APP_STORAGE_DRIVER: process.env.APP_STORAGE_DRIVER,
    STORAGE_DRIVER: process.env.STORAGE_DRIVER,
    R2_ENDPOINT: process.env.R2_ENDPOINT,
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
  };

  try {
    delete process.env.APP_STORAGE_DRIVER;
    delete process.env.STORAGE_DRIVER;
    delete process.env.R2_ENDPOINT;
    delete process.env.R2_ACCOUNT_ID;
    delete process.env.R2_ACCESS_KEY_ID;
    delete process.env.R2_SECRET_ACCESS_KEY;
    process.env.S3_ACCESS_KEY_ID = "test-s3-key";
    process.env.S3_SECRET_ACCESS_KEY = "test-s3-secret";

    const mockPrismaService: any = {
      client: {
        async $queryRaw() {
          return [{ "?column?": 1 }];
        },
      },
    };
    const service = new HealthService(mockPrismaService);
    const result = await service.checkReadiness();

    assert.strictEqual(result.status, "ready");
    assert.strictEqual(result.infrastructure?.storageDriver, "s3");
  } finally {
    for (const [k, v] of Object.entries(backup)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
