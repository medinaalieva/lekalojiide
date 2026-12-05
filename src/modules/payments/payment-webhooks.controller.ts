import {
  Controller,
  Post,
  Param,
  Req,
  Res,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { FastifyRequest, FastifyReply } from "fastify";
import { PaymentsService } from "./payments.service";
import { FreedomPayGateway } from "./gateways/freedom-pay.gateway";

@Controller()
export class PaymentWebhooksController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly freedomPayGateway: FreedomPayGateway
  ) {}

  private wantsFreedomPayXml(gateway: string, req: FastifyRequest): boolean {
    const norm = (gateway || "").toUpperCase().replace(/[-_]/g, "");
    if (norm !== "FREEDOMPAY" && norm !== "PAYBOX") return false;
    const contentType = String(req.headers["content-type"] || "").toLowerCase();
    const accept = String(req.headers["accept"] || "").toLowerCase();
    return (
      contentType.includes("application/x-www-form-urlencoded") ||
      accept.includes("application/xml") ||
      accept.includes("text/xml")
    );
  }

  private async processWebhook(
    gateway: string,
    req: FastifyRequest,
    res: FastifyReply
  ) {
    const isXmlProtocol = this.wantsFreedomPayXml(gateway, req);
    try {
      const result = await this.paymentsService.handleWebhook(
        gateway,
        req.headers as Record<string, any>,
        req.body
      );

      if (isXmlProtocol) {
        const xmlRes = this.freedomPayGateway.generateWebhookResponse(
          "ok",
          "Платеж успешно обработан"
        );
        return res
          .code(HttpStatus.OK)
          .header("Content-Type", "application/xml; charset=utf-8")
          .send(xmlRes.xml);
      }

      return res.code(HttpStatus.OK).send({
        success: true,
        data: result,
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err: any) {
      if (isXmlProtocol) {
        const statusCode = err?.statusCode || HttpStatus.BAD_REQUEST;
        const pgStatus = statusCode === HttpStatus.UNAUTHORIZED ? "rejected" : "error";
        try {
          const xmlRes = this.freedomPayGateway.generateWebhookResponse(
            pgStatus,
            "Ошибка проверки уведомления платежа"
          );
          return res
            .code(statusCode)
            .header("Content-Type", "application/xml; charset=utf-8")
            .send(xmlRes.xml);
        } catch {
          return res
            .code(statusCode)
            .header("Content-Type", "application/xml; charset=utf-8")
            .send(
              `<?xml version="1.0" encoding="utf-8"?><response><pg_status>${pgStatus}</pg_status><pg_description>Payment verification failed</pg_description></response>`
            );
        }
      }
      throw err;
    }
  }

  /**
   * POST /api/v1/webhooks/payments/:gateway
   * Приём уведомлений от платёжных шлюзов (основной маршрут ТЗ)
   */
  @Post("webhooks/payments/:gateway")
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Param("gateway") gateway: string,
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply
  ) {
    return this.processWebhook(gateway, req, res);
  }

  /**
   * POST /api/v1/payments/webhook/:gateway
   * Алиас маршрута в соответствии с API_SPECIFICATION.md (5.4)
   */
  @Post("payments/webhook/:gateway")
  @HttpCode(HttpStatus.OK)
  async handleWebhookAlias(
    @Param("gateway") gateway: string,
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply
  ) {
    return this.processWebhook(gateway, req, res);
  }

  /**
   * POST /api/v1/payments/webhooks/:gateway
   * Плюральный алиас для интеграций Result URL (например, Freedom Pay)
   */
  @Post("payments/webhooks/:gateway")
  @HttpCode(HttpStatus.OK)
  async handleWebhookPlural(
    @Param("gateway") gateway: string,
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply
  ) {
    return this.processWebhook(gateway, req, res);
  }
}
