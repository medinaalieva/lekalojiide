import "reflect-metadata";

// Глобальная поддержка сериализации BigInt в JSON для моделей Prisma
(BigInt.prototype as any).toJSON = function () {
  const intVal = Number(this);
  return Number.isSafeInteger(intVal) ? intVal : this.toString();
};
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import fastifyCookie from "@fastify/cookie";
import { AppModule } from "./app.module";
import { isAllowedOrigin, getAllowedOrigins } from "./config/http.config";
import { AppExceptionFilter } from "./common/filters/app-exception.filter";

/**
 * Инициализация и запуск HTTP Backend на базе NestJS и Fastify
 */
async function bootstrap(): Promise<NestFastifyApplication> {
  const adapter = new FastifyAdapter({
    logger: process.env.NODE_ENV === "development",
    bodyLimit: 55 * 1024 * 1024, // 55 MB body limit для загрузки фото (10 MB), PDF (30 MB) и 3D-моделей GLB (50 MB)
  });

  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter);

  // Подключение плагина безопасных cookies Fastify
  await app.register(fastifyCookie as any);

  // TASK 54 / TASK 60: Регистрируем безопасный application/x-www-form-urlencoded (1 МБ, без prototype pollution)
  // через FastifyAdapter.useBodyParser, чтобы NestJS не регистрировал дублирующий urlencoded-парсер в app.init()
  // (FST_ERR_CTP_ALREADY_PRESENT). Встроенный Fastify JSON-парсер (55 МБ) продолжает работать нативно.
  const fastifyInstance = app.getHttpAdapter().getInstance();
  adapter.useBodyParser(
    "application/x-www-form-urlencoded",
    false,
    { bodyLimit: 1 * 1024 * 1024 },
    (_req: any, body: Buffer, done: (err: Error | null, parsed?: Record<string, string>) => void) => {
      try {
        const params = new URLSearchParams(body ? body.toString("utf8") : "");
        const parsed: Record<string, string> = Object.create(null);
        for (const [k, v] of params.entries()) {
          if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
          parsed[k] = v;
        }
        done(null, { ...parsed });
      } catch (err: any) {
        done(err);
      }
    }
  );

  // Stage 25 / TASK 76: HTTP Security Headers (XSS, Clickjacking, MIME-sniffing, CSP, HSTS)
  fastifyInstance.addHook("onSend", async (_request: any, reply: any, payload: any) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    reply.header("X-XSS-Protection", "0");
    if (process.env.NODE_ENV === "production") {
      reply.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    }
    return payload;
  });

  // Установка единого префикса /api/v1 для бизнес-эндпоинтов согласно API_SPECIFICATION.md
  // Исключаем health-пробы из префикса для удобства внешних оркестраторов
  app.setGlobalPrefix("api/v1", {
    exclude: ["health", "health/ready"],
  });

  // Глобальный фильтр ошибок доменного слоя AppError
  app.useGlobalFilters(new AppExceptionFilter());

  // Настройка CORS с использованием доверенных Origin из http.config.ts
  app.enableCors({
    origin: (origin, callback) => {
      callback(null, isAllowedOrigin(origin));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "X-CSRF-Token"],
    exposedHeaders: ["Set-Cookie"],
    maxAge: 86400,
  });

  // Корректное завершение приложения при SIGINT / SIGTERM (Graceful Shutdown)
  app.enableShutdownHooks();

  const port = Number(process.env.PORT) || 4000;
  await app.listen(port, "0.0.0.0");
  console.log(`[NestJS] LEKALO ZHIIDE Backend Runtime успешно запущен на порту ${port}`);

  return app;
}

if (require.main === module) {
  bootstrap().catch((err) => {
    console.error("[NestJS] Фатальная ошибка при запуске:", err);
    process.exit(1);
  });
}

export { bootstrap };
