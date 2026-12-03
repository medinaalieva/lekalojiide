/**
 * Конфигурация и валидация Cloudflare R2 Storage
 * STAGE 8.5: REAL CLOUDFLARE R2 TEST INTEGRATION
 */

export interface R2Config {
  accountId?: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint: string;
  patternBucket: string;
  imagesBucket: string;
  publicImagesUrl?: string;
  region: string;
}

export interface R2ValidationResult {
  isValid: boolean;
  missingFields: string[];
  config: R2Config;
}

/**
 * Безопасная маскировка секретных ключей для логов
 * Никогда не выводит полный секретный ключ в консоль или лог-файлы
 */
export function maskSecret(secret?: string): string {
  if (!secret) return "[NOT_SET]";
  if (secret.length <= 8) return "***";
  const start = secret.slice(0, 4);
  const end = secret.slice(-4);
  return `${start}...${end}`;
}

/**
 * Извлечение конфигурации Cloudflare R2 из переменных окружения
 */
export function getR2Config(env: NodeJS.ProcessEnv = process.env): R2Config {
  const accountId = env.R2_ACCOUNT_ID?.trim() || "";
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim() || "";
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim() || "";
  
  // Endpoint может быть задан явно (R2_ENDPOINT) или сформирован из R2_ACCOUNT_ID
  let endpoint = env.R2_ENDPOINT?.trim() || "";
  if (!endpoint && accountId) {
    endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
  }

  const patternBucket = env.R2_PATTERN_BUCKET?.trim() || "lekalojiide-pattern-files-dev";
  const imagesBucket = env.R2_IMAGES_BUCKET?.trim() || "lekalojiide-product-images-dev";
  const publicImagesUrl = env.R2_PUBLIC_IMAGES_URL?.trim() || "";
  const region = "auto"; // Cloudflare R2 всегда использует регион "auto"

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    endpoint,
    patternBucket,
    imagesBucket,
    publicImagesUrl,
    region,
  };
}

/**
 * Валидация наличия обязательных учетных данных Cloudflare R2
 */
export function validateR2Config(env: NodeJS.ProcessEnv = process.env): R2ValidationResult {
  const config = getR2Config(env);
  const missingFields: string[] = [];

  if (!config.endpoint) {
    missingFields.push("R2_ENDPOINT (или R2_ACCOUNT_ID)");
  }
  if (!config.accessKeyId) {
    missingFields.push("R2_ACCESS_KEY_ID");
  }
  if (!config.secretAccessKey) {
    missingFields.push("R2_SECRET_ACCESS_KEY");
  }

  // Task 27: В production обязательны явные production-бакеты (запрет случайного использования -dev бакетов)
  if (env.NODE_ENV === "production") {
    if (!env.R2_PATTERN_BUCKET?.trim()) {
      missingFields.push("R2_PATTERN_BUCKET");
    } else if (config.patternBucket.endsWith("-dev")) {
      missingFields.push("R2_PATTERN_BUCKET (dev-бакет запрещён в production)");
    }
    if (!env.R2_IMAGES_BUCKET?.trim()) {
      missingFields.push("R2_IMAGES_BUCKET");
    } else if (config.imagesBucket.endsWith("-dev")) {
      missingFields.push("R2_IMAGES_BUCKET (dev-бакет запрещён в production)");
    }
    if (!config.publicImagesUrl) {
      missingFields.push("R2_PUBLIC_IMAGES_URL");
    }
  }

  return {
    isValid: missingFields.length === 0,
    missingFields,
    config,
  };
}

/**
 * Разрешенные MIME-типы для изображений в публичном бакете картинок
 * (image/svg+xml исключён для защиты от Stored XSS на публичном CDN)
 */
export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
];

/**
 * Разрешенные MIME-типы по расширениям для приватного и публичного бакетов
 */
export const ALLOWED_MIME_BY_EXTENSION: Record<string, string[]> = {
  ".pdf": ["application/pdf"],
  ".dxf": ["application/dxf", "application/octet-stream", "text/plain", "image/vnd.dxf"],
  ".glb": ["model/gltf-binary", "application/octet-stream"],
  ".gltf": ["model/gltf+json", "application/json"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".png": ["image/png"],
  ".webp": ["image/webp"],
  ".avif": ["image/avif"],
};

/**
 * Запрещенные опасные расширения файлов (защита от загрузки исполняемого кода)
 */
export const FORBIDDEN_FILE_EXTENSIONS = [
  ".exe",
  ".bat",
  ".cmd",
  ".sh",
  ".bash",
  ".php",
  ".phtml",
  ".cgi",
  ".pl",
  ".py",
  ".js",
  ".mjs",
  ".ts",
  ".vbs",
  ".ps1",
  ".jar",
  ".msi",
  ".com",
  ".scr",
  ".dll",
  ".so",
];

/**
 * Регламентная конфигурация CORS для бакетов Cloudflare R2 в Development среде
 * Применяется в панели управления Cloudflare Dashboard или через S3 PutBucketCors API
 */
export const R2_CORS_POLICY_DEV = [
  {
    AllowedOrigins: [
      "http://localhost:3000",
      "http://localhost:3001",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:3001",
    ],
    AllowedMethods: ["GET", "PUT", "HEAD"],
    AllowedHeaders: ["*"],
    ExposeHeaders: ["ETag", "Content-Length", "Content-Type"],
    MaxAgeSeconds: 3600,
  },
];

/**
 * Регламентная конфигурация CORS для бакетов Cloudflare R2 в Production среде
 */
export const R2_CORS_POLICY_PROD = [
  {
    AllowedOrigins: [
      "https://lekalojiide.vercel.app",
      "https://lekalozhiyde.kg",
      "https://www.lekalozhiyde.kg",
    ],
    AllowedMethods: ["GET", "HEAD"],
    AllowedHeaders: ["Content-Type", "Range"],
    ExposeHeaders: ["ETag", "Content-Length", "Content-Type"],
    MaxAgeSeconds: 86400,
  },
];
