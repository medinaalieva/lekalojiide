# TASK 54 — PAYMENT STATE MACHINE AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Статус:** **`PASS`**

---

## Таблица проверенных переходов состояний

| Текущий статус заказа | Входящее событие webhook | Разрешённый результат | Entitlements | Проверка |
| --- | --- | --- | --- | --- |
| `PENDING` / `AWAITING_PAYMENT` | Подписанный `SUCCEEDED` (валидные сумма и валюта) | `PAID` (атомарно в `prisma.$transaction`) | Создаются ровно 1 (обычный) или 16 (Bundle ALL) | `task-54-freedompay-hardening.test.ts` (`STATE 4`), `bundle-all-e2e.test.ts` |
| `PENDING` / `AWAITING_PAYMENT` | `FAILED` | Остаётся неоплаченным, `Payment = FAILED` | `0` | `payment-e2e.test.ts` |
| `PAID` | Повторный / конкурентный `SUCCEEDED` | `WebhookStatus.IGNORED` (идемпотентно) | Без дублей (`upsert` по `user_variant_unique`) | `task-54-freedompay-hardening.test.ts` (`STATE 4` — `Promise.all`) |
| `CANCELLED` | Запоздалый `SUCCEEDED` | `WebhookStatus.IGNORED` (`ORDER_TERMINAL_STATE`), остаётся `CANCELLED` | `0` новых | `task-54-freedompay-hardening.test.ts` (`STATE 5`), `bundle-all-e2e.test.ts` (#13) |
| `REFUNDED` | Запоздалый `SUCCEEDED` | `WebhookStatus.IGNORED` (`ORDER_TERMINAL_STATE`), остаётся `REFUNDED` | `0` новых | `task-54-freedompay-hardening.test.ts` (`STATE 5`) |
| `PARTIALLY_REFUNDED` | Запоздалый `SUCCEEDED` | `WebhookStatus.IGNORED` (`ORDER_TERMINAL_STATE`), остаётся `PARTIALLY_REFUNDED` | `0` новых | `task-54-freedompay-hardening.test.ts` (`STATE 5`) |
| Любой | Неверная подпись / сумма / валюта | Исключение (`401` / `400`), откат транзакции | `0` | `task-54-freedompay-hardening.test.ts` (`STATE 2`, `STATE 3`) |
