import * as crypto from "node:crypto";
import {
  IPaymentGateway,
  InitiatePaymentParams,
  InitiatePaymentResult,
  ParsedWebhookResult,
  PaymentStatusResult,
} from "../interfaces/payment-gateway.interface";
import { PaymentStatus } from "@prisma/client";

/**
 * Шлюз интернет-эквайринга Freedom Pay (бывший PayBox.money) для Кыргызстана (KGS).
 * Официальная документация API: https://freedompay.kg / https://paybox.money
 * Поддерживает оплату картами ЭЛКАРТ, Visa, Mastercard, MBANK, О!Деньги, QR.
 */
export class FreedomPayGateway implements IPaymentGateway {
  readonly gatewayName = "FREEDOM_PAY";

  readonly merchantId: string;
  readonly secretKey: string;
  readonly apiUrl: string;
  readonly isTestMode: boolean;

  constructor() {
    this.isTestMode =
      process.env.FREEDOM_PAY_TEST_MODE !== "false" &&
      process.env.FREEDOMPAY_TEST_MODE !== "false";

    this.merchantId = (
      process.env.FREEDOM_PAY_MERCHANT_ID ||
      process.env.FREEDOMPAY_MERCHANT_ID ||
      ""
    ).trim();
    this.secretKey = (
      process.env.FREEDOM_PAY_SECRET_KEY ||
      process.env.FREEDOMPAY_SECRET_KEY ||
      ""
    ).trim();

    let configuredUrl =
      process.env.FREEDOM_PAY_API_URL ||
      process.env.FREEDOMPAY_API_URL ||
      "https://test-api.freedompay.kg";

    // Защита: в тестовом режиме запрещено переключение на боевой production endpoint
    if (this.isTestMode && !configuredUrl.includes("test-api")) {
      configuredUrl = "https://test-api.freedompay.kg";
    }
    this.apiUrl = configuredUrl;
  }

  /**
   * Проверка наличия сконфигурированных боевых или выделенных тестовых Merchant API credentials
   */
  public hasCredentials(): boolean {
    const m = (this.merchantId || "").trim();
    const s = (this.secretKey || "").trim();
    return Boolean(
      m &&
      m !== "TEST_MERCHANT" &&
      m !== "replace-with-merchant-id" &&
      s &&
      !s.startsWith("test_secret_") &&
      s !== "replace-with-secret-key"
    );
  }

  /**
   * Строгая fail-closed проверка конфигурации FreedomPay при старте в production (TASK 54).
   * Никогда не выводит значения секретов в сообщения об ошибках.
   */
  public validateStartupConfig(env: NodeJS.ProcessEnv = process.env): void {
    const isProd = env.NODE_ENV === "production";
    const missing: string[] = [];

    const merchantId = (env.FREEDOM_PAY_MERCHANT_ID || env.FREEDOMPAY_MERCHANT_ID || this.merchantId || "").trim();
    const secretKey = (env.FREEDOM_PAY_SECRET_KEY || env.FREEDOMPAY_SECRET_KEY || this.secretKey || "").trim();
    const apiUrl = (env.FREEDOM_PAY_API_URL || env.FREEDOMPAY_API_URL || "").trim();

    if (!merchantId || merchantId === "TEST_MERCHANT" || merchantId === "replace-with-merchant-id") {
      missing.push("FREEDOM_PAY_MERCHANT_ID");
    }
    if (!secretKey || secretKey.startsWith("test_secret_") || secretKey === "replace-with-secret-key") {
      missing.push("FREEDOM_PAY_SECRET_KEY");
    }
    if (isProd) {
      if (!apiUrl || apiUrl.includes("localhost") || apiUrl.includes("127.0.0.1")) {
        missing.push("FREEDOM_PAY_API_URL");
      }
      const appUrl = (env.APP_URL || "").trim();
      if (!appUrl || appUrl.includes("localhost") || appUrl.includes("127.0.0.1")) {
        missing.push("APP_URL");
      }
      const frontendUrl = (env.FRONTEND_URL || "").trim();
      if (!frontendUrl || frontendUrl.includes("localhost") || frontendUrl.includes("127.0.0.1")) {
        missing.push("FRONTEND_URL");
      }
    }

    if (missing.length > 0) {
      throw new Error(
        `FREEDOM_PAY_CONFIG_INVALID: Отсутствуют или некорректны обязательные параметры FreedomPay: ${missing.join(", ")}.`
      );
    }
  }

  /**
   * Генерация контрольной цифровой подписи (pg_sig) по спецификации Freedom Pay / PayBox Merchant API
   * Алгоритм: сортировка параметров по алфавиту ключей -> склейка значений через ';' -> md5(script_name;values;secret_key)
   * Формат: MD5 в нижнем регистре (hex) длиной 32 символа.
   * TASK 54: Захардкоженный fallback secret полностью удалён (fail-closed).
   */
  public generateSignature(
    scriptName: string,
    params: Record<string, any>,
    secretOverride?: string
  ): string {
    const secret = (secretOverride || this.secretKey || "").trim();
    if (!secret || secret.startsWith("test_secret_") || secret === "replace-with-secret-key") {
      throw new Error(
        "FREEDOM_PAY_SECRET_MISSING: Секретный ключ FreedomPay не настроен. Подпись невозможна."
      );
    }

    function extractValues(obj: any): string[] {
      if (obj === null || obj === undefined || obj === "") {
        return [];
      }
      if (typeof obj !== "object") {
        return [String(obj)];
      }
      if (Array.isArray(obj)) {
        const vals: string[] = [];
        for (const item of obj) {
          vals.push(...extractValues(item));
        }
        return vals;
      }
      const keys = Object.keys(obj).sort();
      const vals: string[] = [];
      for (const k of keys) {
        if (k === "pg_sig") continue;
        vals.push(...extractValues(obj[k]));
      }
      return vals;
    }

    const values = extractValues(params);
    const parts = [scriptName, ...values, secret];
    const strToHash = parts.join(";");
    return crypto.createHash("md5").update(strToHash, "utf8").digest("hex").toLowerCase();
  }

  /**
   * Инициализация платежа в Freedom Pay
   */
  async initiatePayment(params: InitiatePaymentParams): Promise<InitiatePaymentResult> {
    if (process.env.NODE_ENV === "production") {
      this.validateStartupConfig(process.env);
    }

    const appUrl = (process.env.APP_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:4000")).replace(/\/+$/, "");
    const frontendUrl = (process.env.FRONTEND_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:3001")).replace(/\/+$/, "");

    const requestData: Record<string, any> = {
      pg_merchant_id: this.merchantId,
      pg_order_id: params.orderId,
      pg_amount: params.amount.toFixed(2),
      pg_currency: params.currency,
      pg_description: `Оплата выкроек LEKALO ZHIIDE (Заказ ${params.orderNumber})`,
      pg_testing_mode: this.isTestMode ? "1" : "0",
      pg_user_email: params.customerEmail,
      pg_user_phone: params.customerPhone || undefined,
      pg_salt: crypto.randomBytes(8).toString("hex"),
      pg_result_url: `${appUrl}/api/v1/payments/webhooks/freedompay`,
      pg_success_url: `${frontendUrl}/cabinet?orderSuccess=${params.orderNumber}`,
      pg_failure_url: `${frontendUrl}/checkout?orderFailed=${params.orderNumber}`,
    };

    // Stage 25 + TASK 54: В боевом режиме без реальных credentials ЗАПРЕЩЕНО отдавать фиктивный sandbox URL
    if (!this.hasCredentials()) {
      if (process.env.NODE_ENV === "production") {
        throw new Error(
          "FREEDOM_PAY_CREDENTIALS_MISSING: Боевые реквизиты FreedomPay не настроены. Имитация платежей в production запрещена."
        );
      }
      return {
        paymentUrl: `${this.apiUrl}/paybox/sandbox?order=${encodeURIComponent(params.orderNumber)}&amount=${params.amount}&key=${params.idempotencyKey}`,
        externalId: `FP-SANDBOX-${params.idempotencyKey.slice(0, 12)}`,
        gatewayPayload: requestData,
      };
    }

    const signature = this.generateSignature("init_payment.php", requestData);
    requestData.pg_sig = signature;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(`${this.apiUrl}/init_payment.php`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestData),
        signal: controller.signal,
      });

      const responseText = await response.text();
      let paymentUrl = "";
      let externalId = "";

      const redirectMatch = responseText.match(/<pg_redirect_url>([^<]+)<\/pg_redirect_url>/i);
      const paymentIdMatch = responseText.match(/<pg_payment_id>([^<]+)<\/pg_payment_id>/i);

      if (redirectMatch) {
        paymentUrl = redirectMatch[1];
        externalId = paymentIdMatch ? paymentIdMatch[1] : `FP-${Date.now()}`;
      } else {
        try {
          const json = JSON.parse(responseText);
          if (!json.pg_redirect_url) {
            throw new Error("FREEDOM_PAY_INVALID_RESPONSE");
          }
          paymentUrl = json.pg_redirect_url;
          externalId = json.pg_payment_id || `FP-${Date.now()}`;
        } catch {
          throw new Error("FREEDOM_PAY_INVALID_RESPONSE: Шлюз вернул некорректный ответ при инициализации платежа");
        }
      }

      return {
        paymentUrl,
        externalId,
        gatewayPayload: requestData,
      };
    } catch (err: any) {
      throw new Error(
        `FREEDOM_PAY_GATEWAY_UNAVAILABLE: Не удалось инициировать платёж в FreedomPay (${err?.name === "AbortError" ? "TIMEOUT" : "NETWORK_OR_RESPONSE_ERROR"})`
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Проверка подписи входящего банковского вебхука Freedom Pay (fail-closed)
   */
  verifyWebhookSignature(
    headers: Record<string, string | string[] | undefined>,
    rawBody: unknown
  ): boolean {
    if (!this.hasCredentials()) return false;
    if (!rawBody || typeof rawBody !== "object") return false;
    const body = rawBody as Record<string, any>;
    const receivedSig = body.pg_sig;
    if (!receivedSig || typeof receivedSig !== "string") return false;

    // Входящий скрипт для Result URL: result, result.php, freedompay
    const possibleScriptNames = ["result", "result.php", "freedompay", "index.php"];
    const receivedBuf = Buffer.from(receivedSig.toLowerCase(), "utf8");

    for (const script of possibleScriptNames) {
      try {
        const expected = this.generateSignature(script, body);
        const expectedBuf = Buffer.from(expected.toLowerCase(), "utf8");
        if (
          receivedBuf.length === expectedBuf.length &&
          crypto.timingSafeEqual(receivedBuf, expectedBuf)
        ) {
          return true;
        }
      } catch {
        return false;
      }
    }

    return false;
  }

  /**
   * Парсинг полезной нагрузки вебхука
   */
  parseWebhookPayload(rawBody: unknown): ParsedWebhookResult {
    const b = (rawBody || {}) as Record<string, any>;

    const isSuccess = String(b.pg_result) === "1";
    const status = isSuccess ? PaymentStatus.SUCCEEDED : PaymentStatus.FAILED;

    return {
      orderId: String(b.pg_order_id || ""),
      externalId: String(b.pg_payment_id || b.pg_payment_id_external || ""),
      status,
      amount: parseFloat(b.pg_amount || "0"),
      currency: String(b.pg_currency || "KGS").toUpperCase(),
      rawPayload: b,
    };
  }

  /**
   * Генерация XML/JSON ответа для Result URL Freedom Pay
   */
  public generateWebhookResponse(
    status: "ok" | "error" | "rejected",
    description?: string,
    salt?: string
  ): { xml: string; json: Record<string, string> } {
    const pg_salt = salt || crypto.randomBytes(8).toString("hex");
    const pg_status = status;
    const pg_description =
      description || (status === "ok" ? "Платеж успешно обработан" : "Ошибка обработки");

    const responseParams: Record<string, string> = {
      pg_status,
      pg_description,
      pg_salt,
    };
    const pg_sig = this.generateSignature("result", responseParams);
    responseParams.pg_sig = pg_sig;

    const xml = `<?xml version="1.0" encoding="utf-8"?>\n<response>\n  <pg_status>${pg_status}</pg_status>\n  <pg_description>${pg_description}</pg_description>\n  <pg_salt>${pg_salt}</pg_salt>\n  <pg_sig>${pg_sig}</pg_sig>\n</response>`;

    return { xml, json: responseParams };
  }

  /**
   * Серверный опрос актуального статуса платежа (TASK 54: fail-closed, без заглушки SUCCEEDED).
   * При отсутствии credentials, таймауте, сетевой ошибке или неизвестном статусе НИКОГДА не возвращает SUCCEEDED.
   */
  async fetchPaymentStatus(externalId: string): Promise<PaymentStatusResult> {
    if (!this.hasCredentials()) {
      throw new Error(
        "FREEDOM_PAY_CREDENTIALS_MISSING: Проверка статуса платежа невозможна без настроенных credentials FreedomPay."
      );
    }
    if (!externalId || !externalId.trim()) {
      throw new Error("FREEDOM_PAY_INVALID_EXTERNAL_ID: Отсутствует идентификатор транзакции");
    }

    const reqParams: Record<string, any> = {
      pg_merchant_id: this.merchantId,
      pg_payment_id: externalId.trim(),
      pg_salt: crypto.randomBytes(8).toString("hex"),
    };
    reqParams.pg_sig = this.generateSignature("get_status2.php", reqParams);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10_000);
    try {
      const formBody = new URLSearchParams(
        Object.entries(reqParams).map(([k, v]) => [k, String(v)] as [string, string])
      ).toString();

      const response = await fetch(`${this.apiUrl}/get_status2.php`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formBody,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP_${response.status}`);
      }

      const xml = await response.text();
      const txStatus = (xml.match(/<pg_transaction_status>([^<]+)<\/pg_transaction_status>/i)?.[1] || "").trim().toLowerCase();
      const pgStatus = (xml.match(/<pg_status>([^<]+)<\/pg_status>/i)?.[1] || "").trim().toLowerCase();
      const amountStr = xml.match(/<pg_amount>([^<]+)<\/pg_amount>/i)?.[1] || "0";
      const currency = (xml.match(/<pg_currency>([^<]+)<\/pg_currency>/i)?.[1] || "KGS").trim().toUpperCase();

      if (pgStatus === "error") {
        return {
          status: PaymentStatus.FAILED,
          externalId,
          amount: parseFloat(amountStr) || 0,
          currency,
        };
      }

      let mappedStatus: PaymentStatus = PaymentStatus.PENDING;
      if (txStatus === "ok" || txStatus === "paid") {
        mappedStatus = PaymentStatus.SUCCEEDED;
      } else if (txStatus === "failed" || txStatus === "revoked" || txStatus === "error") {
        mappedStatus = PaymentStatus.FAILED;
      } else {
        // Неизвестный или промежуточный статус никогда не превращается в SUCCEEDED
        mappedStatus = PaymentStatus.PENDING;
      }

      return {
        status: mappedStatus,
        externalId,
        amount: parseFloat(amountStr) || 0,
        currency,
      };
    } catch (err: any) {
      throw new Error(
        `FREEDOM_PAY_STATUS_UNAVAILABLE: Не удалось подтвердить статус платежа (${err?.name === "AbortError" ? "TIMEOUT" : err?.message || "ERROR"})`
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }
}
