# TASK 49 — PAYMENT & ENTITLEMENT AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Проверенный цикл:** `Cart → Checkout → Order → Payment Webhook → PurchaseEntitlement → Cabinet → Downloads`  
**Статус после локального исправления:** **PASS** (на локальной PostgreSQL с mock-шлюзом; реальный FreedomPay webhook в production — **NOT TESTED**)

---

## 1. Аудит реального кода обработки платежа (`src/modules/payments/payments.service.ts`)

Проверена реальная реализация `PaymentsService.handleWebhook`:

1. **Проверка подписи webhook:**
   - Выполняется первой через `this.gateway.verifyWebhookSignature(rawPayload, signature)` до любых изменений заказа.
   - При невалидной подписи webhook отклоняется и логируется; статус заказа и entitlements не изменяются.
2. **Проверка суммы и валюты (внутри транзакции):**
   - Сравнивается `payment.amount` и `order.totalAmount` (допуск `<= 0.01 KGS`) и соответствие валюты (`KGS`).
   - При расхождении суммы или валюты транзакция не переводит заказ в `PAID` и не выдаёт `PurchaseEntitlement`.
3. **Идемпотентность (повторный webhook):**
   - При повторном приходе `SUCCEEDED` для уже оплаченного заказа (`OrderStatus.PAID`) обработчик возвращает `WebhookStatus.IGNORED` без повторного изменения статуса и без создания дубликатов.
   - На уровне выдачи прав используется `upsert` по уникальному ключу `user_variant_unique (userId, variantId)`.
4. **Атомарность выдачи всех 16 вариантов для Full Bundle ALL:**
   - Обновление статуса `Payment`, перевод `Order` в `OrderStatus.PAID` и создание всех 16 записей `PurchaseEntitlement` (все активные варианты продукта, кроме служебного размера `ALL`) выполняются **внутри одной `prisma.$transaction`**.
   - При сбое в середине транзакции PostgreSQL откатывает все изменения — частичная выдача (например, 7 из 16 вариантов) невозможна.
   - Привязка прав выполняется строго к `order.userId` (получить права чужого пользователя через подмену запроса невозможно).

---

## 2. Обнаруженный дефект (P1 — Исправлено локально)

### Суть дефекта
В `src/modules/payments/payments.service.ts` (строки ~414–432) ранее проверялся только случай `order.status === OrderStatus.PAID && mappedStatus === PaymentStatus.SUCCEEDED`.  
Если на уже отменённый или возвращённый заказ (`OrderStatus.CANCELLED`, `OrderStatus.REFUNDED`, `OrderStatus.PARTIALLY_REFUNDED`) приходил запоздалый или повторный `SUCCEEDED` webhook, обработчик не блокировал переход — заказ мог перейти обратно в `PAID` и выдать 16 `PurchaseEntitlement`.

### Выполненное исправление
- В `src/modules/payments/payments.service.ts` внутри транзакции `handleWebhook` добавлен явный terminal-state guard:
  - Если `order.status` относится к `CANCELLED`, `REFUNDED` или `PARTIALLY_REFUNDED`, обработчик фиксирует `WebhookStatus.IGNORED` с причиной `ORDER_TERMINAL_STATE` и возвращает `{ received: true, ignored: true, reason: 'ORDER_<STATUS>' }`.
  - Статус заказа не изменяется, `PurchaseEntitlement` не выдаются.
- В `tests/bundle-all-e2e.test.ts` добавлен сценарий **#13 (TASK 49)**: создаётся заказ Full Bundle ALL, переводится в `CANCELLED`, затем отправляется `SUCCEEDED` callback → проверяется, что заказ остался `CANCELLED`, а количество `PurchaseEntitlement` не выросло (`0` новых прав).

---

## 3. Проверка выдачи прав, кабинета и скачиваний

Проверено на реальной локальной PostgreSQL (через `tests/bundle-all-e2e.test.ts` и `npm test`):
- **После оплаты ALL:** создаётся ровно `16` `PurchaseEntitlement` (4 размера × 2 ростовки × 2 формата: `A4`, `PLOTTER_900`).
- **Повторная оплата / дубликат webhook:** количество `PurchaseEntitlement` остаётся `16`, дубликаты не создаются.
- **Частичная докупка (1 вариант → затем полный комплект ALL):** уже купленный вариант сохраняется без ошибки уникальности, недостающие `15` вариантов добавляются (итого `16`).
- **Смешанный заказ (ALL + обычный вариант другого товара):** выдаются все `16` вариантов комплекта + `1` обычный вариант (`17` всего).
- **Кабинет и скачивание:**
  - `GET /api/v1/cabinet/library` (и `CabinetService`) отображает все 16 вариантов без ошибок.
  - Генерация ссылок скачивания проверяет наличие `PurchaseEntitlement` для текущего `userId`.
  - Отдельный пользователь без права доступа получает отказ `403 Forbidden` (IDOR защищён).

---

## 4. Граница проверки: реальная БД vs моки

- **Реальная локальная PostgreSQL (`localhost:5432`):** транзакции `PaymentsService`, `OrdersService`, `CartService`, `CabinetService`, уникальные индексы, откат, terminal-state guard, все 13 e2e-сценариев.
- **Моки / не проверялось:**
  - `tests/bundle-all-e2e.test.ts` использует `MockStorageService` и `simulatePaymentResult` (mock payment gateway).
  - Реальные HTTP-вызовы и боевые подписи **FreedomPay Production** и боевые presigned URLs **Cloudflare R2** в рамках TASK 49 **NOT TESTED** (запрещено правилами задачи).
