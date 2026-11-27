import { Injectable, Logger } from "@nestjs/common";
import * as crypto from "node:crypto";
import * as path from "node:path";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  IStorageService,
  GeneratePresignedUrlParams,
  PresignedUrlResult,
  VerifyPresignedUrlResult,
  UploadFileParams,
  UploadFileResult,
  DeleteFileParams,
  HeadObjectResult,
  GetObjectResult,
} from "./storage.interface";
import {
  R2Config,
  getR2Config,
  validateR2Config,
  maskSecret,
  FORBIDDEN_FILE_EXTENSIONS,
} from "../../config/r2.config";
import { BadRequestError, InternalServerError, ForbiddenError } from "../../utils/errors";

/**
 * Сервис интеграции с объектным хранилищем Cloudflare R2
 * STAGE 8.5: REAL CLOUDFLARE R2 TEST INTEGRATION
 * 
 * Особенности Cloudflare R2:
 * - $0 Egress Bandwidth (нулевая стоимость исходящего трафика).
 * - Совместимость с S3 API (AWS SDK S3 Client, SigV4).
 * - Фиксированный регион "auto".
 * - Разделение на приватный бакет выкроек и публичный CDN для изображений.
 */
@Injectable()
export class R2StorageService implements IStorageService {
  private readonly logger = new Logger(R2StorageService.name);
  private s3Client: S3Client | null = null;
  public readonly config: R2Config;

  // Согласованные лимиты размеров файлов (Stage 8.5.1)
  public static readonly MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 МБ для изображений
  public static readonly MAX_PDF_SIZE_BYTES = 30 * 1024 * 1024;   // 30 МБ для PDF выкроек
  public static readonly MAX_GLB_SIZE_BYTES = 50 * 1024 * 1024;   // 50 МБ для 3D GLB моделей

  constructor() {
    this.config = getR2Config();
    this.initClientIfConfigured();
  }

  /**
   * Инициализация S3 клиента Cloudflare R2 при наличии учетных данных
   */
  private initClientIfConfigured(): void {
    const validation = validateR2Config();
    if (!validation.isValid) {
      this.logger.warn(
        `Cloudflare R2 учетные данные не настроены. Отсутствуют: ${validation.missingFields.join(", ")}. Хранилище ожидает конфигурации.`
      );
      return;
    }

    this.logger.log(
      `Инициализация Cloudflare R2: endpoint="${this.config.endpoint}", patternBucket="${this.config.patternBucket}", imagesBucket="${this.config.imagesBucket}", keyId="${maskSecret(this.config.accessKeyId)}"`
    );

    this.s3Client = new S3Client({
      endpoint: this.config.endpoint,
      region: this.config.region, // "auto" для Cloudflare R2
      credentials: {
        accessKeyId: this.config.accessKeyId,
        secretAccessKey: this.config.secretAccessKey,
      },
      // Cloudflare R2 поддерживает path-style URL
      forcePathStyle: true,
    });
  }

  /**
   * Обязательная проверка конфигурации при старте приложения
   * Вызывается, если STORAGE_DRIVER="r2".
   * В случае отсутствия обязательных переменных выбрасывает явную ошибку,
   * исключая скрытое переключение на mock-драйвер.
   */
  public validateStartupConfig(): void {
    const validation = validateR2Config();
    if (!validation.isValid) {
      const msg = `Ошибка конфигурации Cloudflare R2: отсутствуют обязательные переменные окружения: ${validation.missingFields.join(
        ", "
      )}. При STORAGE_DRIVER=r2 все учетные данные должны быть заданы в .env.`;
      this.logger.error(msg);
      throw new BadRequestError("R2_CONFIG_INVALID", msg);
    }

    if (!this.s3Client) {
      this.initClientIfConfigured();
    }
  }

  /**
   * Получение инстанса S3 клиента или выброс ошибки отсутствия конфигурации
   */
  private getClient(): S3Client {
    if (!this.s3Client) {
      this.validateStartupConfig();
    }
    return this.s3Client!;
  }

  /**
   * Генерация защищенной временной ссылки на скачивание (Presigned GET URL)
   * Предназначена исключительно для приватного бакета lekalojiide-pattern-files-dev
   */
  async generatePresignedGetUrl(
    params: GeneratePresignedUrlParams
  ): Promise<PresignedUrlResult> {
    const client = this.getClient();

    if (!params.s3Bucket || !params.s3Key || !params.fileName) {
      throw new BadRequestError(
        "INVALID_STORAGE_PARAMS",
        "Параметры хранилища s3Bucket, s3Key и fileName обязательны"
      );
    }

    // Время жизни ссылки строго 600 секунд (10 минут) согласно регламенту
    const expiresInSeconds = params.expiresInSeconds ?? 600;

    try {
      const safeFileName = encodeURIComponent(params.fileName).replace(/'/g, "%27");
      const command = new GetObjectCommand({
        Bucket: params.s3Bucket,
        Key: params.s3Key,
        ResponseContentDisposition: `attachment; filename="${params.fileName}"; filename*=UTF-8''${safeFileName}`,
      });

      const downloadUrl = await getSignedUrl(client, command, {
        expiresIn: expiresInSeconds,
      });

      return {
        downloadUrl,
        expiresInSeconds,
        fileName: params.fileName,
      };
    } catch (err: any) {
      this.logger.error(`Ошибка генерации Presigned URL для R2 (${params.s3Key}): ${err?.message}`);
      throw new InternalServerError(
        "R2_PRESIGNED_URL_ERROR",
        "Не удалось сгенерировать временную ссылку на скачивание файла из Cloudflare R2"
      );
    }
  }

  /**
   * Верификация срока действия и параметров временной ссылки
   */
  verifyPresignedUrl(url: string): VerifyPresignedUrlResult {
    try {
      const parsedUrl = new URL(url);
      const amzDate = parsedUrl.searchParams.get("X-Amz-Date");
      const amzExpires = parsedUrl.searchParams.get("X-Amz-Expires");
      const amzSignature = parsedUrl.searchParams.get("X-Amz-Signature");

      if (!amzDate || !amzExpires || !amzSignature) {
        return { valid: false, reason: "MALFORMED_URL" };
      }

      if (amzSignature.length !== 64 || !/^[0-9a-f]+$/i.test(amzSignature)) {
        return { valid: false, reason: "INVALID_SIGNATURE" };
      }

      // Проверка формата X-Amz-Date: YYYYMMDDTHHMMSSZ
      const year = parseInt(amzDate.slice(0, 4), 10);
      const month = parseInt(amzDate.slice(4, 6), 10) - 1;
      const day = parseInt(amzDate.slice(6, 8), 10);
      const hour = parseInt(amzDate.slice(9, 11), 10);
      const min = parseInt(amzDate.slice(11, 13), 10);
      const sec = parseInt(amzDate.slice(13, 15), 10);

      const requestTimestamp = Date.UTC(year, month, day, hour, min, sec);
      const expiresSeconds = parseInt(amzExpires, 10);

      if (isNaN(requestTimestamp) || isNaN(expiresSeconds)) {
        return { valid: false, reason: "MALFORMED_URL" };
      }

      const expiresAt = requestTimestamp + expiresSeconds * 1000;
      if (Date.now() > expiresAt) {
        return { valid: false, reason: "EXPIRED" };
      }

      return { valid: true };
    } catch {
      return { valid: false, reason: "MALFORMED_URL" };
    }
  }

  /**
   * Загрузка файла в Cloudflare R2
   * Включает проверку безопасности (запрет исполняемого кода, лимиты размеров, расчет SHA-256)
   */
  async uploadFile(params: UploadFileParams): Promise<UploadFileResult> {
    // 1. Проверка на запрещенные расширения файлов (защита от RCE / malware)
    const fileExt = path.extname(params.key || params.fileName || "").toLowerCase();
    if (FORBIDDEN_FILE_EXTENSIONS.includes(fileExt)) {
      throw new BadRequestError(
        "FILE_TYPE_NOT_ALLOWED",
        `Загрузка исполняемых файлов (${fileExt}) строго запрещена политикой безопасности хранилища`
      );
    }

    // 2. Проверка лимитов размеров файлов: PDF 30 МБ, GLB 50 МБ, изображения 10 МБ
    const isImageBucket = params.bucket === this.config.imagesBucket;
    let maxAllowedSize: number;
    if (isImageBucket || [".jpg", ".jpeg", ".png", ".webp", ".avif", ".svg"].includes(fileExt)) {
      maxAllowedSize = R2StorageService.MAX_IMAGE_SIZE_BYTES;
    } else if (fileExt === ".glb" || fileExt === ".gltf") {
      maxAllowedSize = R2StorageService.MAX_GLB_SIZE_BYTES;
    } else if (fileExt === ".pdf") {
      maxAllowedSize = R2StorageService.MAX_PDF_SIZE_BYTES;
    } else {
      maxAllowedSize = R2StorageService.MAX_GLB_SIZE_BYTES;
    }

    if (params.body.length > maxAllowedSize) {
      throw new BadRequestError(
        "FILE_SIZE_EXCEEDED",
        `Превышен максимальный размер файла (${params.body.length} байт). Лимит: ${maxAllowedSize} байт`
      );
    }

    const client = this.getClient();

    const fileSizeBytes = params.body.length;
    const sha256Hash = crypto.createHash("sha256").update(params.body).digest("hex");

    try {
      const command = new PutObjectCommand({
        Bucket: params.bucket,
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
        ContentDisposition: params.fileName
          ? `inline; filename="${params.fileName}"`
          : undefined,
        Metadata: {
          "sha256-checksum": sha256Hash,
        },
      });

      await client.send(command);

      const publicUrl = params.isPublic
        ? this.getPublicUrl(params.bucket, params.key)
        : undefined;

      return {
        bucket: params.bucket,
        key: params.key,
        publicUrl,
        fileSizeBytes,
        contentType: params.contentType,
        sha256Hash,
      };
    } catch (err: any) {
      this.logger.error(`Ошибка загрузки файла в Cloudflare R2 (${params.bucket}/${params.key}): ${err?.message}`);
      throw new InternalServerError(
        "R2_UPLOAD_ERROR",
        `Ошибка сохранения файла в Cloudflare R2: ${err?.message || "Неизвестная ошибка"}`
      );
    }
  }

  /**
   * Получение объекта (буфера) из Cloudflare R2
   */
  async getObject(bucket: string, key: string): Promise<GetObjectResult> {
    const client = this.getClient();

    try {
      const res = await client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
        })
      );

      const chunks: Buffer[] = [];
      for await (const chunk of res.Body as any) {
        chunks.push(Buffer.from(chunk));
      }
      const body = Buffer.concat(chunks);

      return {
        body,
        contentType: res.ContentType || "application/octet-stream",
        contentLength: res.ContentLength || body.length,
        etag: res.ETag,
      };
    } catch (err: any) {
      this.logger.error(`Ошибка скачивания объекта Cloudflare R2 (${bucket}/${key}): ${err?.message}`);
      throw new BadRequestError("FILE_NOT_FOUND", `Файл ${key} не найден в бакете ${bucket}`);
    }
  }

  /**
   * Получение метаданных объекта (HeadObject)
   */
  async headObject(bucket: string, key: string): Promise<HeadObjectResult | null> {
    const client = this.getClient();

    try {
      const res = await client.send(
        new HeadObjectCommand({
          Bucket: bucket,
          Key: key,
        })
      );

      return {
        exists: true,
        contentLength: res.ContentLength,
        contentType: res.ContentType,
        etag: res.ETag,
        lastModified: res.LastModified,
        metadata: res.Metadata,
      };
    } catch (err: any) {
      if (err?.name === "NotFound" || err?.$metadata?.httpStatusCode === 404) {
        return null;
      }
      this.logger.error(`Ошибка выполнения HeadObject R2 (${bucket}/${key}): ${err?.message}`);
      throw err;
    }
  }

  /**
   * Проверка существования объекта
   */
  async objectExists(bucket: string, key: string): Promise<boolean> {
    const head = await this.headObject(bucket, key);
    return head !== null && head.exists;
  }

  /**
   * Удаление файла из Cloudflare R2
   */
  async deleteFile(params: DeleteFileParams): Promise<void> {
    const client = this.getClient();

    try {
      const command = new DeleteObjectCommand({
        Bucket: params.bucket,
        Key: params.key,
      });

      await client.send(command);
    } catch (err: any) {
      this.logger.error(`Ошибка удаления файла из Cloudflare R2 (${params.bucket}/${params.key}): ${err?.message}`);
      // Не прерываем выполнение, если объект уже отсутствует
    }
  }

  /**
   * Получение прямого публичного CDN URL файла
   * Применяется только для бакета изображений lekalojiide-product-images-dev
   * Запрещено применять для приватного бакета выкроек!
   */
  getPublicUrl(bucket: string, key: string): string {
    if (bucket === this.config.patternBucket) {
      throw new ForbiddenError(
        "PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS",
        "Прямой публичный доступ к бакету лекал строго запрещен. Используйте Presigned URL с TTL 600 секунд."
      );
    }

    if (this.config.publicImagesUrl) {
      const domain = this.config.publicImagesUrl.replace(/\/+$/, "");
      return `${domain}/${key}`;
    }

    const endpoint = this.config.endpoint.replace(/\/+$/, "");
    return `${endpoint}/${bucket}/${key}`;
  }
}
