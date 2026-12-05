# TASK 66 — Optima Bank Integration Technical Specification

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**Ветка:** `adilet/site-design`  
**Статус спецификации:** **ARCHITECTURE READY / BLOCKED ON OFFICIAL OPTIMA BANK API DOCUMENTATION**

> **ПРИНЦИП ЧЕСТНОСТИ:** Официальная техническая документация API интернет-эквайринга Optima Bank в репозитории отсутствует. В данной спецификации **не угадываются** URL endpoints, названия полей, форматы JSON/XML или криптографические алгоритмы подписи. Все неизвестные параметры явно помечены как `UNKNOWN — AWAITING OFFICIAL BANK DOCS` и вынесены в опросник `TASK_66_OPTIMA_BANK_QUESTIONNAIRE.md`.

---

## 1. Архитектурная изоляция провайдера

Optima Bank реализуется как полностью независимый адаптер без изменения логики `FreedomPayGateway`:

```text
src/modules/payments/
├── interfaces/payment-gateway.interface.ts   (существующий единый контракт IPaymentGateway)
├── gateways/
│   ├── freedom-pay.gateway.ts                (НЕ ИЗМЕНЯЕТСЯ — независимый провайдер)
│   ├── mock-payment.gateway.ts               (только dev/test, запрещён в prod)
│   └── optima-bank.gateway.ts                (БУДУЩИЙ адаптер: implements IPaymentGateway)
├── config/optima-bank.config.ts              (БУДУЩИЙ fail-closed валидатор конфигурации)
├── dto/optima-bank.dto.ts                    (БУДУЩИЕ Zod-схемы callback и status API)
├── payments.module.ts                        (регистрация провайдера по PAYMENT_GATEWAY / мульти-выбору)
└── payment-webhooks.controller.ts            (маршрут POST /api/v1/webhooks/payments/optima)
```

---

## 2. Необходимые Merchant Credentials и переменные окружения (концептуальный состав)

Точные названия и набор реквизитов подтверждаются банком после подписания договора интернет-эквайринга (значения никогда не хранятся в Git и не передаются в чат):

| Переменная (предлагаемое имя) | Назначение | Статус спецификации |
|---|---|---|
| `OPTIMA_MERCHANT_ID` | Идентификатор мерчанта (Merchant ID / Terminal ID) | `REQUIRED (exact format UNKNOWN)` |
| `OPTIMA_API_BASE_URL` | Базовый HTTPS URL API банка (sandbox vs production) | `UNKNOWN — AWAITING OFFICIAL BANK DOCS` |
| `OPTIMA_AUTH_CREDENTIAL` | API Key / Secret Key / Client Certificate / OAuth2 credentials | `UNKNOWN — AWAITING OFFICIAL BANK DOCS` |
| `OPTIMA_WEBHOOK_SECRET` | Секрет или публичный ключ проверки подписи callback/webhook | `UNKNOWN — AWAITING OFFICIAL BANK DOCS` |
| `OPTIMA_CALLBACK_URL` | `https://<prod-api-domain>/api/v1/webhooks/payments/optima` | Определяется нашей инфраструктурой |
| `OPTIMA_RETURN_SUCCESS_URL` | `https://<prod-frontend-domain>/checkout/success` | Определяется нашей инфраструктурой |
| `OPTIMA_RETURN_FAIL_URL` | `https://<prod-frontend-domain>/checkout/failed` | Определяется нашей инфраструктурой |
| `OPTIMA_TEST_MODE` | `true` (sandbox) / `false` (production) | Обязательный fail-closed флаг |

---

## 3. Контракт этапов платёжного цикла

### 3.1. Аутентификация API (`API Authentication`)
- **Статус:** `UNKNOWN — AWAITING OFFICIAL BANK DOCS` (возможные варианты: Bearer/OAuth2, HTTP Basic, HMAC header, mTLS client certificate).
- **Обязательное требование безопасности:** `validateStartupConfig()` обязан падать fail-closed при `NODE_ENV=production`, если отсутствуют обязательные реквизиты или включён sandbox-режим.

### 3.2. Инициация платежа и Hosted Checkout (`initiatePayment`)
- **PCI DSS Scope Reduction:** LEKALO ZHIIDE **НЕ принимает, НЕ обрабатывает и НЕ хранит** номера карт, CVV/CVC, сроки действия, PIN или 3DS SMS-коды.
- Backend передаёт в Optima Bank только: `orderId`, `orderNumber`, `amount`, `currency` (`KGS`), `idempotencyKey`, описание заказа, return/callback URLs и (при требовании банка) email/телефон покупателя.
- Банк возвращает URL защищённой платёжной страницы (Hosted Checkout / Redirect URL) и `externalId` транзакции; браузер покупателя перенаправляется на страницу банка с прохождением **3-D Secure**.
- **Точный endpoint, HTTP-метод и формат тела запроса/ответа:** `UNKNOWN — AWAITING OFFICIAL BANK DOCS`.

### 3.3. Callback / Webhook и подпись (`verifyWebhookSignature`, `parseWebhookPayload`)
- Входящий маршрут: `POST /api/v1/webhooks/payments/optima`.
- **Алгоритм подписи и заголовки:** `UNKNOWN — AWAITING OFFICIAL BANK DOCS` (будет реализован строго по документации банка с `crypto.timingSafeEqual` и без fallback-секретов).
- **Обязательные проверки до изменения статуса заказа:**
  1. Криптографическая подпись запроса (и при необходимости IP allowlist банка).
  2. Наличие `Order` и `Payment` с совпадением `orderId` / `externalId`.
  3. Точное совпадение `amount` (вплоть до 0.01) и `currency` (`KGS`).
  4. Строгий маппинг статусов: любой неизвестный статус → `UNKNOWN_PAYMENT_STATUS` (fail-closed, **0** entitlements).
  5. Terminal-state guard: заказы в `CANCELLED`, `REFUNDED`, `PARTIALLY_REFUNDED` игнорируют запоздалый `PAID` callback.

### 3.4. Server-to-Server Status Verification (`fetchPaymentStatus`)
- После получения redirect или при задержке webhook Backend обязан иметь возможность активно запросить статус транзакции напрямую у сервера Optima Bank по `externalId` / `orderId`.
- **Точный endpoint и схема ответа:** `UNKNOWN — AWAITING OFFICIAL BANK DOCS`.
- Обязательный `AbortController` timeout (`10s`) и fail-closed поведение при сетевой ошибке/таймауте (никогда не возвращать `SUCCEEDED` при ошибке).

### 3.5. Идемпотентность, Refunds, Timeout / Retry и Отказоустойчивость
- **Идемпотентность:** `idempotencyKey` на уровне `Payment`, фиксация `externalEventId` в `PaymentWebhookEvent`, идемпотентная выдача `PurchaseEntitlement` внутри Prisma `$transaction` (1 право для single variant, ровно 16 прав для Bundle ALL `1400 KGS`).
- **Refunds (Возвраты):** поддержка полного и частичного возврата через API банка (`UNKNOWN — AWAITING OFFICIAL BANK DOCS`) с фиксацией `Refund` / `RefundItem`, переводом заказа в `REFUNDED` / `PARTIALLY_REFUNDED` и отзывом `PurchaseEntitlement`.
- **Timeout / Retry:** HTTP timeout `10s`, безопасные ретраи только для идемпотентных `GET`/status запросов; при сбое `initiatePayment` заказ остаётся в `PENDING_PAYMENT`, покупатель может повторить попытку через `POST /api/v1/orders/:id/retry-payment`.
- **Sandbox vs Production:** жёсткое разделение `OPTIMA_API_BASE_URL` и credentials; запрет sandbox-URL и mock-шлюза при `NODE_ENV=production`.
