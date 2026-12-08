import { Module, Provider } from "@nestjs/common";
import { MockStorageService } from "./mock-storage.service";
import { S3StorageService } from "./s3-storage.service";
import { R2StorageService } from "./r2-storage.service";
import { STORAGE_SERVICE, IStorageService } from "./storage.interface";
import { StorageAdminController } from "./storage-admin.controller";
import { PrismaService } from "../../lib/prisma.service";

const VALID_STORAGE_DRIVERS = ["r2", "s3", "mock"] as const;

/**
 * Разрешение имени драйвера хранилища с приоритетом APP_STORAGE_DRIVER
 * (исключает коллизию с системной переменной STORAGE_DRIVER в Vercel/Buildah)
 * и обратной совместимостью с STORAGE_DRIVER.
 */
export function resolveStorageDriverName(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const appDriver = env.APP_STORAGE_DRIVER?.toLowerCase().trim();
  if (appDriver) return appDriver;
  const legacyDriver = env.STORAGE_DRIVER?.toLowerCase().trim();
  return legacyDriver || undefined;
}

export function resolveStorageService(
  mockStorage: MockStorageService,
  s3Storage: S3StorageService,
  r2Storage: R2StorageService,
  env: NodeJS.ProcessEnv = process.env
): IStorageService {
  const rawDriver = resolveStorageDriverName(env);
  // TASK 103: В Vercel Preview (VERCEL_ENV=preview) Dockerfile задаёт NODE_ENV=production,
  // но R2/S3 ключи могут быть не подключены. В реальном Production fail-closed остаётся строгим.
  const isStrictProd = env.NODE_ENV === "production" && env.VERCEL_ENV !== "preview";

  // TASK 53: Fail-closed защита от неподдерживаемых драйверов (например, 'vfs', 'local')
  if (rawDriver && !(VALID_STORAGE_DRIVERS as readonly string[]).includes(rawDriver)) {
    throw new Error(
      `STORAGE_DRIVER_INVALID: Неподдерживаемое значение APP_STORAGE_DRIVER/STORAGE_DRIVER="${rawDriver}". Разрешены: ${VALID_STORAGE_DRIVERS.join(", ")}.`
    );
  }

  // Явное переключение на Cloudflare R2
  if (rawDriver === "r2") {
    // Строгая проверка конфигурации: при отсутствии параметров бросает ошибку конфигурации,
    // исключая неявный откат на mock
    r2Storage.validateStartupConfig();
    return r2Storage;
  }

  // Хранилище S3 / Supabase
  if (rawDriver === "s3") {
    if (isStrictProd && (!env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY)) {
      throw new Error(
        "STORAGE_S3_UNCONFIGURED_IN_PRODUCTION: При STORAGE_DRIVER=s3 в production обязательны S3_ACCESS_KEY_ID и S3_SECRET_ACCESS_KEY."
      );
    }
    return s3Storage;
  }

  // Режим разработки и мок-тестирования (в реальном production запрещён без явного флага)
  if (rawDriver === "mock") {
    if (isStrictProd && env.ALLOW_MOCK_STORAGE_IN_PROD !== "true") {
      throw new Error(
        "STORAGE_MOCK_FORBIDDEN_IN_PRODUCTION: STORAGE_DRIVER=mock запрещён в production. Настройте Cloudflare R2 (STORAGE_DRIVER=r2)."
      );
    }
    return mockStorage;
  }

  // По умолчанию, если заданы переменные R2 — используем R2
  if ((env.R2_ENDPOINT || env.R2_ACCOUNT_ID) && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY) {
    r2Storage.validateStartupConfig();
    return r2Storage;
  }

  // Если заданы переменные S3 — используем S3
  if (env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY) {
    return s3Storage;
  }

  // В реальном production запрещён неявный откат на MockStorageService
  if (isStrictProd) {
    throw new Error(
      "STORAGE_UNCONFIGURED_IN_PRODUCTION: В production не настроено хранилище файлов (задайте STORAGE_DRIVER=r2 и ключи Cloudflare R2)."
    );
  }

  return mockStorage;
}

const storageServiceProvider: Provider = {
  provide: STORAGE_SERVICE,
  useFactory: (
    mockStorage: MockStorageService,
    s3Storage: S3StorageService,
    r2Storage: R2StorageService
  ): IStorageService => resolveStorageService(mockStorage, s3Storage, r2Storage, process.env),
  inject: [MockStorageService, S3StorageService, R2StorageService],
};

@Module({
  controllers: [StorageAdminController],
  providers: [
    MockStorageService,
    S3StorageService,
    R2StorageService,
    storageServiceProvider,
    PrismaService,
  ],
  exports: [MockStorageService, S3StorageService, R2StorageService, STORAGE_SERVICE],
})
export class StorageModule {}
