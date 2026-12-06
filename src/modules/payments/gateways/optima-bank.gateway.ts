import {
  IPaymentGateway,
  InitiatePaymentParams,
  InitiatePaymentResult,
  ParsedWebhookResult,
  PaymentStatusResult,
} from "../interfaces/payment-gateway.interface";

/**
 * TASK 84: Техническая основа (fail-closed scaffold) для интернет-эквайринга Optima Bank (КР).
 *
 * ВАЖНО:
 * - Официальная API-документация, URL endpoints, алгоритм подписи и Sandbox credentials
 *   от Optima Bank ещё НЕ получены (внешний блокер PAY-03).
 * - Данный адаптер НЕ выдумывает API и НЕ подтверждает фиктивные платежи.
 * - Все операции оплаты и проверки подписи работают в режиме fail-closed до получения
 *   подтверждённой спецификации и прохождения Sandbox-тестирования.
 */
export class OptimaBankGateway implements IPaymentGateway {
  readonly gatewayName = "OPTIMA_BANK";

  readonly merchantId: string;
  readonly terminalId: string;
  readonly apiUrl: string;
  readonly secretKey: string;
  readonly isTestMode: boolean;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    this.isTestMode = env.OPTIMA_BANK_TEST_MODE !== "false";
    this.merchantId = (env.OPTIMA_BANK_MERCHANT_ID || "").trim();
    this.terminalId = (env.OPTIMA_BANK_TERMINAL_ID || "").trim();
    this.apiUrl = (env.OPTIMA_BANK_API_URL || "").trim();
    this.secretKey = (env.OPTIMA_BANK_SECRET_KEY || "").trim();
  }

  /**
   * Проверка наличия непустых, не-заглушечных параметров конфигурации Optima Bank.
   */
  public hasCredentials(): boolean {
    return Boolean(
      this.merchantId &&
        this.merchantId !== "replace-with-optima-merchant-id" &&
        this.terminalId &&
        this.terminalId !== "replace-with-optima-terminal-id" &&
        this.apiUrl &&
        !this.apiUrl.includes("localhost") &&
        !this.apiUrl.includes("127.0.0.1") &&
        this.secretKey &&
        this.secretKey !== "replace-with-optima-secret-key"
    );
  }

  /**
   * Fail-closed проверка конфигурации при старте в production (без утечки значений секретов).
   */
  public validateStartupConfig(env: NodeJS.ProcessEnv = process.env): void {
    const missing: string[] = [];

    const merchantId = (env.OPTIMA_BANK_MERCHANT_ID || this.merchantId || "").trim();
    const terminalId = (env.OPTIMA_BANK_TERMINAL_ID || this.terminalId || "").trim();
    const apiUrl = (env.OPTIMA_BANK_API_URL || this.apiUrl || "").trim();
    const secretKey = (env.OPTIMA_BANK_SECRET_KEY || this.secretKey || "").trim();

    if (!merchantId || merchantId === "replace-with-optima-merchant-id") {
      missing.push("OPTIMA_BANK_MERCHANT_ID");
    }
    if (!terminalId || terminalId === "replace-with-optima-terminal-id") {
      missing.push("OPTIMA_BANK_TERMINAL_ID");
    }
    if (!apiUrl || apiUrl.includes("localhost") || apiUrl.includes("127.0.0.1")) {
      missing.push("OPTIMA_BANK_API_URL");
    }
    if (!secretKey || secretKey === "replace-with-optima-secret-key") {
      missing.push("OPTIMA_BANK_SECRET_KEY");
    }

    if (missing.length > 0) {
      throw new Error(
        `OPTIMA_BANK_CONFIG_INVALID: Отсутствуют обязательные параметры Optima Bank: ${missing.join(", ")}.`
      );
    }

    throw new Error(
      "OPTIMA_BANK_OFFICIAL_API_SPEC_PENDING: Техническая основа OptimaBankGateway подготовлена, но активация в production заблокирована до получения официальной API-документации и прохождения Sandbox-тестирования Optima Bank (PAY-03)."
    );
  }

  public async initiatePayment(_params: InitiatePaymentParams): Promise<InitiatePaymentResult> {
    throw new Error(
      "OPTIMA_BANK_OFFICIAL_API_SPEC_PENDING: Инициализация платежа Optima Bank недоступна до получения официальной спецификации Merchant API и Sandbox credentials (PAY-03)."
    );
  }

  public verifyWebhookSignature(
    _headers: Record<string, string | string[] | undefined>,
    _rawBody: unknown
  ): boolean {
    // Fail-closed: ни один webhook не считается подписанным до реализации подтверждённого алгоритма банка.
    return false;
  }

  public parseWebhookPayload(_rawBody: unknown): ParsedWebhookResult {
    throw new Error(
      "OPTIMA_BANK_OFFICIAL_API_SPEC_PENDING: Парсинг webhook Optima Bank недоступен до получения официальной спецификации callback от банка (PAY-03)."
    );
  }

  public async fetchPaymentStatus(_externalId: string): Promise<PaymentStatusResult> {
    throw new Error(
      "OPTIMA_BANK_OFFICIAL_API_SPEC_PENDING: Опрос статуса платежа Optima Bank недоступен до получения официальной спецификации API (PAY-03)."
    );
  }
}
