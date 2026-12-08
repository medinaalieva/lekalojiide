import { Controller, Get, Req, Res, HttpStatus } from "@nestjs/common";
import { FastifyReply, FastifyRequest } from "fastify";
import * as crypto from "node:crypto";
import { HealthService } from "./health.service";

@Controller("health")
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  private isValidPreviewDiagKey(
    providedHeader: string | string[] | undefined,
    expectedKey: string | undefined
  ): boolean {
    const expected = (expectedKey || "").trim();
    const provided = Array.isArray(providedHeader)
      ? (providedHeader[0] || "").trim()
      : (providedHeader || "").trim();

    if (!expected || !provided) return false;

    const expectedBuf = Buffer.from(expected, "utf8");
    const providedBuf = Buffer.from(provided, "utf8");
    if (expectedBuf.length !== providedBuf.length) return false;

    return crypto.timingSafeEqual(expectedBuf, providedBuf);
  }

  /**
   * GET /health — проверка работоспособности HTTP-сервера
   */
  @Get()
  getHealth() {
    return this.healthService.checkLiveness();
  }

  /**
   * GET /health/ready — проверка готовности приложения и подключения к PostgreSQL
   */
  @Get("ready")
  async getReadiness(@Res() reply: FastifyReply) {
    const result = await this.healthService.checkReadiness();
    const statusCode = result.status === "ready" ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;
    return reply.status(statusCode).send(result);
  }

  /**
   * GET /api/v1/health/preview-db — временная защищённая read-only диагностика имени БД.
   * Доступна строго при VERCEL_ENV === "preview" и совпадении заголовка x-preview-diag-key
   * с переменной PREVIEW_DIAG_KEY. В остальных случаях возвращает 404.
   */
  @Get("preview-db")
  async getPreviewDatabaseName(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    reply.header("Cache-Control", "no-store, no-cache, must-revalidate, private");
    reply.header("Pragma", "no-cache");
    reply.header("Expires", "0");

    if (
      process.env.VERCEL_ENV !== "preview" ||
      !this.isValidPreviewDiagKey(
        req.headers["x-preview-diag-key"],
        process.env.PREVIEW_DIAG_KEY
      )
    ) {
      return reply.status(HttpStatus.NOT_FOUND).send({ message: "Not Found" });
    }

    const result = await this.healthService.getCurrentDatabaseName();
    return reply.status(HttpStatus.OK).send({ databaseName: result.databaseName });
  }
}
