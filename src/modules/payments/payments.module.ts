import { Module, Provider } from "@nestjs/common";
import { PrismaModule } from "../../lib/prisma.module";
import { PaymentsService } from "./payments.service";
import { MockPaymentGateway } from "./gateways/mock-payment.gateway";
import { FreedomPayGateway } from "./gateways/freedom-pay.gateway";
import { OptimaBankGateway } from "./gateways/optima-bank.gateway";
import { PAYMENT_GATEWAY, IPaymentGateway } from "./interfaces/payment-gateway.interface";
import { PaymentWebhooksController } from "./payment-webhooks.controller";
import { PaymentAdminController } from "./payment-admin.controller";

export function resolvePaymentGateway(
  mockGw: MockPaymentGateway,
  fpGw: FreedomPayGateway,
  env: NodeJS.ProcessEnv = process.env,
  optimaGw: OptimaBankGateway = new OptimaBankGateway(env)
): IPaymentGateway {
  // TASK 103: В Vercel Preview (VERCEL_ENV=preview) Dockerfile задаёт NODE_ENV=production,
  // но боевые платёжные ключи FreedomPay могут отсутствовать. Для реального Production
  // (VERCEL_ENV=production или не-Vercel NODE_ENV=production) fail-closed остаётся строгим.
  const isStrictProd = env.NODE_ENV === "production" && env.VERCEL_ENV !== "preview";
  const provider = (
    env.PAYMENT_GATEWAY_PROVIDER ||
    env.PAYMENT_GATEWAY ||
    ""
  )
    .toUpperCase()
    .trim();

  if (provider === "FREEDOM_PAY" || provider === "FREEDOMPAY" || provider === "PAYBOX") {
    if (isStrictProd) {
      fpGw.validateStartupConfig(env);
    }
    return fpGw;
  }

  if (provider === "OPTIMA_BANK" || provider === "OPTIMA") {
    if (isStrictProd) {
      optimaGw.validateStartupConfig(env);
    }
    return optimaGw;
  }

  // TASK 54 (P0): В реальном production MockPaymentGateway строго запрещён (fail-closed)
  if (isStrictProd) {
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
  useFactory: (
    mockGw: MockPaymentGateway,
    fpGw: FreedomPayGateway,
    optimaGw: OptimaBankGateway
  ): IPaymentGateway => resolvePaymentGateway(mockGw, fpGw, process.env, optimaGw),
  inject: [MockPaymentGateway, FreedomPayGateway, OptimaBankGateway],
};

@Module({
  imports: [PrismaModule],
  controllers: [PaymentWebhooksController, PaymentAdminController],
  providers: [
    PaymentsService,
    MockPaymentGateway,
    FreedomPayGateway,
    OptimaBankGateway,
    gatewayProvider,
  ],
  exports: [PaymentsService, PAYMENT_GATEWAY, FreedomPayGateway, OptimaBankGateway, MockPaymentGateway],
})
export class PaymentsModule {}
