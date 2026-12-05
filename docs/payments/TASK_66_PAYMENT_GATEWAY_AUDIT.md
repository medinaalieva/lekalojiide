# TASK 66 — Payment Gateway Architecture & FreedomPay Security Audit

**Проект:** LEKALO ZHIIDE  
**Дата аудита:** 2026-12-05  
**Ветка:** `adilet/site-design`  
**Режим:** Локальный аудит и тестирование на моках/фикстурах (0 реальных платежей, 0 обращений к боевым endpoints, Production credentials не затрагивались).

---

## 1. Архитектура и схема текущего платёжного процесса

```mermaid
flowchart LR
  C["Customer (Frontend /checkout)"] -->|"POST /api/v1/orders (Purchase Guard)"| O["OrdersService (Order: PENDING_PAYMENT)"]
  O -->|"POST /api/v1/orders/:id/payment"| PS["PaymentsService (IPaymentGateway)"]
  PS -->|"FreedomPay / future Optima (isolated)"| GW["Payment Provider (Hosted Checkout)"]
  GW -->|"POST /api/v1/webhooks/payments/:gateway"| WH["PaymentWebhooksController"]
  WH -->|"Signature + Amount + Currency + Idempotency"| PS2["PaymentsService.handleWebhook()"]
  PS2 -->|"Atomic $transaction"| DB["Order: PAID + PurchaseEntitlement (1 or 16 for Bundle ALL)"]
  DB -->|"Signed R2 Presigned URL (TTL 600s, no-store)"| CAB["Customer Cabinet Downloads"]
```

### Изоляция платёжных провайдеров
- Все шлюзы реализуют единый контракт `IPaymentGateway` (`src/modules/payments/interfaces/payment-gateway.interface.ts`): `gatewayName`, `initiatePayment`, `verifyWebhookSignature`, `parseWebhookPayload`, `fetchPaymentStatus`.
- Выбор активного провайдера инкапсулирован в `resolvePaymentGateway()` (`src/modules/payments/payments.module.ts`), а входящие вебхуки маршрутизируются по параметру `:gateway` (`POST /api/v1/webhooks/payments/:gateway` и алиасы).
- `FreedomPayGateway` полностью изолирован от `MockPaymentGateway` и от будущего `OptimaBankGateway`: подключение Optima Bank не требует изменения протокола, подписи или XML-ответов FreedomPay.

---

## 2. Аудит FreedomPay (13/13 проверок)

| # | Критерий аудита FreedomPay | Статус | Подтверждение в коде / тестах |
|---:|---|---|---|
| 1 | Отсутствие hardcoded secrets | **PASS** | Удалён `test_secret_` fallback (`tests/task-54` CRED 2) |
| 2 | Fail-closed при отсутствии credentials | **PASS** | `validateStartupConfig()` выбрасывает `FREEDOM_PAY_CONFIG_INVALID` в `NODE_ENV=production` (`tests/task-54` CRED 1) |
| 3 | Запрет `MockPaymentGateway` в Production | **PASS** | `resolvePaymentGateway()` и `PaymentsService.getGateway('mock')` блокируют mock в prod (`tests/task-54` MOCK 1–2) |
| 4 | Подпись callback/webhook | **PASS** | Проверка `pg_sig` (MD5 по протоколу FreedomPay) + подписанный XML Result URL ответ (`tests/task-54` SIGNATURE & XML) |
| 5 | Проверка суммы и валюты | **PASS** | Несовпадение суммы (`1.00` vs `1400.00`) или валюты (`USD` vs `KGS`) отклоняется с `0` entitlements (`tests/task-54` STATE 2–3) |
| 6 | Проверка merchant/order reference | **PASS** | Поиск `Payment` и `Order` по `orderId`/`externalId`; чужие или несуществующие заказы отклоняются |
| 7 | Idempotency | **PASS** | Повторные и конкурентные (`Promise.all`) callbacks создают ровно `1` (single) или `16` (Bundle ALL) entitlements (`tests/task-54` STATE 4) |
| 8 | Защита от replay | **PASS** | Учёт `PaymentWebhookEvent` и проверка статуса `Order.PAID` исключают повторное зачисление (`tests/task-66` #6) |
| 9 | Защита от повторного зачисления | **PASS** | Транзакционная проверка существующих `PurchaseEntitlement` + повторная инициация оплаты для `PAID` заказа возвращает `400` (`payment-e2e` #11) |
| 10 | Запрет перехода `CANCELLED`/`REFUNDED` → `PAID` | **PASS** | Terminal-state guard игнорирует запоздалый `SUCCEEDED` callback для `CANCELLED`, `REFUNDED`, `PARTIALLY_REFUNDED` (`tests/task-54` STATE 5) |
| 11 | Корректная обработка timeout | **PASS** | `fetchPaymentStatus()` использует `AbortController` (10s timeout) и завершается fail-closed (никогда не возвращает `SUCCEEDED`) |
| 12 | Безопасная обработка неизвестного статуса | **PASS** | Неизвестный статус не приводит к переводу в `PAID` и выдаче прав (`tests/task-66` #9) |
| 13 | Refund flow | **PASS** | Модели `Refund` / `RefundItem`, статусы `REFUNDED` / `PARTIALLY_REFUNDED` и отзыв/блокировка `PurchaseEntitlement` при возврате; боевой возврат через API банка требует подтверждения провайдера |

---

## 3. Текущее состояние Optima Bank в проекте (Этап 3)

| Компонент | Состояние в репозитории |
|---|---|
| `OptimaBankGateway` в `src/modules/payments/gateways/` | **ОТСУТСТВУЕТ** (0 файлов) |
| Конфигурация `optima-bank.config.ts` / env vars | **ОТСУТСТВУЕТ** |
| DTO и парсер вебхуков Optima | **ОТСУТСТВУЕТ** |
| Callback / webhook handler `/webhooks/payments/optima` | **ОТСУТСТВУЕТ** (маршрутизатор `PaymentWebhooksController` архитектурно готов принять `:gateway = optima`) |
| Status verification & signature verification | **ОТСУТСТВУЕТ** (требуется официальная документация банка) |
| Контрактные тесты (моки/фикстуры) | **СОЗДАНЫ В TASK 66** (`tests/task-66-payment-gateway-contract.test.ts`, 12/12 сценариев) |
| Упоминание в UI | Единственная опция фильтра `<option value="OPTIMA">Optima Bank</option>` в `frontend/src/app/admin/payments/page.tsx:129` |

---

## 4. Результаты тестов (свежий прогон TASK 66)

| Сьют | Exit Code | Результат |
|---|---:|---|
| `tests/task-66-payment-gateway-contract.test.ts` | `0` | **11/11 блоков (12/12 сценариев) PASS** |
| `tests/task-54-freedompay-hardening.test.ts` | `0` | **12/12 PASS** |
| `tests/payment.test.ts` | `0` | **5/5 PASS** |
| `tests/payment-e2e.test.ts` | `0` | **13/13 PASS** |
| `tests/bundle-all-e2e.test.ts` | `0` | **11/11 PASS** |
| **Итого** | **`0`** | **52 / 52 PASS (5/5 сьютов, 0 утечек в БД, 0 реальных платежей)** |
