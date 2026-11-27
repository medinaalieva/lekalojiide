#!/usr/bin/env ts-node
/**
 * LEKALOZHIYDE — FREEDOM PAY SANDBOX DIAGNOSTIC PROBE
 * Диагностический инструмент проверки реального сетевого соединения
 * с тестовым сервером Freedom Pay (https://test-api.freedompay.kg).
 * 
 * Правила безопасности:
 * - Работает исключительно с https://test-api.freedompay.kg.
 * - Запрещено обращение к production endpoint.
 * - Запрещены реальные денежные списания.
 * - Не выводит секретные ключи и подписи в открытом виде.
 * - Если учетные данные не настроены — сетевой вызов не выполняется.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";
import { FreedomPayGateway } from "../src/modules/payments/gateways/freedom-pay.gateway";

// Загрузка переменных из .env без сторонних модулей
function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf-8").split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}
loadEnv();

async function main() {
  console.log("======================================================================");
  console.log(" [DIAGNOSTIC] FREEDOM PAY SANDBOX CONNECTION PROBE");
  console.log("======================================================================");

  const gateway = new FreedomPayGateway();
  const merchantId = (gateway.merchantId || "").trim();
  const secretKey = (gateway.secretKey || "").trim();
  const apiUrl = gateway.apiUrl;
  const isTestMode = gateway.isTestMode;

  console.log(` Target Endpoint : ${apiUrl}`);
  console.log(` Test Mode       : ${isTestMode ? "ENABLED (1)" : "DISABLED (0)"}`);
  console.log(` Currency        : KGS (кыргызский сом)`);
  console.log(` Merchant ID     : ${merchantId ? (merchantId.length > 4 ? merchantId.slice(0, 3) + "***" : "***") : "[NOT SET]"}`);
  console.log(` Secret Key      : ${secretKey ? "[CONFIGURED (MASKED)]" : "[NOT SET]"}`);
  console.log("----------------------------------------------------------------------");

  // 1. Проверка блокировки Production Endpoint
  if (apiUrl.includes("api.freedompay.money") || (apiUrl.includes("api.freedompay.kg") && !apiUrl.includes("test-api"))) {
    console.error(" [ABORT] Production endpoint detected! Probe is strictly restricted to test-api.freedompay.kg.");
    process.exit(1);
  }

  // 2. Проверка наличия настроенных Merchant Credentials
  if (!gateway.hasCredentials()) {
    console.log(" [STATUS] CREDENTIALS NOT CONFIGURED");
    console.log(" Причина: В файле .env отсутствуют параметры FREEDOM_PAY_MERCHANT_ID и FREEDOM_PAY_SECRET_KEY.");
    console.log("");
    console.log(" Сетевые запросы к банку НЕ выполнялись (имитация успеха запрещена регламентом).");
    console.log(" Для выполнения реального сетевого запроса к Sandbox Freedom Pay добавьте в .env:");
    console.log("   FREEDOM_PAY_MERCHANT_ID=<идентификатор_мерчанта>");
    console.log("   FREEDOM_PAY_SECRET_KEY=<секретный_ключ>");
    console.log("   FREEDOM_PAY_API_URL=https://test-api.freedompay.kg");
    console.log("   FREEDOM_PAY_TEST_MODE=true");
    console.log("======================================================================");
    process.exit(2);
  }

  // 3. Выполнение реального сетевого sandbox-запроса (при наличии credentials)
  console.log(" [ACTION] Отправка тестового sandbox-запроса init_payment.php...");
  const probeOrderId = `PROBE-${Date.now()}`;
  const salt = crypto.randomBytes(8).toString("hex");

  const requestData: Record<string, string> = {
    pg_merchant_id: merchantId,
    pg_order_id: probeOrderId,
    pg_amount: "1.00",
    pg_currency: "KGS",
    pg_description: "LEKALOZHIYDE Sandbox Probe",
    pg_testing_mode: "1",
    pg_user_email: "probe@lekalojiide.com",
    pg_salt: salt,
    pg_result_url: "https://lekalojiide.com/api/v1/webhooks/payments/freedompay",
    pg_success_url: "https://lekalojiide.com/cabinet?orderSuccess=" + probeOrderId,
    pg_failure_url: "https://lekalojiide.com/checkout?orderFailed=" + probeOrderId,
  };

  const signature = gateway.generateSignature("init_payment.php", requestData);
  requestData.pg_sig = signature;

  try {
    const startTime = Date.now();
    const response = await fetch(`${apiUrl}/init_payment.php`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestData),
    });
    const duration = Date.now() - startTime;
    const responseText = await response.text();

    console.log(` HTTP Status    : ${response.status} ${response.statusText}`);
    console.log(` Response Time  : ${duration} ms`);

    const statusMatch = responseText.match(/<pg_status>([^<]+)<\/pg_status>/i);
    const redirectMatch = responseText.match(/<pg_redirect_url>([^<]+)<\/pg_redirect_url>/i);
    const descMatch = responseText.match(/<pg_description>([^<]+)<\/pg_description>/i);

    if (statusMatch && statusMatch[1].toLowerCase() === "ok") {
      console.log(" [SUCCESS] Freedom Pay Sandbox успешно подтвердил инициацию платежа!");
      console.log(` pg_status      : ${statusMatch[1]}`);
      if (redirectMatch) {
        console.log(` pg_redirect_url: ${redirectMatch[1]}`);
      }
      console.log("======================================================================");
      process.exit(0);
    } else {
      console.warn(" [WARNING] Ответ шлюза содержит ошибку или нестандартный статус:");
      console.warn(` pg_description : ${descMatch ? descMatch[1] : responseText.slice(0, 200)}`);
      console.log("======================================================================");
      process.exit(3);
    }
  } catch (err: any) {
    console.error(` [ERROR] Ошибка сети при обращении к ${apiUrl}:`, err.message);
    console.log("======================================================================");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Фатальная ошибка скрипта:", err);
  process.exit(1);
});
