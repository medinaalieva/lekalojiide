import {
  Controller,
  Post,
  Get,
  Delete,
  Patch,
  Param,
  Body,
  Req,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
} from "@nestjs/common";
import { FastifyRequest } from "fastify";
import { Role, PrismaClient, FileType } from "@prisma/client";
import * as crypto from "node:crypto";
import * as path from "node:path";
import { z } from "zod";
import { extractAuthUser, checkRolePermissions } from "../auth/auth.guard";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  UnprocessableEntityError,
  ServiceUnavailableError,
} from "../../utils/errors";
import { isAllowedOrigin } from "../../config/http.config";
import { PrismaService } from "../../lib/prisma.service";
import { STORAGE_SERVICE, IStorageService } from "./storage.interface";
import { MockStorageService } from "./mock-storage.service";
import { validateProductImageUrl } from "../catalog/catalog.dto";
import { fetchFileFromSafeUrl } from "../../utils/url-fetcher";
import { validatePdfBuffer, validatePatternFormatMatch } from "../../utils/pdf-validator";
import { validateGlbBuffer, MAX_3D_SIZE_BYTES } from "../../utils/glb-validator";
import { recalculateProductReadiness } from "../../utils/product-readiness";
import {
  checkSingleVariantFile,
  checkProductInstructionAvailability,
} from "../../utils/pattern-availability";
import { getR2Config } from "../../config/r2.config";

const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_PDF_MIME_TYPES = ["application/pdf"];
const MAX_PDF_SIZE_BYTES = 30 * 1024 * 1024; // 30 MB
const MAX_BATCH_FILES = 50;
const MAX_BATCH_TOTAL_BYTES = 150 * 1024 * 1024; // 150 MB

const BulkUploadItemSchema = z.object({
  fileName: z.string().min(1).max(255),
  fileBase64: z.string().min(1),
  contentType: z.string().optional().default("application/pdf"),
  variantId: z.string().uuid().optional(),
  allowOverwrite: z.boolean().optional().default(false),
  changelog: z.string().max(500).optional().nullable(),
  isVerified: z.boolean().optional().default(false),
});

const UploadPatternsBulkSchema = z.object({
  productId: z.string().uuid(),
  items: z
    .array(BulkUploadItemSchema)
    .min(1, "Партия должна содержать хотя бы один файл")
    .max(MAX_BATCH_FILES, `Максимум ${MAX_BATCH_FILES} файлов в одной партии`),
});

const UploadImageSchema = z.object({
  productId: z.string().uuid().optional(),
  isCover: z.boolean().optional().default(false),
  altText: z.string().max(255).optional().nullable(),
  displayOrder: z.number().int().optional().default(0),
  // Вариант 1: Загрузка с компьютера (Base64)
  fileBase64: z.string().optional(),
  fileName: z.string().optional(),
  contentType: z.string().optional(),
  // Вариант 2: Загрузка по URL
  url: z.string().url().optional(),
});

const UploadPatternSchema = z.object({
  variantId: z.string().uuid(),
  productId: z.string().uuid().optional(),
  changelog: z.string().max(500).optional().nullable(),
  isVerified: z.boolean().optional().default(false),
  // Вариант 1: Загрузка с компьютера (Base64)
  fileBase64: z.string().optional(),
  fileName: z.string().optional(),
  contentType: z.string().optional(),
  // Вариант 2: Загрузка по URL
  url: z.string().url().optional(),
});

const VerifyFileVersionSchema = z.object({
  isVerified: z.boolean(),
  verificationNote: z.string().max(500).optional().nullable(),
  constructorName: z.string().max(120).optional().nullable(),
  testSquareWidthMm: z.number().min(95).max(105).optional().nullable(),
  testSquareHeightMm: z.number().min(95).max(105).optional().nullable(),
  actualSizeConfirmed: z.boolean().optional(),
  registrationMarksConfirmed: z.boolean().optional(),
});

const UploadInstructionSchema = z.object({
  productId: z.string().uuid("Идентификатор товара должен быть валидным UUID"),
  title: z.string().max(255).optional().default("Инструкция по пошиву"),
  // Вариант 1: Загрузка с компьютера (Base64)
  fileBase64: z.string().optional(),
  fileName: z.string().max(255).optional(),
  contentType: z.string().optional().default("application/pdf"),
  // Вариант 2: Загрузка по URL
  url: z.string().url().optional(),
});

const UploadModel3DSchema = z.object({
  productId: z.string().uuid("Идентификатор товара должен быть валидным UUID"),
  variantId: z.string().uuid().optional().nullable(),
  title: z.string().min(1, "Укажите название 3D-модели").max(255),
  description: z.string().optional().nullable(),
  sampleSize: z.string().max(50).optional().nullable(),
  colorName: z.string().max(100).optional().nullable(),
  isPublished: z.boolean().optional().default(true),
  isDemo: z.boolean().optional().default(false),
  replaceModelId: z.string().uuid().optional().nullable(),
  displayOrder: z.number().int().optional().default(0),
  // Вариант 1: Загрузка файла модели с компьютера (Base64)
  fileBase64: z.string().optional(),
  fileName: z.string().optional(),
  contentType: z.string().optional(),
  // Вариант 2: Загрузка по URL
  url: z.string().url().optional(),
  // Poster/Preview изображение (Base64 или URL)
  posterBase64: z.string().optional(),
  posterFileName: z.string().optional(),
  posterUrl: z.string().url().optional(),
});

const UpdateModel3DSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  description: z.string().optional().nullable(),
  sampleSize: z.string().max(50).optional().nullable(),
  colorName: z.string().max(100).optional().nullable(),
  isPublished: z.boolean().optional(),
  isDemo: z.boolean().optional(),
  displayOrder: z.number().int().optional(),
  posterUrl: z.string().url().optional().nullable(),
  variantId: z.string().uuid().optional().nullable(),
});

const UploadTechnicalDrawingSchema = z.object({
  productId: z.string().uuid("Идентификатор товара должен быть валидным UUID"),
  title: z.string().min(1, "Укажите название чертежа").max(255),
  viewType: z.enum(["FRONT", "BACK", "SIDE", "DETAIL", "CONSTRUCTION", "OTHER"]).optional().default("FRONT"),
  description: z.string().optional().nullable(),
  displayOrder: z.number().int().optional().default(0),
  // Вариант 1: Загрузка с компьютера (Base64)
  fileBase64: z.string().optional(),
  fileName: z.string().optional(),
  contentType: z.string().optional(),
  // Вариант 2: Загрузка по URL
  url: z.string().url().optional(),
});

const UpdateTechnicalDrawingSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  viewType: z.enum(["FRONT", "BACK", "SIDE", "DETAIL", "CONSTRUCTION", "OTHER"]).optional(),
  description: z.string().optional().nullable(),
  displayOrder: z.number().int().optional(),
});

const SaveDrawingAnnotationsSchema = z.object({
  annotationsJson: z.any().optional(),
  compositeImageUrl: z.string().optional().nullable(),
  status: z.enum(["DRAFT", "PUBLISHED"]).optional(),
});

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function validateDrawingUuid(id: string): void {
  if (!id || !UUID_REGEX.test(id)) {
    throw new BadRequestError("INVALID_UUID", "Некорректный формат идентификатора чертежа (ожидается UUID)");
  }
}

@Controller("admin/storage")
export class StorageAdminController {
  private readonly logger = new Logger(StorageAdminController.name);
  private prisma: PrismaClient;

  constructor(
    @Inject(STORAGE_SERVICE) private readonly storageService: IStorageService,
    prismaService: PrismaService
  ) {
    this.prisma = prismaService.client;
  }

  private authenticateAdmin(req: FastifyRequest) {
    const origin = req.headers["origin"] as string | undefined;
    if (origin && !isAllowedOrigin(origin)) {
      throw new ForbiddenError(
        "CSRF_FORBIDDEN",
        `Запрос с источника '${origin}' заблокирован политикой CORS/CSRF`
      );
    }
    const user = extractAuthUser(req.headers.authorization);
    checkRolePermissions(user.role, [Role.ADMIN]);
    return user;
  }

  private assertPersistentStorageConfigured(purpose: string): void {
    const isMockStorage = this.storageService instanceof MockStorageService;
    const isDeployedEnv =
      process.env.NODE_ENV === "production" ||
      process.env.VERCEL_ENV === "preview" ||
      process.env.VERCEL_ENV === "production";

    if (isMockStorage && isDeployedEnv) {
      throw new ServiceUnavailableError(
        "STORAGE_NOT_CONFIGURED",
        `Облачное хранилище не подключено (активен mock-режим). Загрузка ${purpose} временно недоступна.`
      );
    }
  }

  private getPatternBucket(): string {
    const driver = (
      process.env.APP_STORAGE_DRIVER?.trim() ||
      process.env.STORAGE_DRIVER?.trim() ||
      ""
    ).toLowerCase();
    if (
      driver === "r2" ||
      (!driver && (process.env.R2_ENDPOINT || process.env.R2_ACCOUNT_ID) && process.env.R2_ACCESS_KEY_ID)
    ) {
      return getR2Config().patternBucket;
    }
    if (
      driver === "s3" ||
      (!driver && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY)
    ) {
      return process.env.S3_PRIVATE_BUCKET?.trim() || "pattern-files";
    }
    return (
      process.env.S3_PRIVATE_BUCKET?.trim() ||
      process.env.R2_PATTERN_BUCKET?.trim() ||
      process.env.R2_BUCKET_PATTERNS?.trim() ||
      "pattern-files"
    );
  }

  private getImagesBucket(): string {
    const driver = (
      process.env.APP_STORAGE_DRIVER?.trim() ||
      process.env.STORAGE_DRIVER?.trim() ||
      ""
    ).toLowerCase();
    if (
      driver === "r2" ||
      (!driver && (process.env.R2_ENDPOINT || process.env.R2_ACCOUNT_ID) && process.env.R2_ACCESS_KEY_ID)
    ) {
      return getR2Config().imagesBucket;
    }
    if (
      driver === "s3" ||
      (!driver && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY)
    ) {
      return process.env.S3_PUBLIC_BUCKET?.trim() || "product-images";
    }
    return (
      process.env.S3_PUBLIC_BUCKET?.trim() ||
      process.env.R2_IMAGES_BUCKET?.trim() ||
      process.env.R2_BUCKET_IMAGES?.trim() ||
      "product-images"
    );
  }

  /**
   * POST /api/v1/admin/storage/upload-image
   * Загрузка фотографии выкройки (с компьютера или по URL) в публичный бакет
   */
  @Post("upload-image")
  @HttpCode(HttpStatus.CREATED)
  async uploadImage(@Body() body: unknown, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);

    const parseRes = UploadImageSchema.safeParse(body);
    if (!parseRes.success) {
      throw new UnprocessableEntityError(
        "VALIDATION_ERROR",
        "Ошибка параметров загрузки изображения",
        parseRes.error.format()
      );
    }

    const dto = parseRes.data;
    let fileBuffer: Buffer;
    let contentType = "image/jpeg";
    let originalName = "image.jpg";

    if (dto.url) {
      // Загрузка по URL с проверкой SSRF, размера и MIME
      const fetchResult = await fetchFileFromSafeUrl(dto.url, {
        allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
        maxSizeBytes: MAX_IMAGE_SIZE_BYTES,
      });
      fileBuffer = fetchResult.buffer;
      contentType = fetchResult.contentType;
      originalName = fetchResult.fileName;
    } else if (dto.fileBase64) {
      // Загрузка файла с компьютера (Base64)
      const cleanBase64 = dto.fileBase64.replace(/^data:[^;]+;base64,/, "");
      fileBuffer = Buffer.from(cleanBase64, "base64");

      if (fileBuffer.length > MAX_IMAGE_SIZE_BYTES) {
        throw new BadRequestError(
          "FILE_TOO_LARGE",
          `Размер изображения (${Math.round(fileBuffer.length / 1024)} КБ) превышает лимит 10 МБ`
        );
      }

      if (dto.contentType) {
        contentType = dto.contentType.toLowerCase();
        if (!ALLOWED_IMAGE_MIME_TYPES.includes(contentType)) {
          throw new BadRequestError(
            "INVALID_MIME_TYPE",
            `Недопустимый тип файла "${contentType}". Разрешены: ${ALLOWED_IMAGE_MIME_TYPES.join(", ")}`
          );
        }
      }

      originalName = dto.fileName || "photo.jpg";
    } else {
      throw new BadRequestError(
        "PARAM_REQUIRED",
        "Необходимо передать файл (fileBase64) или ссылку (url)"
      );
    }

    // В Preview/Production запрещаем загрузку фотографий через MockStorageService,
    // чтобы в БД никогда не попадали фиктивные URL storage.lekalozhiide.local
    this.assertPersistentStorageConfigured("фотографий");

    // Формируем уникальный ключ S3
    const ext = path.extname(originalName) || (contentType === "image/png" ? ".png" : contentType === "image/webp" ? ".webp" : ".jpg");
    const safeBase = path.basename(originalName, ext).replace(/[^a-zA-Z0-9_-]/g, "_");
    const bucket = this.getImagesBucket();
    const s3Key = `products/${dto.productId || "general"}/${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${safeBase}${ext}`;

    let publicUrl: string;
    let fileSizeBytes = fileBuffer.length;
    try {
      const uploadRes = await this.storageService.uploadFile({
        bucket,
        key: s3Key,
        body: fileBuffer,
        contentType,
        fileName: originalName,
        isPublic: true,
      });
      publicUrl = uploadRes.publicUrl || this.storageService.getPublicUrl(bucket, s3Key);
      if (uploadRes.fileSizeBytes) {
        fileSizeBytes = uploadRes.fileSizeBytes;
      }
    } catch (s3Err: any) {
      this.logger.error(`S3 upload error: ${s3Err?.message}`);
      throw new ServiceUnavailableError(
        "STORAGE_UPLOAD_ERROR",
        `Ошибка загрузки фото в облачное хранилище: ${s3Err?.message || "Не удалось сохранить файл"}`
      );
    }

    // Запрещаем фиктивные mock-storage URL и невалидные ссылки перед возвратом/записью в БД
    const urlCheck = validateProductImageUrl(publicUrl);
    if (!urlCheck.valid || !urlCheck.normalizedUrl) {
      throw new ServiceUnavailableError(
        "INVALID_STORAGE_PUBLIC_URL",
        publicUrl.includes("lekalozhiide.local")
          ? "Облачное хранилище фотографий не настроено (получен фиктивный mock-URL). Загрузка отменена."
          : urlCheck.reason || "Получен некорректный публичный URL изображения из хранилища"
      );
    }
    publicUrl = urlCheck.normalizedUrl;

    // Если передан productId — привязываем фото к товару в БД
    let createdImage = null;
    if (dto.productId) {
      const product = await this.prisma.product.findUnique({
        where: { id: dto.productId },
      });
      if (!product) {
        throw new NotFoundError("PRODUCT_NOT_FOUND", "Указанный товар не найден");
      }

      // Если новое фото назначено обложкой, сбрасываем признак у других фото товара
      if (dto.isCover) {
        await this.prisma.productImage.updateMany({
          where: { productId: dto.productId },
          data: { isCover: false },
        });
      }

      const safeAltText = (dto.altText || product.title || "Выкройка").slice(0, 255);

      createdImage = await this.prisma.productImage.create({
        data: {
          productId: dto.productId,
          imageUrl: publicUrl,
          altText: safeAltText,
          isCover: dto.isCover ?? false,
          displayOrder: dto.displayOrder ?? 0,
        },
      });
    }

    return {
      success: true,
      data: {
        publicUrl,
        s3Bucket: bucket,
        s3Key,
        fileSizeBytes,
        contentType,
        image: createdImage,
      },
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * POST /api/v1/admin/storage/upload-pattern
   * Загрузка или замена PDF-выкройки (с компьютера или по URL) в приватный бакет
   */
  @Post("upload-pattern")
  @HttpCode(HttpStatus.CREATED)
  async uploadPattern(@Body() body: unknown, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);
    this.assertPersistentStorageConfigured("PDF-выкроек");

    const parseRes = UploadPatternSchema.safeParse(body);
    if (!parseRes.success) {
      throw new UnprocessableEntityError(
        "VALIDATION_ERROR",
        "Ошибка параметров загрузки PDF-выкройки",
        parseRes.error.format()
      );
    }

    const dto = parseRes.data;

    // Проверяем существование варианта выкройки
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: dto.variantId },
      include: {
        product: true,
        size: true,
        height: true,
        format: true,
        digitalFiles: {
          where: { isActive: true },
          include: {
            versions: {
              orderBy: { versionNumber: "desc" },
            },
          },
        },
      },
    });

    if (!variant) {
      throw new NotFoundError("VARIANT_NOT_FOUND", "Указанный вариант выкройки не найден");
    }

    let fileBuffer: Buffer;
    let contentType = "application/pdf";
    let originalName = "pattern.pdf";

    if (dto.url) {
      // Загрузка по URL с проверкой SSRF
      const fetchResult = await fetchFileFromSafeUrl(dto.url, {
        allowedMimeTypes: ALLOWED_PDF_MIME_TYPES,
        maxSizeBytes: MAX_PDF_SIZE_BYTES,
      });
      fileBuffer = fetchResult.buffer;
      contentType = fetchResult.contentType;
      originalName = fetchResult.fileName;
    } else if (dto.fileBase64) {
      // Загрузка файла с компьютера (Base64)
      const cleanBase64 = dto.fileBase64.replace(/^data:[^;]+;base64,/, "");
      fileBuffer = Buffer.from(cleanBase64, "base64");

      if (fileBuffer.length > MAX_PDF_SIZE_BYTES) {
        throw new BadRequestError(
          "FILE_TOO_LARGE",
          `Размер PDF (${Math.round(fileBuffer.length / 1024)} КБ) превышает лимит 30 МБ`
        );
      }

      if (dto.contentType && dto.contentType.toLowerCase() !== "application/pdf") {
        throw new BadRequestError(
          "INVALID_MIME_TYPE",
          "Для выкроек разрешены только файлы формата PDF (application/pdf)"
        );
      }

      originalName = dto.fileName || "pattern.pdf";
    } else {
      throw new BadRequestError(
        "PARAM_REQUIRED",
        "Необходимо передать файл (fileBase64) или ссылку (url)"
      );
    }

    // 1. Валидация подлинности и структуры PDF-документа (P0-1)
    const pdfValidation = validatePdfBuffer(fileBuffer);

    // Проверка соответствия формата файла слоту (A4 vs PLOTTER_900)
    const formatCheck = validatePatternFormatMatch(variant.format.code, pdfValidation);
    if (!formatCheck.matches) {
      throw new BadRequestError(
        "PATTERN_FORMAT_MISMATCH",
        formatCheck.reason || "Несоответствие формата лекала выбранному варианту"
      );
    }

    // 2. Проверка соответствия принадлежности варианта указанному товару
    if (dto.productId && variant.productId !== dto.productId) {
      throw new BadRequestError(
        "VARIANT_PRODUCT_MISMATCH",
        `Вариант "${variant.sku}" не принадлежит товару с ID "${dto.productId}"`
      );
    }

    // 3. Валидация соответствия имени файла выбранному SKU (P0-2)
    // Канонический стандарт: {slug}-{size}-{height}-{format}.pdf
    const expectedFileName = `${variant.product.slug}-${variant.size.code}-${variant.height.code}-${variant.format.code}.pdf`;
    const cleanOriginalName = path.basename(originalName).trim();

    if (cleanOriginalName.toLowerCase() !== expectedFileName.toLowerCase()) {
      throw new BadRequestError(
        "FILENAME_VARIANT_MISMATCH",
        `Имя загружаемого файла "${cleanOriginalName}" не соответствует выбранному варианту SKU (${variant.sku}). Ожидалось каноническое имя: "${expectedFileName}"`
      );
    }

    // Формируем приватный ключ S3
    const bucket = this.getPatternBucket();
    const safeSku = variant.sku.replace(/[^a-zA-Z0-9_-]/g, "_");
    const s3Key = `patterns/${variant.productId}/${safeSku}/${Date.now()}-${crypto.randomBytes(4).toString("hex")}.pdf`;

    const uploadRes = await this.storageService.uploadFile({
      bucket,
      key: s3Key,
      body: fileBuffer,
      contentType: "application/pdf",
      fileName: expectedFileName,
      isPublic: false,
    });

    // Находим или создаем DigitalFile для этого варианта
    let digitalFile = variant.digitalFiles.find((f) => f.fileType === FileType.PATTERN) || variant.digitalFiles[0];
    let nextVersionNumber = 1;

    if (!digitalFile) {
      digitalFile = await this.prisma.digitalFile.create({
        data: {
          variantId: variant.id,
          fileType: FileType.PATTERN,
          title: `Выкройка ${variant.product.title} (${variant.size.code}/${variant.height.code}/${variant.format.code})`,
          isActive: true,
        },
        include: { versions: true },
      });
    } else if (digitalFile.versions && digitalFile.versions.length > 0) {
      const highestVersion = Math.max(...digitalFile.versions.map((v) => v.versionNumber));
      nextVersionNumber = highestVersion + 1;
    }

    // Создаем запись новой версии файла в FileVersion
    const fileVersion = await this.prisma.fileVersion.create({
      data: {
        digitalFileId: digitalFile.id,
        versionNumber: nextVersionNumber,
        s3Bucket: bucket,
        s3Key,
        originalFileName: originalName,
        fileSizeBytes: BigInt(uploadRes.fileSizeBytes),
        checksumSha256: uploadRes.sha256Hash,
        mimeType: "application/pdf",
        // TASK 51: Запрет автоматической верификации при загрузке — только ручное подтверждение 1:1 через /verify
        isVerified: false,
        pdfPageCount: pdfValidation.pageCount,
        pdfVersion: pdfValidation.version,
        changelog: dto.changelog || (nextVersionNumber === 1 ? "Первоначальная загрузка" : `Обновление версии v${nextVersionNumber}`),
      },
    });

    // Обновляем ссылку на currentVersionId в DigitalFile
    await this.prisma.digitalFile.update({
      where: { id: digitalFile.id },
      data: { currentVersionId: fileVersion.id },
    });

    const readinessStatus = await recalculateProductReadiness(this.prisma, variant.productId);

    return {
      success: true,
      data: {
        variantId: variant.id,
        digitalFileId: digitalFile.id,
        versionId: fileVersion.id,
        versionNumber: fileVersion.versionNumber,
        s3Bucket: bucket,
        s3Key,
        originalFileName: originalName,
        fileSizeBytes: Number(fileVersion.fileSizeBytes),
        checksumSha256: fileVersion.checksumSha256,
        readinessStatus,
      },
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * POST /api/v1/admin/storage/upload-patterns-bulk
   * Безопасная массовая загрузка PDF-выкроек (до 50 файлов в партии, макс. 150 МБ)
   */
  @Post("upload-patterns-bulk")
  @HttpCode(HttpStatus.OK)
  async uploadPatternsBulk(@Body() body: unknown, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);
    this.assertPersistentStorageConfigured("PDF-выкроек");

    const parseRes = UploadPatternsBulkSchema.safeParse(body);
    if (!parseRes.success) {
      throw new UnprocessableEntityError(
        "VALIDATION_ERROR",
        "Ошибка параметров массовой загрузки PDF-выкроек",
        parseRes.error.format()
      );
    }

    const dto = parseRes.data;

    // 1. Проверка суммарного лимита размера партии
    let totalEstimatedBytes = 0;
    for (const item of dto.items) {
      const cleanBase64 = item.fileBase64.replace(/^data:[^;]+;base64,/, "");
      totalEstimatedBytes += Math.floor((cleanBase64.length * 3) / 4);
    }
    if (totalEstimatedBytes > MAX_BATCH_TOTAL_BYTES) {
      throw new BadRequestError(
        "BATCH_SIZE_EXCEEDED",
        `Суммарный размер партии (${Math.round(totalEstimatedBytes / (1024 * 1024))} МБ) превышает лимит ${MAX_BATCH_TOTAL_BYTES / (1024 * 1024)} МБ`
      );
    }

    // 2. Получаем товар и все его варианты со связанными файлами
    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
      include: {
        variants: {
          include: {
            size: true,
            height: true,
            format: true,
            digitalFiles: {
              where: { isActive: true },
              include: {
                versions: {
                  orderBy: { versionNumber: "desc" },
                },
              },
            },
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundError("PRODUCT_NOT_FOUND", "Указанный товар не найден");
    }

    const results: Array<{
      fileName: string;
      variantId?: string;
      sku?: string;
      status: "SUCCESS" | "REJECTED";
      versionNumber?: number;
      s3Key?: string;
      checksumSha256?: string;
      fileSizeBytes?: number;
      errorCode?: string;
      errorMessage?: string;
    }> = [];

    const seenFileNames = new Set<string>();
    const seenVariantIds = new Set<string>();

    for (const item of dto.items) {
      const cleanName = path.basename(item.fileName || "").trim();

      // Проверка дубликата по имени внутри этой же партии
      if (seenFileNames.has(cleanName)) {
        results.push({
          fileName: cleanName,
          status: "REJECTED",
          errorCode: "DUPLICATE",
          errorMessage: `Файл с именем "${cleanName}" уже присутствует в этой партии`,
        });
        continue;
      }
      seenFileNames.add(cleanName);

      // Декодирование содержимого
      const cleanBase64 = item.fileBase64.replace(/^data:[^;]+;base64,/, "");
      const fileBuffer = Buffer.from(cleanBase64, "base64");

      // Проверка максимального размера файла
      if (fileBuffer.length > MAX_PDF_SIZE_BYTES) {
        results.push({
          fileName: cleanName,
          status: "REJECTED",
          errorCode: "FILE_TOO_LARGE",
          errorMessage: `Размер PDF (${Math.round(fileBuffer.length / 1024)} КБ) превышает лимит 30 МБ`,
        });
        continue;
      }

      // 1. Валидация подлинности и структуры PDF (P0-1)
      let pdfValidation: any;
      try {
        pdfValidation = validatePdfBuffer(fileBuffer);
      } catch (valErr: any) {
        results.push({
          fileName: cleanName,
          status: "REJECTED",
          errorCode: valErr.code || "INVALID_PDF",
          errorMessage: valErr.message || "Файл не является валидным PDF стандарта ISO 32000-1",
        });
        continue;
      }

      // 2. Сопоставление с вариантом товара
      let matchedVariant = item.variantId
        ? product.variants.find((v) => v.id === item.variantId)
        : null;

      if (!matchedVariant) {
        // Попытка распознать вариант по имени файла (регистронезависимо, как в uploadPattern)
        const lowerCleanName = cleanName.toLowerCase();
        if (!lowerCleanName.startsWith(`${product.slug.toLowerCase()}-`)) {
          results.push({
            fileName: cleanName,
            status: "REJECTED",
            errorCode: "WRONG_FILENAME",
            errorMessage: `Имя файла "${cleanName}" не начинается со слага товара "${product.slug}"`,
          });
          continue;
        }

        // Ищем вариант, чье каноническое имя совпадает с именем файла
        matchedVariant = product.variants.find((v) => {
          const expectedName = `${product.slug}-${v.size.code}-${v.height.code}-${v.format.code}.pdf`;
          return expectedName.toLowerCase() === lowerCleanName;
        });

        if (!matchedVariant) {
          results.push({
            fileName: cleanName,
            status: "REJECTED",
            errorCode: "UNKNOWN_VARIANT",
            errorMessage: `Вариант выкройки для файла "${cleanName}" не найден среди вариантов товара`,
          });
          continue;
        }
      }

      // Проверка: принадлежит ли вариант этому товару
      if (matchedVariant.productId !== product.id) {
        results.push({
          fileName: cleanName,
          variantId: matchedVariant.id,
          sku: matchedVariant.sku,
          status: "REJECTED",
          errorCode: "VARIANT_PRODUCT_MISMATCH",
          errorMessage: `Вариант "${matchedVariant.sku}" не принадлежит текущему товару`,
        });
        continue;
      }

      // Проверка на дубликат варианта в текущей партии
      if (seenVariantIds.has(matchedVariant.id)) {
        results.push({
          fileName: cleanName,
          variantId: matchedVariant.id,
          sku: matchedVariant.sku,
          status: "REJECTED",
          errorCode: "DUPLICATE",
          errorMessage: `В партии уже есть другой файл, привязанный к варианту "${matchedVariant.sku}"`,
        });
        continue;
      }
      seenVariantIds.add(matchedVariant.id);

      // Проверка канонического имени файла (P0-2, регистронезависимо)
      const expectedFileName = `${product.slug}-${matchedVariant.size.code}-${matchedVariant.height.code}-${matchedVariant.format.code}.pdf`;
      if (cleanName.toLowerCase() !== expectedFileName.toLowerCase()) {
        results.push({
          fileName: cleanName,
          variantId: matchedVariant.id,
          sku: matchedVariant.sku,
          status: "REJECTED",
          errorCode: "FILENAME_VARIANT_MISMATCH",
          errorMessage: `Имя файла "${cleanName}" не соответствует варианту SKU (${matchedVariant.sku}). Ожидалось: "${expectedFileName}"`,
        });
        continue;
      }

      // Проверка соответствия формата файла слоту (A4 vs PLOTTER_900)
      const formatCheck = validatePatternFormatMatch(matchedVariant.format.code, pdfValidation);
      if (!formatCheck.matches) {
        results.push({
          fileName: cleanName,
          variantId: matchedVariant.id,
          sku: matchedVariant.sku,
          status: "REJECTED",
          errorCode: "PATTERN_FORMAT_MISMATCH",
          errorMessage: formatCheck.reason || "Несоответствие формата лекала выбранному варианту",
        });
        continue;
      }

      // Проверка существующей версии и подтверждения замены (ALREADY_EXISTS)
      let digitalFile =
        matchedVariant.digitalFiles.find((f) => f.fileType === FileType.PATTERN) ||
        matchedVariant.digitalFiles[0];
      const hasExistingVersion = !!(
        digitalFile &&
        digitalFile.versions &&
        digitalFile.versions.length > 0
      );

      if (hasExistingVersion && !item.allowOverwrite) {
        const highestVer = Math.max(...digitalFile.versions.map((v) => v.versionNumber));
        results.push({
          fileName: cleanName,
          variantId: matchedVariant.id,
          sku: matchedVariant.sku,
          status: "REJECTED",
          errorCode: "ALREADY_EXISTS",
          errorMessage: `Вариант "${matchedVariant.sku}" уже содержит загруженный файл выкройки (версия v${highestVer}). Требуется подтверждение замены.`,
        });
        continue;
      }

      // Все валидации пройдены — выполняем сохранение
      try {
        const bucket = this.getPatternBucket();
        const safeSku = matchedVariant.sku.replace(/[^a-zA-Z0-9_-]/g, "_");
        const s3Key = `patterns/${matchedVariant.productId}/${safeSku}/${Date.now()}-${crypto.randomBytes(4).toString("hex")}.pdf`;

        const uploadRes = await this.storageService.uploadFile({
          bucket,
          key: s3Key,
          body: fileBuffer,
          contentType: "application/pdf",
          fileName: expectedFileName,
          isPublic: false,
        });

        let nextVersionNumber = 1;
        if (!digitalFile) {
          digitalFile = await this.prisma.digitalFile.create({
            data: {
              variantId: matchedVariant.id,
              fileType: FileType.PATTERN,
              title: `Выкройка ${product.title} (${matchedVariant.size.code}/${matchedVariant.height.code}/${matchedVariant.format.code})`,
              isActive: true,
            },
            include: { versions: true },
          });
        } else if (digitalFile.versions && digitalFile.versions.length > 0) {
          const highestVersion = Math.max(...digitalFile.versions.map((v) => v.versionNumber));
          nextVersionNumber = highestVersion + 1;
        }

        const fileVersion = await this.prisma.fileVersion.create({
          data: {
            digitalFileId: digitalFile.id,
            versionNumber: nextVersionNumber,
            s3Bucket: bucket,
            s3Key,
            originalFileName: expectedFileName,
            fileSizeBytes: BigInt(uploadRes.fileSizeBytes),
            checksumSha256:
              uploadRes.sha256Hash ||
              crypto.createHash("sha256").update(fileBuffer).digest("hex"),
            mimeType: "application/pdf",
            // TASK 51: Запрет автоматической верификации при пакетной загрузке
            isVerified: false,
            pdfPageCount: pdfValidation?.pageCount || null,
            pdfVersion: pdfValidation?.version || null,
            changelog:
              item.changelog ||
              (nextVersionNumber === 1
                ? "Первоначальная пакетная загрузка"
                : `Пакетное обновление версии v${nextVersionNumber}`),
          },
        });

        await this.prisma.digitalFile.update({
          where: { id: digitalFile.id },
          data: { currentVersionId: fileVersion.id },
        });

        results.push({
          fileName: cleanName,
          variantId: matchedVariant.id,
          sku: matchedVariant.sku,
          status: "SUCCESS",
          versionNumber: nextVersionNumber,
          s3Key,
          checksumSha256: fileVersion.checksumSha256,
          fileSizeBytes: Number(fileVersion.fileSizeBytes),
        });
      } catch (storageErr: any) {
        results.push({
          fileName: cleanName,
          variantId: matchedVariant.id,
          sku: matchedVariant.sku,
          status: "REJECTED",
          errorCode: "STORAGE_UPLOAD_FAILED",
          errorMessage: `Сбой при сохранении файла в хранилище S3: ${storageErr.message || "Неизвестная ошибка"}`,
        });
      }
    }

    const successful = results.filter((r) => r.status === "SUCCESS").length;
    const failed = results.filter((r) => r.status === "REJECTED").length;

    let readinessStatus: string | undefined;
    if (successful > 0) {
      readinessStatus = await recalculateProductReadiness(this.prisma, product.id);
    }

    return {
      success: true,
      data: {
        total: dto.items.length,
        successful,
        failed,
        readinessStatus,
        results,
      },
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * GET /api/v1/admin/storage/products/:productId
   * Полная сводка по товару, его фотогалерее и цифровым файлам вариантов
   */
  @Get("products/:productId")
  @HttpCode(HttpStatus.OK)
  async getProductStorageDetails(
    @Param("productId") productId: string,
    @Req() req: FastifyRequest
  ) {
    this.authenticateAdmin(req);

    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: {
        category: { select: { id: true, title: true, slug: true } },
        images: {
          orderBy: [{ isCover: "desc" }, { displayOrder: "asc" }, { createdAt: "asc" }],
        },
        instructions: {
          orderBy: { version: "desc" },
        },
        models3d: {
          orderBy: { displayOrder: "asc" },
          include: {
            variant: {
              select: {
                id: true,
                sku: true,
                size: { select: { code: true, label: true } },
                height: { select: { code: true, label: true } },
                format: { select: { code: true, label: true } },
              },
            },
          },
        },
        technicalDrawings: {
          orderBy: { displayOrder: "asc" },
        },
        variants: {
          include: {
            size: true,
            height: true,
            format: true,
            digitalFiles: {
              where: { isActive: true },
              include: {
                currentVersion: true,
                versions: {
                  orderBy: { versionNumber: "desc" },
                },
              },
            },
          },
          orderBy: [
            { size: { displayOrder: "asc" } },
            { height: { displayOrder: "asc" } },
            { format: { displayOrder: "asc" } },
          ],
        },
      },
    });

    if (!product) {
      throw new NotFoundError("PRODUCT_NOT_FOUND", "Выкройка не найдена");
    }

    const serializedInstructions = product.instructions.map((inst) => ({
      ...inst,
      fileSizeBytes: Number(inst.fileSizeBytes),
    }));

    const serializedVariants = product.variants.map((v) => {
      const check = checkSingleVariantFile(v);
      const pat = v.digitalFiles.find((df) => df.fileType === FileType.PATTERN && df.isActive);
      const curVer = pat?.currentVersion || pat?.versions?.[0] || null;
      let readinessState: "NO_FILE" | "UPLOADED_UNVERIFIED" | "VALIDATION_ERROR" | "VERIFIED_READY" = "NO_FILE";
      if (check.isAvailable) {
        readinessState = "VERIFIED_READY";
      } else if (check.reason === "UNVERIFIED_PATTERN_FILE") {
        readinessState = "UPLOADED_UNVERIFIED";
      } else if (curVer) {
        readinessState = "VALIDATION_ERROR";
      }

      return {
        ...v,
        priceOverride: v.priceOverride !== null ? Number(v.priceOverride) : null,
        isPriceOverridden: v.priceOverride !== null,
        readinessState,
        readinessReason: check.reason || null,
        readinessMessage: check.message || null,
      };
    });

    const serializedModels3d = ((product as any).models3d || []).map((m: any) => ({
      ...m,
      fileSizeBytes: Number(m.fileSizeBytes),
    }));

    // =========================================================================
    // STAGE 8: РАСЧЕТ ПРОИЗВОДСТВЕННОЙ ГОТОВНОСТИ И МАТРИЦЫ ПОЛНОТЫ ЛЕКАЛ
    // =========================================================================
    const activeVariants = product.variants.filter((v) => v.isActive && v.size.code !== "ALL");
    const totalActiveVariants = activeVariants.length;
    const preparedVariants = activeVariants.filter((v) => checkSingleVariantFile(v).isAvailable);
    const uploadedVariantsList = activeVariants.filter((v) => {
      const pat = v.digitalFiles.find((df) => df.fileType === FileType.PATTERN && df.isActive);
      const ver = pat?.currentVersion || pat?.versions?.[0];
      return Boolean(ver && Number(ver.fileSizeBytes) >= 1024);
    });
    const preparedCount = preparedVariants.length;
    const uploadedCount = uploadedVariantsList.length;
    const missingCount = Math.max(0, totalActiveVariants - preparedCount);

    const a4Variants = activeVariants.filter((v) => v.format.code === "A4" || v.format.code === "PDF_A4");
    const plotterVariants = activeVariants.filter((v) => v.format.code === "PLOTTER_900" || v.format.code === "PLOTTER");

    const summarizeGroup = (list: typeof activeVariants) => {
      const ready = list.filter((v) => checkSingleVariantFile(v).isAvailable).length;
      const uploaded = list.filter((v) => {
        const pat = v.digitalFiles.find((df) => df.fileType === FileType.PATTERN && df.isActive);
        const ver = pat?.currentVersion || pat?.versions?.[0];
        return Boolean(ver && Number(ver.fileSizeBytes) >= 1024);
      }).length;
      return {
        total: list.length,
        ready,
        uploaded,
        missing: Math.max(0, list.length - ready),
      };
    };

    const a4Summary = summarizeGroup(a4Variants);
    const plotterSummary = summarizeGroup(plotterVariants);
    const instructionStatus = checkProductInstructionAvailability(product);

    const blockingReasons: Array<{ code: string; message: string }> = [];
    if (!instructionStatus.isAvailable) {
      blockingReasons.push({
        code: instructionStatus.reason || "MISSING_INSTRUCTIONS",
        message: instructionStatus.message || "Отсутствует инструкция по пошиву (PDF)",
      });
    }
    const unverifiedCount = activeVariants.filter(
      (v) => checkSingleVariantFile(v).reason === "UNVERIFIED_PATTERN_FILE"
    ).length;
    const noFileCount = activeVariants.filter(
      (v) => checkSingleVariantFile(v).reason === "NO_DIGITAL_FILE"
    ).length;
    const invalidCount = Math.max(0, missingCount - unverifiedCount - noFileCount);

    if (noFileCount > 0) {
      blockingReasons.push({
        code: "NO_DIGITAL_FILE",
        message: `Не загружены PDF-выкройки для ${noFileCount} из ${totalActiveVariants} вариантов`,
      });
    }
    if (unverifiedCount > 0) {
      blockingReasons.push({
        code: "UNVERIFIED_PATTERN_FILE",
        message: `${unverifiedCount} вариантов ожидают физической проверки масштаба 1:1 (100×100 мм ±1 мм)`,
      });
    }
    if (invalidCount > 0) {
      blockingReasons.push({
        code: "INVALID_PATTERN_FILE",
        message: `${invalidCount} вариантов содержат невалидные или demo-файлы`,
      });
    }

    const calculatedStatus = await recalculateProductReadiness(this.prisma, productId);

    // Собираем упорядоченные уникальные размеры и роста
    const uniqueSizes = Array.from(
      new Map(
        product.variants
          .filter((v) => v.size.code !== "ALL")
          .map((v) => [v.size.id, v.size])
      ).values()
    ).sort((a, b) => a.displayOrder - b.displayOrder);

    const uniqueHeights = Array.from(
      new Map(product.variants.map((v) => [v.height.id, v.height])).values()
    ).sort((a, b) => a.displayOrder - b.displayOrder);

    const completenessMatrix = uniqueHeights.map((h) => {
      const sizeCells = uniqueSizes.map((s) => {
        const a4Variant = product.variants.find(
          (v) =>
            v.sizeId === s.id &&
            v.heightId === h.id &&
            (v.format.code === "A4" || v.format.code === "PDF_A4")
        );
        const plotterVariant = product.variants.find(
          (v) =>
            v.sizeId === s.id &&
            v.heightId === h.id &&
            (v.format.code === "PLOTTER_900" || v.format.code === "PLOTTER")
        );

        const a4File = a4Variant?.digitalFiles?.find(
          (f) => f.fileType === FileType.PATTERN
        )?.currentVersion;
        const plotterFile = plotterVariant?.digitalFiles?.find(
          (f) => f.fileType === FileType.PATTERN
        )?.currentVersion;

        const hasA4 = Boolean(a4File && Number(a4File.fileSizeBytes) >= 1024);
        const hasPlotter = Boolean(plotterFile && Number(plotterFile.fileSizeBytes) >= 1024);
        const a4Check = a4Variant ? checkSingleVariantFile(a4Variant) : { isAvailable: false, reason: "NO_DIGITAL_FILE" as const };
        const plotterCheck = plotterVariant ? checkSingleVariantFile(plotterVariant) : { isAvailable: false, reason: "NO_DIGITAL_FILE" as const };

        return {
          sizeId: s.id,
          sizeCode: s.code,
          sizeLabel: s.label,
          a4: {
            variantId: a4Variant?.id || null,
            sku: a4Variant?.sku || null,
            hasFile: hasA4,
            isVerified: Boolean(a4File?.isVerified),
            isReady: a4Check.isAvailable,
            reason: a4Check.reason || null,
            fileSizeBytes: a4File ? Number(a4File.fileSizeBytes) : null,
            fileName: a4File?.originalFileName || null,
            versionNumber: a4File?.versionNumber || null,
          },
          plotter: {
            variantId: plotterVariant?.id || null,
            sku: plotterVariant?.sku || null,
            hasFile: hasPlotter,
            isVerified: Boolean(plotterFile?.isVerified),
            isReady: plotterCheck.isAvailable,
            reason: plotterCheck.reason || null,
            fileSizeBytes: plotterFile ? Number(plotterFile.fileSizeBytes) : null,
            fileName: plotterFile?.originalFileName || null,
            versionNumber: plotterFile?.versionNumber || null,
          },
          isComplete: a4Check.isAvailable && plotterCheck.isAvailable,
        };
      });

      return {
        heightId: h.id,
        heightCode: h.code,
        heightLabel: h.label,
        sizes: sizeCells,
      };
    });

    return {
      success: true,
      data: {
        ...product,
        readinessStatus: calculatedStatus,
        readiness: {
          status: calculatedStatus,
          totalVariants: totalActiveVariants,
          preparedVariants: preparedCount,
          uploadedVariants: uploadedCount,
          missingVariants: missingCount,
          completionPercent:
            totalActiveVariants > 0
              ? Math.round((preparedCount / totalActiveVariants) * 100)
              : 0,
          a4Summary,
          plotterSummary,
          instructionStatus: {
            ...instructionStatus,
            createdAt: instructionStatus.createdAt
              ? new Date(instructionStatus.createdAt).toISOString()
              : null,
          },
          blockingReasons,
          isReadyForSale:
            totalActiveVariants > 0 &&
            preparedCount === totalActiveVariants &&
            instructionStatus.isAvailable,
          matrix: completenessMatrix,
        },
        variants: serializedVariants,
        instructions: serializedInstructions,
        models3d: serializedModels3d,
      },
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * GET /api/v1/admin/storage/variants/:variantId/files
   * Получение списка файлов и версий для варианта
   */
  @Get("variants/:variantId/files")
  @HttpCode(HttpStatus.OK)
  async getVariantFiles(@Param("variantId") variantId: string, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);

    const variant = await this.prisma.productVariant.findUnique({
      where: { id: variantId },
      include: {
        product: { select: { id: true, title: true } },
        size: true,
        height: true,
        format: true,
        digitalFiles: {
          include: {
            currentVersion: true,
            versions: {
              orderBy: { versionNumber: "desc" },
            },
          },
        },
      },
    });

    if (!variant) {
      throw new NotFoundError("VARIANT_NOT_FOUND", "Вариант выкройки не найден");
    }

    return {
      success: true,
      data: {
        variantId: variant.id,
        sku: variant.sku,
        product: variant.product,
        size: variant.size.code,
        height: variant.height.code,
        format: variant.format.code,
        digitalFiles: variant.digitalFiles.map((df) => ({
          id: df.id,
          title: df.title,
          fileType: df.fileType,
          isActive: df.isActive,
          currentVersionId: df.currentVersionId,
          versions: df.versions.map((v) => ({
            id: v.id,
            versionNumber: v.versionNumber,
            originalFileName: v.originalFileName,
            fileSizeBytes: Number(v.fileSizeBytes),
            checksumSha256: v.checksumSha256,
            createdAt: v.createdAt,
            changelog: v.changelog,
          })),
        })),
      },
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * GET /api/v1/admin/storage/variants/:variantId/files/:versionId/download-test
   * Тестовая генерация ссылки на скачивание для проверки администратором
   */
  @Get("variants/:variantId/files/:versionId/download-test")
  @HttpCode(HttpStatus.OK)
  async getTestDownloadUrl(
    @Param("variantId") variantId: string,
    @Param("versionId") versionId: string,
    @Req() req: FastifyRequest
  ) {
    this.authenticateAdmin(req);

    const version = await this.prisma.fileVersion.findUnique({
      where: { id: versionId },
      include: {
        digitalFile: {
          include: {
            variant: {
              include: { product: true, size: true, height: true, format: true },
            },
          },
        },
      },
    });

    if (!version || version.digitalFile.variantId !== variantId) {
      throw new NotFoundError("VERSION_NOT_FOUND", "Версия файла не найдена");
    }

    const v = version.digitalFile.variant;
    const safeTitle = v.product.title.replace(/[\s/\\?%*:|"<>]+/g, "_");
    const fileName = `Lekalo_Zhiide_${safeTitle}_${v.size.code}_${v.height.code}_${v.format.code}_v${version.versionNumber}.pdf`;

    const presigned = await this.storageService.generatePresignedGetUrl({
      s3Bucket: version.s3Bucket,
      s3Key: version.s3Key,
      fileName,
      expiresInSeconds: 600,
    });

    return {
      success: true,
      data: presigned,
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * DELETE /api/v1/admin/storage/images/:imageId
   * Удаление фотографии выкройки из базы и из S3 хранилища
   */
  @Delete("images/:imageId")
  @HttpCode(HttpStatus.OK)
  async deleteImage(@Param("imageId") imageId: string, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);

    const image = await this.prisma.productImage.findUnique({
      where: { id: imageId },
    });

    if (!image) {
      throw new NotFoundError("IMAGE_NOT_FOUND", "Изображение не найдено");
    }

    // Если фото лежит в нашем бакете, удаляем его из S3
    const bucket = this.getImagesBucket();
    if (image.imageUrl.includes(bucket) || image.imageUrl.includes("storage/v1/object/public")) {
      try {
        const urlParts = new URL(image.imageUrl);
        const idx = urlParts.pathname.indexOf(bucket);
        if (idx !== -1) {
          const s3Key = urlParts.pathname.slice(idx + bucket.length + 1);
          await this.storageService.deleteFile({ bucket, key: s3Key });
        }
      } catch {
        // Игнорируем ошибки парсинга URL при удалении
      }
    }

    if (image.isCover) {
      const nextCover = await this.prisma.productImage.findFirst({
        where: { productId: image.productId, id: { not: imageId } },
        orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }],
      });
      if (nextCover) {
        await this.prisma.productImage.update({
          where: { id: nextCover.id },
          data: { isCover: true, displayOrder: 0 },
        });
      }
    }

    await this.prisma.productImage.delete({
      where: { id: imageId },
    });

    return {
      success: true,
      data: { message: "Изображение успешно удалено" },
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * PATCH /api/v1/admin/storage/images/:imageId/cover
   * Назначение фотографии главной обложкой выкройки
   */
  @Patch("images/:imageId/cover")
  @HttpCode(HttpStatus.OK)
  async setImageAsCover(@Param("imageId") imageId: string, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);

    const image = await this.prisma.productImage.findUnique({
      where: { id: imageId },
    });

    if (!image) {
      throw new NotFoundError("IMAGE_NOT_FOUND", "Изображение не найдено");
    }

    // Сбрасываем обложку у всех остальных изображений товара
    await this.prisma.productImage.updateMany({
      where: { productId: image.productId },
      data: { isCover: false },
    });

    // Назначаем текущее изображение обложкой и ставим первый порядковый номер
    const updated = await this.prisma.productImage.update({
      where: { id: imageId },
      data: { isCover: true, displayOrder: 0 },
    });

    return {
      success: true,
      data: updated,
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * DELETE /api/v1/admin/storage/variants/:variantId/files/:versionId
   * Удаление конкретной версии файла из хранилища и базы
   */
  @Delete("variants/:variantId/files/:versionId")
  @HttpCode(HttpStatus.OK)
  async deleteFileVersion(
    @Param("variantId") variantId: string,
    @Param("versionId") versionId: string,
    @Req() req: FastifyRequest
  ) {
    this.authenticateAdmin(req);

    const version = await this.prisma.fileVersion.findUnique({
      where: { id: versionId },
      include: {
        digitalFile: {
          include: {
            variant: { select: { productId: true } },
            versions: { orderBy: { versionNumber: "desc" } },
          },
        },
      },
    });

    if (!version || version.digitalFile.variantId !== variantId) {
      throw new NotFoundError("VERSION_NOT_FOUND", "Версия файла не найдена");
    }

    // Удаляем из S3
    try {
      await this.storageService.deleteFile({
        bucket: version.s3Bucket,
        key: version.s3Key,
      });
    } catch (s3Err) {
      console.warn("Could not delete file from S3:", s3Err);
    }

    const digitalFile = version.digitalFile;

    // 1. Если удаляется текущая активная версия, СНАЧАЛА переназначаем currentVersionId
    // во избежание ошибки внешнего ключа ON DELETE RESTRICT
    if (digitalFile.currentVersionId === versionId) {
      const remaining = digitalFile.versions.filter((v) => v.id !== versionId);
      const newCurrent = remaining[0] || null;
      await this.prisma.digitalFile.update({
        where: { id: digitalFile.id },
        data: {
          currentVersionId: newCurrent ? newCurrent.id : null,
          isActive: remaining.length > 0,
        },
      });
    }

    // 2. Проверяем наличие логов скачиваний перед удалением
    const downloadLogsCount = await this.prisma.downloadLog.count({
      where: { fileVersionId: versionId },
    });

    if (downloadLogsCount === 0) {
      // Безопасно удаляем версию из БД
      await this.prisma.fileVersion.delete({
        where: { id: versionId },
      });
    }

    const productId = version.digitalFile.variant?.productId;
    let readinessStatus: string | undefined;
    if (productId) {
      readinessStatus = await recalculateProductReadiness(this.prisma, productId);
    }

    return {
      success: true,
      data: { message: "Версия файла успешно удалена", readinessStatus },
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * PATCH /api/v1/admin/storage/variants/:variantId/files/:versionId/verify
   * Подтверждение/отзыв верификации файла лекала администратором (P0-3)
   * Проверка калибровочного квадрата и масштаба печати перед открытием продаж.
   */
  @Patch("variants/:variantId/files/:versionId/verify")
  @HttpCode(HttpStatus.OK)
  async verifyFileVersion(
    @Param("variantId") variantId: string,
    @Param("versionId") versionId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    this.authenticateAdmin(req);

    const parseRes = VerifyFileVersionSchema.safeParse(body);
    if (!parseRes.success) {
      throw new UnprocessableEntityError(
        "VALIDATION_ERROR",
        "Некорректные параметры верификации файла",
        parseRes.error.format()
      );
    }

    const version = await this.prisma.fileVersion.findUnique({
      where: { id: versionId },
      include: {
        digitalFile: {
          include: {
            variant: { select: { id: true, productId: true, sku: true } },
          },
        },
      },
    });

    if (!version || version.digitalFile.variantId !== variantId) {
      throw new NotFoundError("VERSION_NOT_FOUND", "Указанная версия файла не найдена для данного варианта");
    }

    const isVerified = parseRes.data.isVerified;
    const note = parseRes.data.verificationNote?.trim();
    const constructorName = parseRes.data.constructorName?.trim();
    const squareW = parseRes.data.testSquareWidthMm;
    const squareH = parseRes.data.testSquareHeightMm;
    const actualSize = parseRes.data.actualSizeConfirmed;
    const regMarks = parseRes.data.registrationMarksConfirmed;

    // Если переданы размеры контрольного квадрата, проверяем допуск 100±1 мм
    if (
      isVerified &&
      ((squareW !== undefined && squareW !== null && Math.abs(squareW - 100) > 1) ||
        (squareH !== undefined && squareH !== null && Math.abs(squareH - 100) > 1))
    ) {
      throw new BadRequestError(
        "SCALE_TOLERANCE_EXCEEDED",
        `Контрольный квадрат (${squareW ?? "?"}×${squareH ?? "?"} мм) выходит за допустимое отклонение 100±1 мм. Верификация отклонена.`
      );
    }

    let updatedChangelog = version.changelog;
    const metaParts: string[] = [];
    if (constructorName) metaParts.push(`Конструктор: ${constructorName}`);
    if (squareW != null && squareH != null) metaParts.push(`Квадрат: ${squareW}×${squareH} мм`);
    if (actualSize) metaParts.push("Actual Size 100%");
    if (regMarks) metaParts.push("Метки совмещения OK");
    if (note) metaParts.push(note);

    if (metaParts.length > 0) {
      const stamp = new Date().toISOString().slice(0, 10);
      const logEntry = `[${stamp} Физическая проверка]: ${metaParts.join(" | ")} (${isVerified ? "ПОДТВЕРЖДЕНО" : "ОТКЛОНЕНО"})`;
      updatedChangelog = updatedChangelog ? `${updatedChangelog}\n${logEntry}` : logEntry;
    }

    const updated = await this.prisma.fileVersion.update({
      where: { id: versionId },
      data: {
        isVerified,
        changelog: updatedChangelog,
      },
    });

    const productId = version.digitalFile.variant.productId;
    const readinessStatus = await recalculateProductReadiness(this.prisma, productId);

    this.logger.log(
      `File version ${versionId} for variant ${version.digitalFile.variant.sku} verified=${isVerified}. New product readiness: ${readinessStatus}`
    );

    return {
      success: true,
      data: {
        versionId: updated.id,
        isVerified: updated.isVerified,
        versionNumber: updated.versionNumber,
        originalFileName: updated.originalFileName,
        changelog: updated.changelog,
        readinessStatus,
      },
      message: isVerified
        ? "Файл успешно верифицирован: масштаб печати и калибровка подтверждены"
        : "Верификация файла отозвана: вариант снят с готовности к продаже",
      meta: { timestamp: new Date().toISOString() },
    };
  }

  // =========================================================================
  // УПРАВЛЕНИЕ ИНСТРУКЦИЯМИ ПО ПОШИВУ (STAGE 5.23)
  // =========================================================================

  /**
   * POST /api/v1/admin/storage/upload-instruction
   * Загрузка или замена PDF-инструкции по пошиву
   */
  @Post("upload-instruction")
  @HttpCode(HttpStatus.CREATED)
  async uploadInstruction(@Body() body: unknown, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);
    this.assertPersistentStorageConfigured("инструкций по пошиву");

    const parseRes = UploadInstructionSchema.safeParse(body);
    if (!parseRes.success) {
      throw new UnprocessableEntityError(
        "VALIDATION_ERROR",
        "Ошибка параметров загрузки инструкции",
        parseRes.error.format()
      );
    }

    const dto = parseRes.data;
    let fileBuffer: Buffer;
    let contentType = "application/pdf";
    let originalName = "instruction.pdf";

    if (dto.url) {
      const fetchResult = await fetchFileFromSafeUrl(dto.url, {
        allowedMimeTypes: ALLOWED_PDF_MIME_TYPES,
        maxSizeBytes: MAX_PDF_SIZE_BYTES,
      });
      fileBuffer = fetchResult.buffer;
      contentType = fetchResult.contentType;
      originalName = fetchResult.fileName;
    } else if (dto.fileBase64) {
      const cleanBase64 = dto.fileBase64.replace(/^data:[^;]+;base64,/, "");
      fileBuffer = Buffer.from(cleanBase64, "base64");

      if (fileBuffer.length > MAX_PDF_SIZE_BYTES) {
        throw new BadRequestError(
          "FILE_TOO_LARGE",
          `Размер файла (${Math.round(fileBuffer.length / 1024 / 1024)} МБ) превышает лимит ${MAX_PDF_SIZE_BYTES / 1024 / 1024} МБ`
        );
      }

      if (dto.contentType) {
        contentType = dto.contentType.toLowerCase();
        if (!ALLOWED_PDF_MIME_TYPES.includes(contentType)) {
          throw new BadRequestError(
            "INVALID_MIME_TYPE",
            `Недопустимый тип файла "${contentType}". Разрешен только PDF`
          );
        }
      }

      originalName = dto.fileName || "instruction.pdf";
    } else {
      throw new BadRequestError(
        "PARAM_REQUIRED",
        "Необходимо передать файл (fileBase64) или ссылку (url)"
      );
    }

    // Проверка структуры и магических байтов PDF (ISO 32000-1)
    validatePdfBuffer(fileBuffer);

    // Проверяем существование товара
    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
    });
    if (!product) {
      throw new NotFoundError("PRODUCT_NOT_FOUND", "Указанный товар не найден");
    }

    // SHA-256 хеш
    const sha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");

    // Номер версии: инкремент относительно существующих инструкций для этого товара
    const existing = await this.prisma.productInstruction.findMany({
      where: { productId: dto.productId },
      orderBy: { version: "desc" },
    });
    const nextVersion = existing.length > 0 ? existing[0].version + 1 : 1;

    // Деактивируем предыдущие активные версии, сохраняя историю
    await this.prisma.productInstruction.updateMany({
      where: { productId: dto.productId, isActive: true },
      data: { isActive: false },
    });

    // Сохраняем файл в приватный S3 бакет
    const ext = path.extname(originalName) || ".pdf";
    const safeBase = path.basename(originalName, ext).replace(/[^a-zA-Z0-9_-]/g, "_");
    const bucket = this.getPatternBucket();
    const s3Key = `instructions/${dto.productId}/${Date.now()}-v${nextVersion}-${safeBase}${ext}`;

    await this.storageService.uploadFile({
      bucket,
      key: s3Key,
      body: fileBuffer,
      contentType: "application/pdf",
      fileName: originalName,
      isPublic: false,
    });

    const instruction = await this.prisma.productInstruction.create({
      data: {
        productId: dto.productId,
        title: dto.title || "Инструкция по пошиву",
        s3Bucket: bucket,
        s3Key,
        fileName: originalName,
        fileSizeBytes: BigInt(fileBuffer.length),
        checksumSha256: sha256,
        version: nextVersion,
        isActive: true,
      },
    });

    return {
      success: true,
      data: {
        id: instruction.id,
        productId: instruction.productId,
        title: instruction.title,
        fileName: instruction.fileName,
        fileSizeBytes: Number(instruction.fileSizeBytes),
        checksumSha256: instruction.checksumSha256,
        version: instruction.version,
        isActive: instruction.isActive,
        createdAt: instruction.createdAt.toISOString(),
      },
      message: `Инструкция успешно сохранена (версия v${nextVersion})`,
    };
  }

  /**
   * GET /api/v1/admin/storage/products/:productId/instructions
   * Получение списка всех версий инструкций для товара
   */
  @Get("products/:productId/instructions")
  @HttpCode(HttpStatus.OK)
  async getProductInstructions(
    @Param("productId") productId: string,
    @Req() req: FastifyRequest
  ) {
    this.authenticateAdmin(req);

    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });
    if (!product) {
      throw new NotFoundError("PRODUCT_NOT_FOUND", "Указанный товар не найден");
    }

    const instructions = await this.prisma.productInstruction.findMany({
      where: { productId },
      orderBy: { version: "desc" },
    });

    return {
      success: true,
      data: instructions.map((inst) => ({
        id: inst.id,
        productId: inst.productId,
        title: inst.title,
        fileName: inst.fileName,
        fileSizeBytes: Number(inst.fileSizeBytes),
        checksumSha256: inst.checksumSha256,
        version: inst.version,
        isActive: inst.isActive,
        createdAt: inst.createdAt.toISOString(),
        updatedAt: inst.updatedAt.toISOString(),
      })),
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * PATCH /api/v1/admin/storage/instructions/:instructionId/toggle-active
   * Переключение активности инструкции (включение / отключение)
   */
  @Patch("instructions/:instructionId/toggle-active")
  @HttpCode(HttpStatus.OK)
  async toggleInstructionActive(
    @Param("instructionId") instructionId: string,
    @Req() req: FastifyRequest
  ) {
    this.authenticateAdmin(req);

    const instruction = await this.prisma.productInstruction.findUnique({
      where: { id: instructionId },
    });

    if (!instruction) {
      throw new NotFoundError("INSTRUCTION_NOT_FOUND", "Инструкция не найдена");
    }

    const updated = await this.prisma.productInstruction.update({
      where: { id: instructionId },
      data: { isActive: !instruction.isActive },
    });

    return {
      success: true,
      data: {
        id: updated.id,
        productId: updated.productId,
        title: updated.title,
        fileName: updated.fileName,
        fileSizeBytes: Number(updated.fileSizeBytes),
        checksumSha256: updated.checksumSha256,
        version: updated.version,
        isActive: updated.isActive,
        updatedAt: updated.updatedAt.toISOString(),
      },
      message: updated.isActive ? "Инструкция активирована" : "Инструкция деактивирована",
    };
  }

  /**
   * GET /api/v1/admin/storage/instructions/:instructionId/download-test
   * Тестовое скачивание инструкции администратором
   */
  @Get("instructions/:instructionId/download-test")
  @HttpCode(HttpStatus.OK)
  async getInstructionTestDownloadUrl(
    @Param("instructionId") instructionId: string,
    @Req() req: FastifyRequest
  ) {
    this.authenticateAdmin(req);

    const instruction = await this.prisma.productInstruction.findUnique({
      where: { id: instructionId },
      include: { product: true },
    });

    if (!instruction) {
      throw new NotFoundError("INSTRUCTION_NOT_FOUND", "Инструкция не найдена");
    }

    const safeTitle = instruction.product.title.replace(/[\s/\\?%*:|"<>]+/g, "_");
    const fileName = `Lekalo_Zhiide_Instruction_${safeTitle}_v${instruction.version}.pdf`;

    const presigned = await this.storageService.generatePresignedGetUrl({
      s3Bucket: instruction.s3Bucket,
      s3Key: instruction.s3Key,
      fileName,
      expiresInSeconds: 600,
    });

    return {
      success: true,
      data: {
        downloadUrl: presigned.downloadUrl,
        expiresInSeconds: presigned.expiresInSeconds,
        fileName,
      },
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * DELETE /api/v1/admin/storage/instructions/:instructionId
   * Безопасная деактивация инструкции без удаления файла и истории версий
   */
  @Delete("instructions/:instructionId")
  @HttpCode(HttpStatus.OK)
  async deactivateInstruction(
    @Param("instructionId") instructionId: string,
    @Req() req: FastifyRequest
  ) {
    this.authenticateAdmin(req);

    const instruction = await this.prisma.productInstruction.findUnique({
      where: { id: instructionId },
    });

    if (!instruction) {
      throw new NotFoundError("INSTRUCTION_NOT_FOUND", "Инструкция не найдена");
    }

    const updated = await this.prisma.productInstruction.update({
      where: { id: instructionId },
      data: { isActive: false },
    });

    return {
      success: true,
      data: {
        id: updated.id,
        productId: updated.productId,
        isActive: updated.isActive,
      },
      message: "Инструкция успешно деактивирована (история версий сохранена)",
    };
  }

  // =========================================================================
  // STAGE 7: 3D-МОДЕЛИ ИЗДЕЛИЙ (GLB/GLTF) И ТЕХНИЧЕСКИЕ ЧЕРТЕЖИ
  // =========================================================================

  /**
   * POST /api/v1/admin/storage/upload-model-3d
   * Загрузка проверенной 3D-модели (GLB/GLTF от CLO3D/Style3D) и опционального постера
   */
  @Post("upload-model-3d")
  @HttpCode(HttpStatus.CREATED)
  async uploadModel3D(@Body() body: unknown, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);
    this.assertPersistentStorageConfigured("3D-моделей");

    const parseRes = UploadModel3DSchema.safeParse(body);
    if (!parseRes.success) {
      throw new UnprocessableEntityError(
        "VALIDATION_ERROR",
        "Ошибка параметров загрузки 3D-модели",
        parseRes.error.format()
      );
    }

    const dto = parseRes.data;

    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
      select: { id: true, title: true, slug: true },
    });
    if (!product) {
      throw new NotFoundError("PRODUCT_NOT_FOUND", "Выкройка не найдена в базе данных");
    }

    let fileBuffer: Buffer;
    let originalName = "model.glb";

    if (dto.url) {
      const fetchResult = await fetchFileFromSafeUrl(dto.url, {
        allowedMimeTypes: ["model/gltf-binary", "model/gltf+json", "application/octet-stream"],
        maxSizeBytes: MAX_3D_SIZE_BYTES,
      });
      fileBuffer = fetchResult.buffer;
      originalName = fetchResult.fileName || "model.glb";
    } else if (dto.fileBase64) {
      const cleanBase64 = dto.fileBase64.replace(/^data:[^;]+;base64,/, "");
      fileBuffer = Buffer.from(cleanBase64, "base64");
      originalName = dto.fileName || "model.glb";
    } else {
      throw new BadRequestError(
        "PARAM_REQUIRED",
        "Необходимо передать файл 3D-модели (fileBase64) или валидную ссылку (url)"
      );
    }

    // Серверная валидация структуры GLB/glTF по RFC/ISO без доверия клиентскому MIME
    const valRes = validateGlbBuffer(fileBuffer);
    const checksumSha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");

    // Формируем безопасный S3 ключ
    const safeBase = path.basename(originalName, path.extname(originalName)).replace(/[^a-zA-Z0-9_-]/g, "_");
    const bucket = this.getImagesBucket();
    const s3Key = `products/${dto.productId}/3d/${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${safeBase}.glb`;

    const uploadRes = await this.storageService.uploadFile({
      bucket,
      key: s3Key,
      body: fileBuffer,
      contentType: valRes.format === "GLB" ? "model/gltf-binary" : "model/gltf+json",
      fileName: originalName,
      isPublic: true,
    });
    const modelUrl = uploadRes.publicUrl || this.storageService.getPublicUrl(bucket, s3Key);

    // Загрузка опционального poster/preview изображения
    let posterUrl: string | null = null;
    if (dto.posterBase64) {
      const cleanPoster = dto.posterBase64.replace(/^data:[^;]+;base64,/, "");
      const posterBuffer = Buffer.from(cleanPoster, "base64");
      if (posterBuffer.length > 0 && posterBuffer.length <= MAX_IMAGE_SIZE_BYTES) {
        const posterKey = `products/${dto.productId}/3d/posters/${Date.now()}-${crypto.randomBytes(4).toString("hex")}-poster.jpg`;
        const posterUpload = await this.storageService.uploadFile({
          bucket,
          key: posterKey,
          body: posterBuffer,
          contentType: "image/jpeg",
          fileName: dto.posterFileName || "poster.jpg",
          isPublic: true,
        });
        posterUrl = posterUpload.publicUrl || this.storageService.getPublicUrl(bucket, posterKey);
      }
    } else if (dto.posterUrl) {
      posterUrl = dto.posterUrl.slice(0, 1000);
    }

    // Определяем номер версии для версионирования моделей изделия
    let version = 1;
    if (dto.replaceModelId) {
      const targetModel = await this.prisma.productModel3D.findUnique({
        where: { id: dto.replaceModelId },
      });
      if (targetModel && targetModel.productId === dto.productId) {
        version = targetModel.version + 1;
        // Архивируем заменяемую версию (снимаем публикацию)
        await this.prisma.productModel3D.update({
          where: { id: targetModel.id },
          data: { isPublished: false },
        });
      }
    } else {
      const lastModel = await this.prisma.productModel3D.findFirst({
        where: { productId: dto.productId },
        orderBy: { version: "desc" },
      });
      version = (lastModel?.version ?? 0) + 1;
    }

    const createdModel = await this.prisma.productModel3D.create({
      data: {
        productId: dto.productId,
        variantId: dto.variantId || null,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        s3Bucket: bucket,
        s3Key,
        modelUrl,
        posterUrl,
        fileSizeBytes: BigInt(fileBuffer.length),
        checksumSha256,
        format: valRes.format,
        sampleSize: dto.sampleSize?.trim() || null,
        colorName: dto.colorName?.trim() || null,
        // Для чистовых 3D-моделей конструктора (не demo) требуется обязательное подтверждение
        // и верификация администратором перед публикацией в каталоге (isPublished = false по умолчанию)
        isPublished: dto.isPublished !== undefined ? dto.isPublished : (dto.isDemo ? true : false),
        isDemo: (dto.isDemo ?? false) || (valRes.isPrimitiveBox === true),
        version,
        displayOrder: dto.displayOrder ?? 0,
      },
    });

    this.logger.log(`3D Model created: ${createdModel.id} for product ${dto.productId} (version ${version})`);

    return {
      success: true,
      data: {
        ...createdModel,
        fileSizeBytes: Number(createdModel.fileSizeBytes),
      },
      message: "3D-модель изделия успешно загружена и проверена",
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * GET /api/v1/admin/storage/products/:productId/models-3d
   * Получение списка всех 3D-моделей товара
   */
  @Get("products/:productId/models-3d")
  @HttpCode(HttpStatus.OK)
  async getProductModels3D(@Param("productId") productId: string, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);

    const models = await this.prisma.productModel3D.findMany({
      where: { productId },
      orderBy: [{ displayOrder: "asc" }, { version: "desc" }],
      include: {
        variant: {
          select: {
            id: true,
            sku: true,
            size: { select: { code: true, label: true } },
            height: { select: { code: true, label: true } },
          },
        },
      },
    });

    return {
      success: true,
      data: models.map((m) => ({
        ...m,
        fileSizeBytes: Number(m.fileSizeBytes),
      })),
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * PATCH /api/v1/admin/storage/models-3d/:modelId
   * Редактирование метаданных, привязки к размеру или статуса публикации 3D-модели
   */
  @Patch("models-3d/:modelId")
  @HttpCode(HttpStatus.OK)
  async updateModel3D(
    @Param("modelId") modelId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    this.authenticateAdmin(req);

    const parseRes = UpdateModel3DSchema.safeParse(body);
    if (!parseRes.success) {
      throw new UnprocessableEntityError("VALIDATION_ERROR", "Некорректные параметры обновления", parseRes.error.format());
    }

    const existing = await this.prisma.productModel3D.findUnique({
      where: { id: modelId },
    });
    if (!existing) {
      throw new NotFoundError("MODEL_3D_NOT_FOUND", "3D-модель не найдена");
    }

    const updated = await this.prisma.productModel3D.update({
      where: { id: modelId },
      data: {
        title: parseRes.data.title,
        description: parseRes.data.description,
        sampleSize: parseRes.data.sampleSize,
        colorName: parseRes.data.colorName,
        isPublished: parseRes.data.isPublished,
        isDemo: parseRes.data.isDemo !== undefined ? parseRes.data.isDemo : existing.isDemo,
        displayOrder: parseRes.data.displayOrder,
        posterUrl: parseRes.data.posterUrl,
        variantId: parseRes.data.variantId,
      },
    });

    return {
      success: true,
      data: {
        ...updated,
        fileSizeBytes: Number(updated.fileSizeBytes),
      },
      message: "Параметры 3D-модели успешно обновлены",
    };
  }

  /**
   * DELETE /api/v1/admin/storage/models-3d/:modelId
   * Удаление 3D-модели товара
   */
  @Delete("models-3d/:modelId")
  @HttpCode(HttpStatus.OK)
  async deleteModel3D(@Param("modelId") modelId: string, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);

    const model = await this.prisma.productModel3D.findUnique({
      where: { id: modelId },
    });
    if (!model) {
      throw new NotFoundError("MODEL_3D_NOT_FOUND", "3D-модель не найдена");
    }

    await this.prisma.productModel3D.delete({
      where: { id: modelId },
    });

    try {
      await this.storageService.deleteFile({
        bucket: model.s3Bucket,
        key: model.s3Key,
      });
    } catch (err: any) {
      this.logger.warn(`Failed to clean up S3 file for 3D model: ${err?.message}`);
    }

    return {
      success: true,
      data: { id: modelId, productId: model.productId },
      message: "3D-модель успешно удалена",
    };
  }

  /**
   * POST /api/v1/admin/storage/upload-technical-drawing
   * Загрузка технического CAD-чертежа (вид спереди, сзади, детали)
   */
  @Post("upload-technical-drawing")
  @HttpCode(HttpStatus.CREATED)
  async uploadTechnicalDrawing(@Body() body: unknown, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);
    this.assertPersistentStorageConfigured("технических чертежей");

    const parseRes = UploadTechnicalDrawingSchema.safeParse(body);
    if (!parseRes.success) {
      throw new UnprocessableEntityError(
        "VALIDATION_ERROR",
        "Ошибка параметров загрузки технического чертежа",
        parseRes.error.format()
      );
    }

    const dto = parseRes.data;

    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
      select: { id: true, title: true, technicalDrawingUrl: true },
    });
    if (!product) {
      throw new NotFoundError("PRODUCT_NOT_FOUND", "Выкройка не найдена");
    }

    let fileBuffer: Buffer;
    let contentType = "image/png";
    let originalName = "tech-drawing.png";

    if (dto.url) {
      const fetchResult = await fetchFileFromSafeUrl(dto.url, {
        allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
        maxSizeBytes: MAX_IMAGE_SIZE_BYTES,
      });
      fileBuffer = fetchResult.buffer;
      contentType = fetchResult.contentType;
      originalName = fetchResult.fileName || "tech-drawing.png";
    } else if (dto.fileBase64) {
      const cleanBase64 = dto.fileBase64.replace(/^data:[^;]+;base64,/, "");
      fileBuffer = Buffer.from(cleanBase64, "base64");
      originalName = dto.fileName || "tech-drawing.png";
      contentType = dto.contentType || (originalName.endsWith(".pdf") ? "application/pdf" : "image/png");
    } else {
      throw new BadRequestError("PARAM_REQUIRED", "Необходимо передать файл (fileBase64) или ссылку (url)");
    }

    // Если передан PDF, выполняем строгую проверку структуры
    if (contentType === "application/pdf" || originalName.endsWith(".pdf")) {
      validatePdfBuffer(fileBuffer);
    }

    const ext = path.extname(originalName) || ".png";
    const safeBase = path.basename(originalName, ext).replace(/[^a-zA-Z0-9_-]/g, "_");
    const bucket = this.getImagesBucket();
    const s3Key = `products/${dto.productId}/tech/${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${safeBase}${ext}`;

    const uploadRes = await this.storageService.uploadFile({
      bucket,
      key: s3Key,
      body: fileBuffer,
      contentType,
      fileName: originalName,
      isPublic: true,
    });
    const imageUrl = uploadRes.publicUrl || this.storageService.getPublicUrl(bucket, s3Key);

    const drawing = await this.prisma.productTechnicalDrawing.create({
      data: {
        productId: dto.productId,
        title: dto.title.trim(),
        viewType: dto.viewType || "FRONT",
        description: dto.description?.trim() || null,
        displayOrder: dto.displayOrder ?? 0,
        imageUrl,
      },
    });

    // Обратная совместимость: если у товара не заполнен primary technicalDrawingUrl, синхронизируем
    if (!product.technicalDrawingUrl) {
      await this.prisma.product.update({
        where: { id: dto.productId },
        data: { technicalDrawingUrl: imageUrl },
      });
    }

    return {
      success: true,
      data: drawing,
      message: "Технический чертеж успешно загружен",
    };
  }

  /**
   * GET /api/v1/admin/storage/products/:productId/technical-drawings
   * Список всех технических чертежей товара
   */
  @Get("products/:productId/technical-drawings")
  @HttpCode(HttpStatus.OK)
  async getProductTechnicalDrawings(@Param("productId") productId: string, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);

    const drawings = await this.prisma.productTechnicalDrawing.findMany({
      where: { productId },
      orderBy: { displayOrder: "asc" },
    });

    return {
      success: true,
      data: drawings,
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * PATCH /api/v1/admin/storage/technical-drawings/:drawingId
   * Редактирование заголовка, вида ракурса и порядка чертежа
   */
  @Patch("technical-drawings/:drawingId")
  @HttpCode(HttpStatus.OK)
  async updateTechnicalDrawing(
    @Param("drawingId") drawingId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    this.authenticateAdmin(req);

    const parseRes = UpdateTechnicalDrawingSchema.safeParse(body);
    if (!parseRes.success) {
      throw new UnprocessableEntityError("VALIDATION_ERROR", "Некорректные параметры", parseRes.error.format());
    }

    const updated = await this.prisma.productTechnicalDrawing.update({
      where: { id: drawingId },
      data: {
        title: parseRes.data.title,
        viewType: parseRes.data.viewType,
        description: parseRes.data.description,
        displayOrder: parseRes.data.displayOrder,
      },
    });

    return {
      success: true,
      data: updated,
      message: "Технический чертеж обновлен",
    };
  }

  /**
   * DELETE /api/v1/admin/storage/technical-drawings/:drawingId
   * Удаление технического чертежа
   */
  @Delete("technical-drawings/:drawingId")
  @HttpCode(HttpStatus.OK)
  async deleteTechnicalDrawing(@Param("drawingId") drawingId: string, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);

    const drawing = await this.prisma.productTechnicalDrawing.findUnique({
      where: { id: drawingId },
    });
    if (!drawing) {
      throw new NotFoundError("DRAWING_NOT_FOUND", "Чертеж не найден");
    }

    await this.prisma.productTechnicalDrawing.delete({
      where: { id: drawingId },
    });

    return {
      success: true,
      data: { id: drawingId, productId: drawing.productId },
      message: "Технический чертеж удален",
    };
  }

  /**
   * PATCH /api/v1/admin/storage/technical-drawings/:drawingId/annotations
   * Сохранение черновика или чистовика аннотаций CAD-студии
   */
  @Patch("technical-drawings/:drawingId/annotations")
  @HttpCode(HttpStatus.OK)
  async saveDrawingAnnotations(
    @Param("drawingId") drawingId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest
  ) {
    const user = this.authenticateAdmin(req);
    validateDrawingUuid(drawingId);

    const parseRes = SaveDrawingAnnotationsSchema.safeParse(body);
    if (!parseRes.success) {
      throw new UnprocessableEntityError("VALIDATION_ERROR", "Некорректные параметры аннотаций", parseRes.error.format());
    }

    const currentDrawing = await this.prisma.productTechnicalDrawing.findUnique({
      where: { id: drawingId },
    });
    if (!currentDrawing) {
      throw new NotFoundError("DRAWING_NOT_FOUND", "Чертеж не найден");
    }

    const newVersion = (currentDrawing.version || 1) + 1;
    const { annotationsJson, compositeImageUrl, status } = parseRes.data;

    // Обновляем чертеж
    const updated = await this.prisma.productTechnicalDrawing.update({
      where: { id: drawingId },
      data: {
        ...(annotationsJson !== undefined ? { annotationsJson } : {}),
        ...(compositeImageUrl !== undefined ? { compositeImageUrl } : {}),
        ...(status ? { status } : {}),
        version: newVersion,
      },
    });

    // Сохраняем слепок в историю версий
    await this.prisma.productTechnicalDrawingVersion.create({
      data: {
        drawingId,
        version: newVersion,
        annotationsJson: annotationsJson ?? currentDrawing.annotationsJson,
        compositeImageUrl: compositeImageUrl ?? currentDrawing.compositeImageUrl,
        createdBy: user.sub,
      },
    });

    return {
      success: true,
      data: updated,
      message: "Аннотации чертежа успешно сохранены",
    };
  }

  /**
   * GET /api/v1/admin/storage/technical-drawings/:drawingId/versions
   * Получение истории ревизий аннотаций
   */
  @Get("technical-drawings/:drawingId/versions")
  @HttpCode(HttpStatus.OK)
  async getDrawingVersions(@Param("drawingId") drawingId: string, @Req() req: FastifyRequest) {
    this.authenticateAdmin(req);
    validateDrawingUuid(drawingId);

    const drawing = await this.prisma.productTechnicalDrawing.findUnique({
      where: { id: drawingId },
    });
    if (!drawing) {
      throw new NotFoundError("DRAWING_NOT_FOUND", "Чертеж не найден");
    }

    const versions = await this.prisma.productTechnicalDrawingVersion.findMany({
      where: { drawingId },
      orderBy: { version: "desc" },
      take: 30,
    });

    return {
      success: true,
      data: versions,
      meta: { timestamp: new Date().toISOString() },
    };
  }

  /**
   * POST /api/v1/admin/storage/technical-drawings/:drawingId/restore-version/:version
   * Восстановление аннотаций из выбранной ревизии
   */
  @Post("technical-drawings/:drawingId/restore-version/:version")
  @HttpCode(HttpStatus.OK)
  async restoreDrawingVersion(
    @Param("drawingId") drawingId: string,
    @Param("version") versionStr: string,
    @Req() req: FastifyRequest
  ) {
    const user = this.authenticateAdmin(req);
    validateDrawingUuid(drawingId);
    const targetVersion = parseInt(versionStr, 10);
    if (isNaN(targetVersion)) {
      throw new BadRequestError("INVALID_VERSION", "Номер версии должен быть целым числом");
    }

    const versionRecord = await this.prisma.productTechnicalDrawingVersion.findFirst({
      where: { drawingId, version: targetVersion },
    });
    if (!versionRecord) {
      throw new NotFoundError("VERSION_NOT_FOUND", `Ревизия #${targetVersion} не найдена`);
    }

    const currentDrawing = await this.prisma.productTechnicalDrawing.findUnique({
      where: { id: drawingId },
    });
    if (!currentDrawing) {
      throw new NotFoundError("DRAWING_NOT_FOUND", "Чертеж не найден");
    }

    const newVersion = (currentDrawing.version || 1) + 1;

    const updated = await this.prisma.productTechnicalDrawing.update({
      where: { id: drawingId },
      data: {
        annotationsJson: versionRecord.annotationsJson as any,
        compositeImageUrl: versionRecord.compositeImageUrl,
        version: newVersion,
      },
    });

    await this.prisma.productTechnicalDrawingVersion.create({
      data: {
        drawingId,
        version: newVersion,
        annotationsJson: versionRecord.annotationsJson as any,
        compositeImageUrl: versionRecord.compositeImageUrl,
        createdBy: user.sub,
      },
    });

    return {
      success: true,
      data: updated,
      message: `Аннотации успешно восстановлены из ревизии #${targetVersion}`,
    };
  }

  /**
   * POST /api/v1/admin/storage/technical-drawings/:drawingId/publish
   * Публикация аннотаций чертежа в витрину для покупателей
   */
  @Post("technical-drawings/:drawingId/publish")
  @HttpCode(HttpStatus.OK)
  async publishDrawingAnnotations(
    @Param("drawingId") drawingId: string,
    @Body() body: { compositeImageUrl?: string },
    @Req() req: FastifyRequest
  ) {
    this.authenticateAdmin(req);
    validateDrawingUuid(drawingId);

    const drawing = await this.prisma.productTechnicalDrawing.findUnique({
      where: { id: drawingId },
    });
    if (!drawing) {
      throw new NotFoundError("DRAWING_NOT_FOUND", "Чертеж не найден");
    }

    const updated = await this.prisma.productTechnicalDrawing.update({
      where: { id: drawingId },
      data: {
        status: "PUBLISHED",
        ...(body?.compositeImageUrl ? { compositeImageUrl: body.compositeImageUrl } : {}),
      },
    });

    return {
      success: true,
      data: updated,
      message: "Чертеж и аннотации опубликованы для покупателей в витрине",
    };
  }
}
