import { BadRequestError } from "./errors";

/**
 * Минимальный размер реального производственного лекала (1 КБ).
 * Файлы меньшего размера (например, 79 байт или 335 байт) являются
 * синтетическими заглушками, тестовыми дамми или демо-файлами и непригодны для пошива.
 */
export const MIN_PRODUCTION_PATTERN_SIZE_BYTES = 1024;

/**
 * Маркеры известных демонстрационных заглушек и фиктивных файлов
 */
const DEMO_KEYWORDS = ["demo", "stub", "dummy", "fake", "заглушка", "демо", "фиктивн", "образец"];

export type PatternUnavailableReason =
  | "NO_DIGITAL_FILE"
  | "FILE_INACTIVE"
  | "NO_CURRENT_VERSION"
  | "INVALID_MIME_TYPE"
  | "INVALID_STORAGE_KEY"
  | "DEMO_OR_TEST_STUB"
  | "UNVERIFIED_PATTERN_FILE"
  | "DRAFT_PATTERN_FILE"
  | "MISSING_INSTRUCTIONS";

export type InstructionUnavailableReason =
  | "MISSING_INSTRUCTIONS"
  | "INSTRUCTION_INACTIVE"
  | "INSTRUCTION_NO_VERSION"
  | "INSTRUCTION_INVALID_MIME"
  | "INSTRUCTION_INVALID_STORAGE_KEY"
  | "INSTRUCTION_DEMO_OR_STUB";

export interface InstructionAvailabilityResult {
  isAvailable: boolean;
  reason?: InstructionUnavailableReason;
  message?: string;
  instructionId?: string;
  version?: number;
  fileName?: string;
  fileSizeBytes?: number;
  createdAt?: string | Date;
}

export interface PatternAvailabilityResult {
  isAvailable: boolean;
  reason?: PatternUnavailableReason;
  message?: string;
  versionNumber?: number;
  fileSizeBytes?: number;
}

/**
 * Проверяет, является ли файл демонстрационной заглушкой или тестовым стабом
 */
export function isDemoOrStubFile(fileVersion: {
  fileSizeBytes?: bigint | number | null;
  originalFileName?: string | null;
  s3Key?: string | null;
  changelog?: string | null;
}): boolean {
  const size = Number(fileVersion.fileSizeBytes ?? 0);

  // 1. Проверка по минимальному размеру реальной выкройки
  if (size < MIN_PRODUCTION_PATTERN_SIZE_BYTES) {
    return true;
  }

  // 2. Проверка по ключевым словам в имени файла
  const fileName = (fileVersion.originalFileName || "").toLowerCase();
  if (DEMO_KEYWORDS.some((kw) => fileName.includes(kw))) {
    return true;
  }

  // 3. Проверка по S3-ключу
  const s3Key = (fileVersion.s3Key || "").toLowerCase();
  if (DEMO_KEYWORDS.some((kw) => s3Key.includes(kw))) {
    return true;
  }

  // 4. Проверка по журналу изменений (changelog)
  const changelog = (fileVersion.changelog || "").toLowerCase();
  if (DEMO_KEYWORDS.some((kw) => changelog.includes(kw))) {
    return true;
  }

  return false;
}

/**
 * Серверная проверка наличия валидной PDF-инструкции по пошиву для товара (TASK 51).
 * Обязательное условие Purchase Guard как для одиночной покупки, так и для комплекта ALL.
 */
export function checkProductInstructionAvailability(product?: {
  id?: string;
  instructions?: Array<{
    id?: string;
    productId?: string;
    title?: string | null;
    s3Bucket?: string | null;
    s3Key?: string | null;
    fileName?: string | null;
    mimeType?: string | null;
    fileSizeBytes?: bigint | number | null;
    checksumSha256?: string | null;
    version?: number | null;
    isActive?: boolean | null;
    deletedAt?: Date | string | null;
    fileVersion?: any;
    versions?: any[];
    createdAt?: Date | string;
  }>;
} | null): InstructionAvailabilityResult {
  const instructions = product?.instructions;
  if (!instructions || instructions.length === 0) {
    return {
      isAvailable: false,
      reason: "MISSING_INSTRUCTIONS",
      message: "Отсутствует инструкция по пошиву (PDF). Покупка временно заблокирована.",
    };
  }

  // Отбираем только активные, неудалённые записи, принадлежащие этому товару
  const activeInstructions = instructions.filter((inst) => {
    if (!inst) return false;
    if (inst.isActive === false) return false;
    if (inst.deletedAt) return false;
    if (product?.id && inst.productId && inst.productId !== product.id) return false;
    return true;
  });

  if (activeInstructions.length === 0) {
    return {
      isAvailable: false,
      reason: "INSTRUCTION_INACTIVE",
      message: "Инструкция по пошиву не активна или удалена. Покупка временно заблокирована.",
    };
  }

  const latest = [...activeInstructions].sort(
    (a, b) => (Number(b.version) || 0) - (Number(a.version) || 0)
  )[0];

  // Проверка версии (ProductInstruction.version >= 1; если переданы вложенные versions/fileVersion — они не должны быть пустыми)
  if (
    typeof latest.version !== "number" ||
    latest.version < 1 ||
    latest.fileVersion === null ||
    (Array.isArray(latest.versions) && latest.versions.length === 0)
  ) {
    return {
      isAvailable: false,
      reason: "INSTRUCTION_NO_VERSION",
      message: "У инструкции по пошиву отсутствует доступная версия файла (FileVersion).",
    };
  }

  // Проверка storage key и bucket
  if (
    !latest.s3Key ||
    latest.s3Key.trim().length === 0 ||
    !latest.s3Bucket ||
    latest.s3Bucket.trim().length === 0
  ) {
    return {
      isAvailable: false,
      reason: "INSTRUCTION_INVALID_STORAGE_KEY",
      message: "Файл инструкции отсутствует в защищённом хранилище (пустой storage key).",
    };
  }

  // Проверка формата PDF (MIME и расширение)
  const fileName = (latest.fileName || "").trim();
  if (latest.mimeType && latest.mimeType.toLowerCase() !== "application/pdf") {
    return {
      isAvailable: false,
      reason: "INSTRUCTION_INVALID_MIME",
      message: "Инструкция должна быть в формате PDF (application/pdf).",
    };
  }
  if (!fileName || !fileName.toLowerCase().endsWith(".pdf")) {
    return {
      isAvailable: false,
      reason: "INSTRUCTION_INVALID_MIME",
      message: "Имя файла инструкции не соответствует формату PDF (.pdf).",
    };
  }

  // Проверка на пустой файл / демо-заглушку
  if (
    isDemoOrStubFile({
      fileSizeBytes: latest.fileSizeBytes,
      originalFileName: latest.fileName,
      s3Key: latest.s3Key,
      changelog: latest.title,
    })
  ) {
    return {
      isAvailable: false,
      reason: "INSTRUCTION_DEMO_OR_STUB",
      message: "Инструкция по пошиву является тестовой заглушкой и не готова к продаже.",
      instructionId: latest.id,
      version: latest.version,
      fileName: latest.fileName || undefined,
      fileSizeBytes: Number(latest.fileSizeBytes ?? 0),
    };
  }

  return {
    isAvailable: true,
    instructionId: latest.id,
    version: latest.version,
    fileName: latest.fileName || undefined,
    fileSizeBytes: Number(latest.fileSizeBytes ?? 0),
    createdAt: latest.createdAt,
  };
}

/**
 * Внутренняя проверка наличия файла у конкретного варианта (DigitalFile + FileVersion)
 */
export function checkSingleVariantFile(variant: {
  sku?: string;
  isActive?: boolean;
  digitalFiles?: Array<{
    id?: string;
    isActive?: boolean;
    fileType?: string;
    currentVersionId?: string | null;
    currentVersion?: {
      id?: string;
      versionNumber?: number;
      fileSizeBytes?: bigint | number;
      originalFileName?: string | null;
      mimeType?: string | null;
      s3Key?: string | null;
      changelog?: string | null;
    } | null;
    versions?: Array<{
      id?: string;
      versionNumber?: number;
      fileSizeBytes?: bigint | number;
      originalFileName?: string | null;
      mimeType?: string | null;
      s3Key?: string | null;
      changelog?: string | null;
    }>;
  }>;
}): PatternAvailabilityResult {
  // 3. Проверка наличия цифровых файлов (DigitalFile)
  const digitalFiles = variant.digitalFiles || [];
  const activePatternFile = digitalFiles.find(
    (df) => df.isActive !== false && (!df.fileType || df.fileType === "PATTERN")
  );

  if (!activePatternFile) {
    return {
      isAvailable: false,
      reason: "NO_DIGITAL_FILE",
      message: "Выкройка пока готовится конструктором",
    };
  }

  // 4. Определение актуальной версии лекала
  let currentVersion = activePatternFile.currentVersion;
  if (!currentVersion && activePatternFile.currentVersionId && activePatternFile.versions) {
    currentVersion = activePatternFile.versions.find(
      (v) => v.id === activePatternFile.currentVersionId
    ) || null;
  }

  // Если currentVersion явно не привязана, берем версию с максимальным versionNumber
  if (!currentVersion && activePatternFile.versions && activePatternFile.versions.length > 0) {
    const sorted = [...activePatternFile.versions].sort(
      (a, b) => (b.versionNumber || 0) - (a.versionNumber || 0)
    );
    currentVersion = sorted[0];
  }

  if (!currentVersion) {
    return {
      isAvailable: false,
      reason: "NO_CURRENT_VERSION",
      message: "Файл выкройки готовится к публикации (актуальная версия не назначена)",
    };
  }

  // 5. Проверка MIME-типа и хранилища
  if (currentVersion.mimeType && currentVersion.mimeType !== "application/pdf") {
    return {
      isAvailable: false,
      reason: "INVALID_MIME_TYPE",
      message: "Формат файла не соответствует стандарту PDF-лекал",
    };
  }

  if (!currentVersion.s3Key || currentVersion.s3Key.trim().length === 0) {
    return {
      isAvailable: false,
      reason: "INVALID_STORAGE_KEY",
      message: "Файл лекала не найден в защищенном хранилище",
    };
  }

  // 6. Проверка на демо-заглушки и синтетические стабы
  if (isDemoOrStubFile(currentVersion)) {
    return {
      isAvailable: false,
      reason: "DEMO_OR_TEST_STUB",
      message: "Выкройка пока готовится конструктором (доступна только тестовая заглушка)",
      versionNumber: currentVersion.versionNumber,
      fileSizeBytes: Number(currentVersion.fileSizeBytes),
    };
  }

  // 7. Проверка статуса верификации конструктором
  if ((currentVersion as any).isVerified === false) {
    return {
      isAvailable: false,
      reason: "UNVERIFIED_PATTERN_FILE",
      message: "Файл выкройки ожидает завершения верификации конструктором",
      versionNumber: currentVersion.versionNumber,
      fileSizeBytes: Number(currentVersion.fileSizeBytes),
    };
  }

  // 8. Проверка на статус черновика (DRAFT)
  if (
    (activePatternFile as any).status === "DRAFT" ||
    (currentVersion as any).status === "DRAFT"
  ) {
    return {
      isAvailable: false,
      reason: "DRAFT_PATTERN_FILE",
      message: "Файл выкройки находится в статусе черновика и не опубликован",
      versionNumber: currentVersion.versionNumber,
      fileSizeBytes: Number(currentVersion.fileSizeBytes),
    };
  }

  // Файл прошел все проверки и является действующим производственным лекалом
  return {
    isAvailable: true,
    versionNumber: currentVersion.versionNumber,
    fileSizeBytes: Number(currentVersion.fileSizeBytes),
  };
}

/**
 * Проверяет наличие действующего производственного PDF-лекала для варианта товара
 * или всех входящих размеров, если это комплект ALL (bundle).
 */
export function checkPatternAvailability(
  variant: {
    sku?: string;
    isActive?: boolean;
    size?: { code?: string } | null;
    product?: { id?: string; title?: string; isActive?: boolean; instructions?: any[] };
    digitalFiles?: Array<{
      id?: string;
      isActive?: boolean;
      fileType?: string;
      currentVersionId?: string | null;
      currentVersion?: {
        id?: string;
        versionNumber?: number;
        fileSizeBytes?: bigint | number;
        originalFileName?: string | null;
        mimeType?: string | null;
        s3Key?: string | null;
        changelog?: string | null;
      } | null;
      versions?: Array<{
        id?: string;
        versionNumber?: number;
        fileSizeBytes?: bigint | number;
        originalFileName?: string | null;
        mimeType?: string | null;
        s3Key?: string | null;
        changelog?: string | null;
      }>;
    }>;
  },
  childVariants?: Array<{
    sku?: string;
    isActive?: boolean;
    size?: { code?: string } | null;
    digitalFiles?: Array<{
      id?: string;
      isActive?: boolean;
      fileType?: string;
      currentVersionId?: string | null;
      currentVersion?: {
        id?: string;
        versionNumber?: number;
        fileSizeBytes?: bigint | number;
        originalFileName?: string | null;
        mimeType?: string | null;
        s3Key?: string | null;
        changelog?: string | null;
      } | null;
      versions?: Array<{
        id?: string;
        versionNumber?: number;
        fileSizeBytes?: bigint | number;
        originalFileName?: string | null;
        mimeType?: string | null;
        s3Key?: string | null;
        changelog?: string | null;
      }>;
    }>;
  }>
): PatternAvailabilityResult {
  // 1. Проверка активности самого варианта
  if (variant.isActive === false) {
    return {
      isAvailable: false,
      reason: "FILE_INACTIVE",
      message: "Данный вариант выкройки временно недоступен",
    };
  }

  // 2. Проверка активности товара
  if (variant.product && variant.product.isActive === false) {
    return {
      isAvailable: false,
      reason: "FILE_INACTIVE",
      message: "Выкройка снята с публикации",
    };
  }

  // 2.5. TASK 51: Обязательная проверка наличия валидной PDF-инструкции по пошиву
  if (variant.product) {
    const instCheck = checkProductInstructionAvailability(variant.product);
    if (!instCheck.isAvailable) {
      return {
        isAvailable: false,
        reason: "MISSING_INSTRUCTIONS",
        message: instCheck.message || "Отсутствует инструкция по пошиву (PDF)",
      };
    }
  }

  const isBundle = variant.size?.code === "ALL" || variant.sku?.includes("-ALL-");

  // Сначала проверяем: возможно, для самого варианта загружен отдельный производственный PDF
  const directResult = checkSingleVariantFile(variant);
  if (directResult.isAvailable) {
    return directResult;
  }

  // Если это не комплект ALL — возвращаем результат прямой проверки
  if (!isBundle) {
    return directResult;
  }

  // Если это комплект ALL и childVariants не переданы — опираемся на directResult
  if (!childVariants) {
    return directResult;
  }

  // Для комплекта ALL: если дочерних вариантов нет вообще — комплект недоступен
  if (childVariants.length === 0) {
    return {
      isAvailable: false,
      reason: "NO_DIGITAL_FILE",
      message: "Комплект выкроек пока готовится конструктором",
    };
  }

  // Проверяем каждый активный отдельный размер, входящий в комплект
  for (const child of childVariants) {
    if (child.isActive === false) {
      continue;
    }
    const childRes = checkSingleVariantFile(child);
    if (!childRes.isAvailable) {
      return {
        isAvailable: false,
        reason: childRes.reason,
        message: childRes.message || `Размер ${child.sku || ""} пока готовится конструктором`,
        versionNumber: childRes.versionNumber,
        fileSizeBytes: childRes.fileSizeBytes,
      };
    }
  }

  return {
    isAvailable: true,
  };
}

export interface FullBundleAvailabilityResult {
  isAvailable: boolean;
  totalVariantsCount: number;
  availableVariantsCount: number;
  reason?: PatternUnavailableReason;
  message?: string;
  instructionStatus?: InstructionAvailabilityResult;
  blockingReasons?: string[];
}

/**
 * Проверяет доступность полного комплекта ALL на уровне товара (без фиктивного ProductVariant).
 * Комплект доступен ТОЛЬКО если товар активен, hasBundleOption=true, bundlePrice>0,
 * имеется валидная PDF-инструкция и 100% всех активных обычных вариантов (размеры x ростовки x форматы) проходят Purchase Guard.
 */
export function checkFullBundleAvailability(product: {
  id?: string;
  title?: string;
  isActive?: boolean;
  hasBundleOption?: boolean;
  bundlePrice?: any;
  instructions?: any[];
  variants?: Array<{
    sku?: string;
    isActive?: boolean;
    size?: { code?: string } | null;
    digitalFiles?: any[];
  }>;
}): FullBundleAvailabilityResult {
  if (!product || product.isActive === false) {
    return {
      isAvailable: false,
      totalVariantsCount: 0,
      availableVariantsCount: 0,
      reason: "FILE_INACTIVE",
      message: "Выкройка снята с публикации",
      blockingReasons: ["PRODUCT_INACTIVE"],
    };
  }

  const bundlePriceNum = Number(product.bundlePrice ?? 0);
  if (!product.hasBundleOption || !bundlePriceNum || bundlePriceNum <= 0) {
    return {
      isAvailable: false,
      totalVariantsCount: 0,
      availableVariantsCount: 0,
      reason: "FILE_INACTIVE",
      message: "Комплект ALL для данной модели не настроен",
      blockingReasons: ["BUNDLE_NOT_CONFIGURED"],
    };
  }

  const regularVariants = (product.variants || []).filter(
    (v) => v.isActive !== false && v.size?.code !== "ALL"
  );

  const instructionStatus = checkProductInstructionAvailability(product);

  if (regularVariants.length === 0) {
    return {
      isAvailable: false,
      totalVariantsCount: 0,
      availableVariantsCount: 0,
      reason: !instructionStatus.isAvailable ? "MISSING_INSTRUCTIONS" : "NO_DIGITAL_FILE",
      message: !instructionStatus.isAvailable
        ? instructionStatus.message
        : "Комплект ALL пока готовится конструктором (нет активных вариантов)",
      instructionStatus,
      blockingReasons: [
        ...(!instructionStatus.isAvailable ? ["MISSING_INSTRUCTIONS"] : []),
        "NO_ACTIVE_VARIANTS",
      ],
    };
  }

  let availableVariantsCount = 0;
  let firstFailure: PatternAvailabilityResult | null = null;
  const blockingReasonsSet = new Set<string>();

  if (!instructionStatus.isAvailable) {
    blockingReasonsSet.add("MISSING_INSTRUCTIONS");
    if (instructionStatus.reason && instructionStatus.reason !== "MISSING_INSTRUCTIONS") {
      blockingReasonsSet.add(instructionStatus.reason);
    }
  }

  for (const v of regularVariants) {
    const res = checkSingleVariantFile(v);
    if (res.isAvailable) {
      availableVariantsCount++;
    } else {
      if (!firstFailure) {
        firstFailure = res;
      }
      if (res.reason) {
        blockingReasonsSet.add(res.reason);
      }
    }
  }

  if (!instructionStatus.isAvailable) {
    return {
      isAvailable: false,
      totalVariantsCount: regularVariants.length,
      availableVariantsCount,
      reason: "MISSING_INSTRUCTIONS",
      message:
        instructionStatus.message ||
        "Отсутствует инструкция по пошиву (PDF). Покупка комплекта ALL заблокирована.",
      instructionStatus,
      blockingReasons: Array.from(blockingReasonsSet),
    };
  }

  if (firstFailure) {
    return {
      isAvailable: false,
      totalVariantsCount: regularVariants.length,
      availableVariantsCount,
      reason: firstFailure.reason,
      message:
        firstFailure.message ||
        `Комплект ALL пока готовится конструктором (готово ${availableVariantsCount} из ${regularVariants.length} вариантов)`,
      instructionStatus,
      blockingReasons: Array.from(blockingReasonsSet),
    };
  }

  return {
    isAvailable: true,
    totalVariantsCount: regularVariants.length,
    availableVariantsCount,
    instructionStatus,
    blockingReasons: [],
  };
}

/**
 * Выбрасывает BadRequestError("MISSING_INSTRUCTIONS" | "PATTERN_FILE_NOT_READY"),
 * если вариант или инструкция товара не готовы к продаже.
 */
export function assertPatternAvailable(
  variant: any,
  contextMessage?: string,
  childVariants?: any[]
): void {
  const result = checkPatternAvailability(variant, childVariants);
  if (!result.isAvailable) {
    const sku = variant?.sku || "";
    const title = variant?.product?.title ? ` «${variant.product.title}»` : "";
    const detail = contextMessage ? ` (${contextMessage})` : "";
    const errorCode =
      result.reason === "MISSING_INSTRUCTIONS"
        ? "MISSING_INSTRUCTIONS"
        : "PATTERN_FILE_NOT_READY";
    throw new BadRequestError(
      errorCode,
      result.message ||
        `Выкройка${title} [${sku}] пока готовится конструктором и недоступна для заказа${detail}`
    );
  }
}
