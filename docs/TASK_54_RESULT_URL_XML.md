# TASK 54 — FREEDOMPAY RESULT URL & XML RESPONSE

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Изменённые файлы:** `src/main.ts`, `src/modules/payments/payment-webhooks.controller.ts`  
**Статус:** **`PASS WITH WARNINGS`** (парсер `application/x-www-form-urlencoded` и подписанный XML-ответ реализованы и проверены локально; требуется финальная сверка с боевым FreedomPay sandbox/production после получения credentials)

---

## 1. Поддержка `application/x-www-form-urlencoded` (`src/main.ts`)

- Зарегистрирован встроенный Fastify content-type parser для `application/x-www-form-urlencoded` (на базе Node `URLSearchParams`, без сторонних зависимостей):
  - Жёсткое ограничение размера form-тела: **`1 МБ`**.
  - Защита от prototype pollution (`__proto__`, `constructor`, `prototype` фильтруются).

---

## 2. Подписанный XML-ответ Result URL (`payment-webhooks.controller.ts`)

- При обращении FreedomPay на `/api/v1/webhooks/payments/freedompay`, `/api/v1/payments/webhook/freedompay` или `/api/v1/payments/webhooks/freedompay` с `Content-Type: application/x-www-form-urlencoded` или `Accept: application/xml`:
  - Успешная/идемпотентная обработка → `HTTP 200`, `Content-Type: application/xml; charset=utf-8`, тело `<response><pg_status>ok</pg_status><pg_description>...</pg_description><pg_salt>...</pg_salt><pg_sig>...</pg_sig></response>` (подписано через `generateWebhookResponse`).
  - Невалидная подпись → `HTTP 401`, XML `pg_status=rejected` (`0` прав).
  - Некорректный payload / ошибка проверки → `HTTP 400`, XML `pg_status=error` (`0` прав).
- Для JSON-клиентов/существующих JSON-тестов сохранена полная обратная совместимость JSON-ответа.
