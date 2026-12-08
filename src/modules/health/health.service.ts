import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../lib/prisma.service";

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
      storageDriver: (
        process.env.APP_STORAGE_DRIVER?.trim() ||
        process.env.STORAGE_DRIVER?.trim() ||
        "mock"
      ).toLowerCase(),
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

  /**
   * Временная read-only диагностика имени текущей БД (используется только в Vercel Preview).
   * Выполняет исключительно SELECT current_database() и возвращает только databaseName.
   */
  async getCurrentDatabaseName(): Promise<{ databaseName: string }> {
    const rows = await this.prismaService.client.$queryRaw<
      Array<{ database_name: string }>
    >`SELECT current_database() AS database_name`;

    return {
      databaseName: rows[0]?.database_name || "unknown",
    };
  }
}
