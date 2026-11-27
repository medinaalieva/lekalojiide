import { Module, Provider } from "@nestjs/common";
import { PrismaModule } from "../../lib/prisma.module";
import { PaymentsService } from "./payments.service";
import { MockPaymentGateway } from "./gateways/mock-payment.gateway";
import { FreedomPayGateway } from "./gateways/freedom-pay.gateway";
import { PAYMENT_GATEWAY, IPaymentGateway } from "./interfaces/payment-gateway.interface";
import { PaymentWebhooksController } from "./payment-webhooks.controller";
import { PaymentAdminController } from "./payment-admin.controller";

const gatewayProvider: Provider = {
  provide: PAYMENT_GATEWAY,
  useFactory: (mockGw: MockPaymentGateway, fpGw: FreedomPayGateway): IPaymentGateway => {
    const provider = (
      process.env.PAYMENT_GATEWAY_PROVIDER ||
      process.env.PAYMENT_GATEWAY ||
      ""
    ).toUpperCase().trim();
    if (provider === "FREEDOM_PAY" || provider === "FREEDOMPAY" || provider === "PAYBOX") {
      return fpGw;
    }
    return mockGw;
  },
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
