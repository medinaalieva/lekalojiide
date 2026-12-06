# TASK 81 — Payment Lifecycle & Security Audit (LEKALO ZHIIDE)

**Проект:** LEKALO ZHIIDE  
**Дата аудита:** 2026-12-06  
**Статус Payment Security:** **PASS (локальный код)** / **NO-GO для live-платежей до получения Production credentials и официальной банковской проверки**

---

## 1. Карта жизненного цикла платежа и источников доверия

`Cart → Order (PENDING) → Payment Initialization → Bank Hosted Page → Signed Server-to-Server Webhook → Payment Confirmation (PAID) → Digital Entitlement (ACTIVE) → Presigned Download`

| Переход | Серверный компонент | Источник доверия | Защита |
|---|---|---|---|
| `Cart → Order` | `OrdersService.checkout` | PostgreSQL `SELECT ... FOR UPDATE` + серверные цены из БД | `assertCheckoutLegalConsent(dto)`, `Purchase Guard` (проверка PDF + инструкции), `0` прав до оплаты |
| `Order → Payment Init` | `PaymentsService.initiatePayment` | JWT `user.sub` + `order.userId === user.sub` | IDOR `403`, идемпотентное переиспользование активного `PENDING` платежа, запрет `mock` в `NODE_ENV=production` |
| `Bank → Webhook` | `PaymentWebhooksController` + `PaymentsService.handleWebhook` | Криптографическая подпись шлюза (`pg_sig` MD5 / HMAC-SHA256) | `401` при неверной подписи, сверка `amount` (`PAYMENT_AMOUNT_MISMATCH`) и `currency` (`PAYMENT_CURRENCY_MISMATCH`), блокировка терминальных статусов (`REFUNDED`, `CANCELLED`) |
| `Webhook → Entitlement` | `PaymentsService.handleWebhook` (`$transaction`) | Атомарная транзакция PostgreSQL | `upsert` по `user_variant_unique` — защита от двойной выдачи при дубликатах и одновременных callback |
| `Return URL → Frontend` | `/cabinet?orderSuccess=...`, `/checkout?orderFailed=...` | **Исключительно ответ Backend `/api/v1/orders`** | Frontend **никогда** не показывает «Оплачено» по URL-параметру, пока Backend не подтвердил `status === "PAID"` |
| `Entitlement → Download` | `CabinetController` + `CabinetService` + `R2StorageService` | JWT ownership + `EntitlementStatus.ACTIVE` | IDOR `403`, `REVOKED`/`EXPIRED` → `403`, `Cache-Control: private, no-store, max-age=0`, TTL `60..900s`, запрет публичных URL для `.pdf` |

---

## 2. Найденные и устранённые проблемы безопасности / UX в TASK 81

1. **Усиление `PaymentsService.simulatePaymentResult` (`src/modules/payments/payments.service.ts`):**
   - Добавлена явная fail-closed проверка на входе метода: при `NODE_ENV=production` немедленно выбрасывается `403 PAYMENT_SIMULATION_FORBIDDEN` до любых обращений к БД и генерации подписей.
2. **Честная обработка Return URLs (`frontend/src/app/cabinet/page.tsx` и `frontend/src/app/checkout/page.tsx`):**
   - `/cabinet?orderSuccess=<orderNumber>` сверяет статус заказа с реальным ответом `/api/v1/orders`: при `status === "PAID"` показывает подтверждение и кнопку «Открыть мои выкройки»; при любом другом статусе показывает честный статус «Ожидаем подтверждение оплаты от банка».
   - `/checkout?orderFailed=<orderNumber>` отображает понятное сообщение об ошибке/отмене оплаты банком.

---

## 3. Проверка отсутствия путей обхода статуса `PAID`

- Ни один публичный или клиентский эндпоинт не позволяет выставить `OrderStatus.PAID` без прохождения `verifyWebhookSignature`.
- Ни `pg_success_url`, ни редирект браузера, ни повторный вызов `initiatePayment` не выдают `PurchaseEntitlement`.
- Секретные ключи шлюза не логируются в console/error ответах и не возвращаются в HTTP-ответах.
