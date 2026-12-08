import { Injectable } from "@nestjs/common";
import {
  IPaymentGateway,
  InitiatePaymentParams,
  InitiatePaymentResult,
  ParsedWebhookResult,
  PaymentStatusResult,
} from "../interfaces/payment-gateway.interface";
import { ServiceUnavailableError } from "../../../utils/errors";

export const PAYMENT_DISABLED_CODE = "PAYMENT_GATEWAY_DISABLED";
export const PAYMENT_DISABLED_MESSAGE = "Онлайн-оплата временно недоступна";

/**
 * TASK 110: Безопасный fail-closed адаптер PAYMENT_GATEWAY=DISABLED.
 *
 * Позволяет запускать backend в Production без подключённого банковского шлюза
 * (витрина, каталог, авторизация, кабинет, админка и конструктор работают штатно),
 * при этом гарантированно отклоняет любые попытки оплаты (HTTP 503),
 * отклоняет входящие webhook и полностью исключает фиктивные успешные платежи.
 */
@Injectable()
export class DisabledPaymentGateway implements IPaymentGateway {
  readonly gatewayName = "DISABLED";

  public async initiatePayment(_params: InitiatePaymentParams): Promise<InitiatePaymentResult> {
    throw new ServiceUnavailableError(PAYMENT_DISABLED_CODE, PAYMENT_DISABLED_MESSAGE);
  }

  public verifyWebhookSignature(
    _headers: Record<string, string | string[] | undefined>,
    _rawBody: unknown
  ): boolean {
    return false;
  }

  public parseWebhookPayload(_rawBody: unknown): ParsedWebhookResult {
    throw new ServiceUnavailableError(PAYMENT_DISABLED_CODE, PAYMENT_DISABLED_MESSAGE);
  }

  public async fetchPaymentStatus(_externalId: string): Promise<PaymentStatusResult> {
    throw new ServiceUnavailableError(PAYMENT_DISABLED_CODE, PAYMENT_DISABLED_MESSAGE);
  }
}
