import { Module, Provider } from "@nestjs/common";
import { MockStorageService } from "./mock-storage.service";
import { S3StorageService } from "./s3-storage.service";
import { R2StorageService } from "./r2-storage.service";
import { STORAGE_SERVICE, IStorageService } from "./storage.interface";
import { StorageAdminController } from "./storage-admin.controller";
import { PrismaService } from "../../lib/prisma.service";

const storageServiceProvider: Provider = {
  provide: STORAGE_SERVICE,
  useFactory: (
    mockStorage: MockStorageService,
    s3Storage: S3StorageService,
    r2Storage: R2StorageService
  ): IStorageService => {
    const rawDriver = process.env.STORAGE_DRIVER?.toLowerCase().trim();
    
    // Явное переключение на Cloudflare R2
    if (rawDriver === "r2") {
      // Строгая проверка конфигурации: при отсутствии параметров бросает ошибку конфигурации,
      // исключая неявный откат на mock
      r2Storage.validateStartupConfig();
      return r2Storage;
    }

    // Хранилище S3 / Supabase
    if (rawDriver === "s3") {
      return s3Storage;
    }

    // Режим разработки и мок-тестирования (в production запрещён без явного флага)
    if (rawDriver === "mock") {
      if (process.env.NODE_ENV === "production" && process.env.ALLOW_MOCK_STORAGE_IN_PROD !== "true") {
        throw new Error(
          "STORAGE_MOCK_FORBIDDEN_IN_PRODUCTION: STORAGE_DRIVER=mock запрещён в production. Настройте Cloudflare R2 (STORAGE_DRIVER=r2)."
        );
      }
      return mockStorage;
    }

    // По умолчанию, если заданы переменные R2 — используем R2
    if (process.env.R2_ENDPOINT && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY) {
      r2Storage.validateStartupConfig();
      return r2Storage;
    }

    // Если заданы переменные S3 — используем S3
    if (process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY) {
      return s3Storage;
    }

    // В production запрещён неявный откат на MockStorageService
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "STORAGE_UNCONFIGURED_IN_PRODUCTION: В production не настроено хранилище файлов (задайте STORAGE_DRIVER=r2 и ключи Cloudflare R2)."
      );
    }

    return mockStorage;
  },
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
