# TASK 54 — MOCK PAYMENT GATEWAY SECURITY

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Изменённые файлы:** `src/modules/payments/payments.module.ts`, `src/modules/payments/payments.service.ts`  
**Статус:** **`PASS`**

---

## 1. Устранённый дефект P0

Ранее `PaymentsModule` при незаданном `PAYMENT_GATEWAY=FREEDOM_PAY` молча выбирал `MockPaymentGateway` даже при `NODE_ENV=production`, а `PaymentsService.getGateway("mock")` не блокировал mock-вебхуки в production.

### Выполненные исправления
1. **`payments.module.ts` (`resolvePaymentGateway`):**
   - В `NODE_ENV=production`:
     - `PAYMENT_GATEWAY=mock` → выбрасывает `PAYMENT_MOCK_FORBIDDEN_IN_PRODUCTION`.
     - Пустой или неизвестный `PAYMENT_GATEWAY` → выбрасывает `PAYMENT_GATEWAY_UNCONFIGURED_IN_PRODUCTION`.
     - `PAYMENT_GATEWAY=FREEDOM_PAY` → вызывает `fpGw.validateStartupConfig(env)` (fail-closed при нехватке реквизитов).
     - Никакого автоматического fallback на `MockPaymentGateway` в production нет.
   - В `development`/`test` локальная работа с `MockPaymentGateway` сохранена.
2. **`payments.service.ts` (`getGateway`):**
   - В `NODE_ENV=production` обращение к `mock` шлюзу (например, `POST /api/v1/webhooks/payments/mock`) отклоняется с `ForbiddenError("PAYMENT_MOCK_FORBIDDEN_IN_PRODUCTION")`.
