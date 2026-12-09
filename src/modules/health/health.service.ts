import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../lib/prisma.service";
import { resolveStorageDriverName } from "../storage/storage.module";
import { isCustomMailDomainConfigured } from "../auth/mail.service";

/**
 * Вычисляет фактически выбранный драйвер хранилища в точном соответствии
 * с логикой StorageModule.resolveStorageService() (явный драйвер -> автоопределение R2 -> S3 -> mock).
 */
export function resolveEffectiveStorageDriver(
  env: NodeJS.ProcessEnv = process.env
): string {
  const explicit = resolveStorageDriverName(env);
  if (explicit) {
    return explicit;
  }

  if (
    (env.R2_ENDPOINT || env.R2_ACCOUNT_ID) &&
    env.R2_ACCESS_KEY_ID &&
    env.R2_SECRET_ACCESS_KEY
  ) {
    return "r2";
  }

  if (env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY) {
    return "s3";
  }

  return "mock";
}

export interface HealthResponse {
  status: "ok" | "degraded";
  timestamp: string;
  uptime: number;
  environment: string;
  service: string;
}

export interface ReadinessResponse {
  status: "ready" | "not_ready";
  timestamp: string;
  database: {
    status: "connected" | "disconnected";
    provider: string;
    latencyMs?: number;
    error?: string;
  };
  infrastructure?: {
    storageDriver: string;
    r2Configured: boolean;
    paymentProvider: string;
    paymentTestMode: boolean;
    mailProvider: string;
    mailConfigured: boolean;
    mailCustomDomainConfigured: boolean;
  };
}

@Injectable()
export class HealthService {
  constructor(private readonly prismaService: PrismaService) {}

  /**
   * Проверка жизнеспособности HTTP-сервера (Liveness probe)
   */
  checkLiveness(): HealthResponse {
    return {
      status: "ok",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || "development",
      service: "lekalo-zhiide-backend",
    };
  }

  /**
   * Проверка готовности к обработке запросов, включая реальное подключение к PostgreSQL (Readiness probe)
   */
  async checkReadiness(): Promise<ReadinessResponse> {
    const timestamp = new Date().toISOString();
    const startMs = Date.now();
    const infrastructure = {
      storageDriver: resolveEffectiveStorageDriver(process.env),
      r2Configured: Boolean(
        (process.env.R2_ENDPOINT || process.env.R2_ACCOUNT_ID) &&
          process.env.R2_ACCESS_KEY_ID &&
          process.env.R2_SECRET_ACCESS_KEY
      ),
      paymentProvider: (
        process.env.PAYMENT_GATEWAY_PROVIDER ||
        process.env.PAYMENT_GATEWAY ||
        "MOCK"
      ).toUpperCase(),
      paymentTestMode: process.env.FREEDOM_PAY_TEST_MODE !== "false",
      mailProvider: process.env.RESEND_API_KEY ? "RESEND" : "CONSOLE",
      mailConfigured: Boolean(process.env.RESEND_API_KEY),
      mailCustomDomainConfigured: isCustomMailDomainConfigured(process.env),
    };

    try {
      // Реальная сетевая проверка доступности СУБД с таймаутом в 3 секунды
      await Promise.race([
        this.prismaService.client.$queryRaw`SELECT 1`,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Database connection timeout (3000ms)")), 3000)
        ),
      ]);

      return {
        status: "ready",
        timestamp,
        database: {
          status: "connected",
          provider: "postgresql",
          latencyMs: Date.now() - startMs,
        },
        infrastructure,
      };
    } catch (err) {
      return {
        status: "not_ready",
        timestamp,
        database: {
          status: "disconnected",
          provider: "postgresql",
          latencyMs: Date.now() - startMs,
          error: err instanceof Error ? err.message : "Database connection failed",
        },
        infrastructure,
      };
    }
  }
}
