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

function addOriginWithWwwPair(
  origins: Set<string>,
  rawValue: string | undefined,
  isProd: boolean
): void {
  if (!rawValue) return;
  const trimmed = rawValue.trim();
  if (!trimmed || trimmed === "*" || trimmed.includes("*")) return;

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return;
  if (isProd && isLocalhostOrigin(parsed.origin)) return;

  origins.add(parsed.origin);

  // Для собственного HTTPS-домена (не *.vercel.app и не localhost) автоматически
  // разрешаем парный www / apex вариант, чтобы подключение домена не ломало CORS/CSRF.
  const host = parsed.hostname.toLowerCase();
  if (
    parsed.protocol === "https:" &&
    !isLocalhostOrigin(parsed.origin) &&
    !host.endsWith(".vercel.app") &&
    !host.endsWith(".local") &&
    host.includes(".")
  ) {
    const portSuffix = parsed.port ? `:${parsed.port}` : "";
    const pairedHost = host.startsWith("www.") ? host.slice(4) : `www.${host}`;
    if (pairedHost.includes(".")) {
      origins.add(`https://${pairedHost}${portSuffix}`);
    }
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

  // Поддержка собственного домена из FRONTEND_URL / NEXT_PUBLIC_SITE_URL (включая пару apex <-> www)
  addOriginWithWwwPair(origins, env.FRONTEND_URL, isProd);
  addOriginWithWwwPair(origins, env.NEXT_PUBLIC_SITE_URL, isProd);

  // Поддержка системных доменов Vercel Deployment
  addOriginWithWwwPair(origins, env.VERCEL_PROJECT_PRODUCTION_URL, isProd);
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
