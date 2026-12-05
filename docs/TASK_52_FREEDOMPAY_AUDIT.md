# TASK 52 — FREEDOMPAY & WEBHOOKS PRODUCTION AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Проверенные файлы:** `src/modules/payments/payments.service.ts`, `payments.module.ts`, `payment-webhooks.controller.ts`, `gateways/freedom-pay.gateway.ts`  
**Режим проверки:** Read-only аудит кода и конфигурации (реальные платежи и production webhooks не отправлялись, секреты не раскрываются).  
**Итоговый статус компонента:** **`BLOCKED`**

---

## 1. Матрица 10 обязательных проверок платёжного цикла

| # | Проверка | Результат аудита | Статус |
| --- | --- | --- | --- |
| 1 | Callback подпись проверяется сервером | `PaymentsService.handleWebhook` вызывает `gateway.verifyWebhookSignature` первой операцией с `crypto.timingSafeEqual`. **НО** см. дефект P0 ниже: при пустом `FREEDOM_PAY_SECRET_KEY` используется захардкоженный секрет! | **BLOCKED (P0)** |
| 2 | Нельзя подделать успешную оплату обычным HTTP-запросом | При настроенном секретном ключе подпись `pg_sig` (MD5 по алгоритму PayBox/FreedomPay) отклоняет неподписанные запросы. **НО** в `payments.module.ts` при незаданном `PAYMENT_GATEWAY=FREEDOM_PAY` происходит тихий fallback на `MockPaymentGateway` даже в `NODE_ENV=production`! | **BLOCKED (P0)** |
| 3 | Сумма сверяется с серверным заказом | Внутри `prisma.$transaction` проверяется `Math.abs(parsed.amount - Number(order.totalAmount)) <= 0.01` | **VERIFIED LOCALLY** |
| 4 | Валюта сверяется с заказом | Проверяется строгое совпадение `parsed.currency === order.currency` (`KGS`) | **VERIFIED LOCALLY** |
| 5 | Повторный callback не создаёт дубли | Повторный `SUCCEEDED` для `PAID` заказа возвращает `WebhookStatus.IGNORED`; права выдаются через `upsert` по `user_variant_unique` | **VERIFIED LOCALLY** |
| 6 | `CANCELLED` / `REFUNDED` / `PARTIALLY_REFUNDED` не переходят в `PAID` | Исправлено в TASK 49: terminal-state guard возвращает `WebhookStatus.IGNORED` (`ORDER_TERMINAL_STATE`) | **VERIFIED LOCALLY** |
| 7 | Entitlements создаются только после подтверждения оплаты | Создание `PurchaseEntitlement` происходит только внутри `handleWebhook` транзакции при `PaymentStatus.SUCCEEDED` | **VERIFIED LOCALLY** |
| 8 | Bundle ALL выдаёт ровно 16 прав | Атомарно в `prisma.$transaction` создаёт ровно 16 `PurchaseEntitlement` (все активные варианты товара кроме `ALL`) | **VERIFIED LOCALLY** |
| 9 | Обычная покупка одного варианта не сломана | Выдаёт ровно 1 `PurchaseEntitlement`, подтверждено `bundle-all-e2e.test.ts` и `payment-e2e.test.ts` | **VERIFIED LOCALLY** |
| 10 | Возвраты и отмены не оставляют некорректный доступ | При `REFUNDED` / отзыве `EntitlementStatus.REVOKED` скачивание блокируется (`403 ENTITLEMENT_REVOKED`) | **VERIFIED LOCALLY** |

---

## 2. Критические блокеры FreedomPay (требуют отдельной задачи исправления перед запуском)

1. **[P0 — Безопасность] Hardcoded fallback secret в `FreedomPayGateway.generateSignature()` (`freedom-pay.gateway.ts:78`):**
   - `const secret = secretOverride || this.secretKey || "test_secret_key_lekalozhiide";`
   - Если в Production `FREEDOM_PAY_SECRET_KEY` не задан, `verifyWebhookSignature` будет принимать подписи, вычисленные с публично известной строкой из кода! В production при пустом секрете должна выбрасываться ошибка / возвращаться `false`.
2. **[P0 — Безопасность] Тихий fallback на `MockPaymentGateway` в `PaymentsModule` (`payments.module.ts:13-22`):**
   - В отличие от `StorageModule`, `PaymentsModule` не запрещает `MockPaymentGateway` в `NODE_ENV=production`.
3. **[P1 — Протокол FreedomPay] Отсутствие `@fastify/formbody` и XML-ответа Result URL:**
   - FreedomPay по умолчанию отправляет Result URL callback как `application/x-www-form-urlencoded` и ожидает подписанный XML (`<response><pg_status>ok</pg_status>...</response>`).
   - В `src/main.ts` не подключён `@fastify/formbody`, а `PaymentWebhooksController` всегда возвращает JSON `{ success: true, data: ... }` вместо `gateway.generateWebhookResponse("ok").xml`.
4. **[P1 — URLs & Status API]:**
   - `pg_result_url`, `pg_success_url`, `pg_failure_url` по умолчанию ссылаются на `http://localhost:4000` / `http://localhost:3001`, если не заданы `APP_URL` и `FRONTEND_URL`.
   - `FreedomPayGateway.fetchPaymentStatus()` (стр. 265–272) — заглушка, возвращающая `{ status: SUCCEEDED, amount: 550 }` без обращения к API FreedomPay.
   - `initiatePayment()` в блоке `catch` (стр. 178–184) молча возвращает фиктивный URL вместо выброса ошибки шлюза.

---

## 3. Отсутствующие параметры интеграции FreedomPay

На текущий момент в окружении отсутствуют (`[NOT_SET]`):
- `PAYMENT_GATEWAY=FREEDOM_PAY` (сейчас `mock`)
- `FREEDOM_PAY_MERCHANT_ID` / `FREEDOMPAY_MERCHANT_ID`
- `FREEDOM_PAY_SECRET_KEY` / `FREEDOMPAY_SECRET_KEY`
- `FREEDOM_PAY_API_URL` (боевой `https://api.freedompay.kg`)
- `FREEDOM_PAY_TEST_MODE=false` (для Production)
- `APP_URL` (публичный HTTPS URL backend для `pg_result_url`)
- `FRONTEND_URL` (публичный HTTPS URL frontend для `pg_success_url` / `pg_failure_url`)
- Настройка Result URL в личном кабинете мерчанта FreedomPay.
