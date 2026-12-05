import { Module, Provider } from "@nestjs/common";
import { PrismaModule } from "../../lib/prisma.module";
import { PaymentsService } from "./payments.service";
import { MockPaymentGateway } from "./gateways/mock-payment.gateway";
import { FreedomPayGateway } from "./gateways/freedom-pay.gateway";
import { PAYMENT_GATEWAY, IPaymentGateway } from "./interfaces/payment-gateway.interface";
import { PaymentWebhooksController } from "./payment-webhooks.controller";
import { PaymentAdminController } from "./payment-admin.controller";

export function resolvePaymentGateway(
  mockGw: MockPaymentGateway,
  fpGw: FreedomPayGateway,
  env: NodeJS.ProcessEnv = process.env
): IPaymentGateway {
  const isProd = env.NODE_ENV === "production";
  const provider = (
    env.PAYMENT_GATEWAY_PROVIDER ||
    env.PAYMENT_GATEWAY ||
    ""
  )
    .toUpperCase()
    .trim();

  if (provider === "FREEDOM_PAY" || provider === "FREEDOMPAY" || provider === "PAYBOX") {
    if (isProd) {
      fpGw.validateStartupConfig(env);
    }
    return fpGw;
  }

  // TASK 54 (P0): В production MockPaymentGateway строго запрещён (fail-closed)
  if (isProd) {
    if (provider === "MOCK") {
      throw new Error(
        "PAYMENT_MOCK_FORBIDDEN_IN_PRODUCTION: MockPaymentGateway строго запрещён в production. Настройте FreedomPay (PAYMENT_GATEWAY=FREEDOM_PAY)."
      );
    }
    throw new Error(
      `PAYMENT_GATEWAY_UNCONFIGURED_IN_PRODUCTION: В production не настроен боевой платёжный шлюз (получено: "${provider || "EMPTY"}"). Задайте PAYMENT_GATEWAY=FREEDOM_PAY и реквизиты мерчанта.`
    );
  }

  return mockGw;
}

const gatewayProvider: Provider = {
  provide: PAYMENT_GATEWAY,
  useFactory: (mockGw: MockPaymentGateway, fpGw: FreedomPayGateway): IPaymentGateway =>
    resolvePaymentGateway(mockGw, fpGw, process.env),
  inject: [MockPaymentGateway, FreedomPayGateway],
};

@Module({
  imports: [PrismaModule],
  controllers: [PaymentWebhooksController, PaymentAdminController],
  providers: [
    PaymentsService,
    MockPaymentGateway,
    FreedomPayGateway,
    gatewayProvider,
  ],
  exports: [PaymentsService, PAYMENT_GATEWAY, FreedomPayGateway, MockPaymentGateway],
})
export class PaymentsModule {}
