# TASK 54 — SIGNATURE, CALLBACK & STATUS VERIFICATION AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Проверенные файлы:** `freedom-pay.gateway.ts`, `payments.service.ts`, `payment-webhooks.controller.ts`

---

## 1. Проверка подписи и callback (`verifyWebhookSignature` + `handleWebhook`)

- **Алгоритм подписи:** сохранён существующий канонический алгоритм FreedomPay/PayBox (`md5(script_name;sorted_values;secret_key)` в UTF-8, hex lower-case) с `crypto.timingSafeEqual`.
- **Fail-closed:** при отсутствии валидных credentials `verifyWebhookSignature` всегда возвращает `false`.
- **Проверки внутри `prisma.$transaction` (`payments.service.ts`):**
  1. Проверка криптографической подписи выполняется первой (до изменения заказа).
  2. Проверка существования заказа (`pg_order_id`) и инициированной записи `Payment`.
  3. Проверка суммы (`Math.abs(parsed.amount - Number(order.totalAmount)) <= 0.01`) — при расхождении отказ (`0` прав).
  4. Проверка валюты (`parsed.currency === order.currency`, `KGS`) — при расхождении отказ (`0` прав).
  5. Frontend return URL (`pg_success_url`) **никогда** не используется для подтверждения оплаты и выдачи прав.

---

## 2. Серверная проверка статуса (`fetchPaymentStatus`)

- Опасная заглушка `{ status: SUCCEEDED, amount: 550 }` полностью удалена.
- Новая реализация `fetchPaymentStatus(externalId)`:
  - При `!this.hasCredentials()` бросает `FREEDOM_PAY_CREDENTIALS_MISSING`.
  - Отправляет подписанный `POST` на `${this.apiUrl}/get_status2.php` (`application/x-www-form-urlencoded`) с таймаутом `10s` (`AbortController`).
  - Маппинг статуса строго fail-closed: только `"ok"` / `"paid"` → `SUCCEEDED`; `"failed"` / `"revoked"` / `"error"` → `FAILED`; любой неизвестный статус → `PENDING`; таймаут/сетевая ошибка → исключение `FREEDOM_PAY_STATUS_UNAVAILABLE` (никогда не `SUCCEEDED`).
- **Примечание:** живая проверка `get_status2.php` с реальным боевым FreedomPay API не выполнялась (требуются боевые Merchant credentials в Production).
