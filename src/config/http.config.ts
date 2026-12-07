/**
 * Конфигурация HTTP, CORS, Cookie и CSRF-защиты для проекта LEKALO ZHIIDE
 *
 * Примечание: домен lekalo-zhiide.kg является предварительным. В дальнейшем может
 * использоваться .kg, .com или иной утверждённый домен. Финальный перечень Origin
 * конфигурируется через переменную окружения ALLOWED_ORIGINS.
 */

const DEV_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3001",
  "http://127.0.0.1:5173",
];

const DEFAULT_ALLOWED_ORIGINS = [
  "https://lekalojiide.vercel.app",
  "https://lekalo-zhiide.kg",
  "https://www.lekalo-zhiide.kg",
  "https://admin.lekalo-zhiide.kg",
];

function isLocalhostOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.hostname === "::1";
  } catch {
    return false;
  }
}

export function getAllowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const isProd = env.NODE_ENV === "production";
  const envOrigins = env.ALLOWED_ORIGINS;
  const origins = new Set<string>(DEFAULT_ALLOWED_ORIGINS);

  if (envOrigins) {
    envOrigins
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean)
      .forEach((o) => {
        // Запрещаем wildcard '*' при credentials: true
        if (o === "*" || o.includes("*")) return;
        // В production строго запрещаем localhost / 127.0.0.1 даже если они указаны в ALLOWED_ORIGINS
        if (isProd && isLocalhostOrigin(o)) return;
        origins.add(o);
      });
  }

  // Поддержка системных доменов Vercel Deployment
  if (env.VERCEL_PROJECT_PRODUCTION_URL) {
    const prodHost = env.VERCEL_PROJECT_PRODUCTION_URL.replace(/^https?:\/\//, "");
    const candidate = `https://${prodHost}`;
    if (!isProd || !isLocalhostOrigin(candidate)) {
      origins.add(candidate);
    }
  }
  if (env.VERCEL_URL) {
    const vercelHost = env.VERCEL_URL.replace(/^https?:\/\//, "");
    const candidate = `https://${vercelHost}`;
    if (!isProd || !isLocalhostOrigin(candidate)) {
      origins.add(candidate);
    }
  }
  if (env.VERCEL_BRANCH_URL) {
    const branchHost = env.VERCEL_BRANCH_URL.replace(/^https?:\/\//, "");
    const candidate = `https://${branchHost}`;
    if (!isProd || !isLocalhostOrigin(candidate)) {
      origins.add(candidate);
    }
  }

  // В dev-окружении разрешаем локальные адреса разработки (в production они строго исключены)
  if (!isProd) {
    for (const devOrigin of DEV_ORIGINS) {
      origins.add(devOrigin);
    }
  }

  return Array.from(origins);
}

/**
 * Проверка допустимости источника запроса (CORS и защита от CSRF)
 */
export function isAllowedOrigin(origin?: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!origin) return true; // Разрешаем серверные вызовы и локальные инструменты (Postman, curl) без Origin
  if (origin === "*" || origin.includes("*")) return false;

  try {
    const parsedOrigin = new URL(origin).origin;
    if (env.NODE_ENV === "production" && isLocalhostOrigin(parsedOrigin)) {
      return false;
    }
    const allowed = getAllowedOrigins(env);
    return allowed.some((allowedOrigin) => {
      try {
        return new URL(allowedOrigin).origin === parsedOrigin;
      } catch {
        return allowedOrigin === parsedOrigin;
      }
    });
  } catch {
    return false;
  }
}

/**
 * Опции CORS для интеграции с HTTP-сервером (Express / Fastify)
 */
export function getCorsOptions() {
  return {
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      callback(null, isAllowedOrigin(origin));
    },
    credentials: true, // Критично для передачи HttpOnly cookie
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "X-CSRF-Token"],
    exposedHeaders: ["Set-Cookie"],
    maxAge: 86400, // Кэширование preflight-запроса на 24 часа
  };
}
