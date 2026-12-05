# TASK 49 — COMPATIBILITY & TEST REPORT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Дата прогона:** 2026-12-04 (после применения обоих локальных исправлений TASK 49)

---

## 1. Сводная матрица проверок

| # | Проверка / Команда | Среда выполнения | Результат | Детали |
| --- | --- | --- | --- | --- |
| 1 | `npx prisma validate` | Локальный workspace | **PASS** | `schema.prisma` валиден |
| 2 | `npx prisma migrate deploy` | Реальная локальная PostgreSQL (`localhost:5432`) | **PASS** | Обнаружено и применено 2 миграции (`0_init`, `20261204174200_task_48_full_bundle_all`) |
| 3 | `npx prisma migrate status` | Реальная локальная PostgreSQL (`localhost:5432`) | **PASS** | `Database schema is up to date!` |
| 4 | `npm run build` (Backend `tsc -p tsconfig.build.json`) | Локальный workspace | **PASS** | Exit code `0`, без ошибок TS |
| 5 | `npx ts-node tests/bundle-all-e2e.test.ts` | Реальная локальная PostgreSQL + `MockStorageService` + mock payment | **PASS** | `11/11` тестовых блоков (`0` fail, `274 ms`), включая 12 сценариев TASK 48 + тест #13 TASK 49 (`CANCELLED` order guard) |
| 6 | `npm test` (все 12 существующих backend-сьютов) | Реальная локальная PostgreSQL + тестовые моки | **PASS** | Exit code `0` (`auth`, `health`, `auth-http`, `catalog`, `catalog-e2e`, `cart-orders`, `cart-orders-e2e`, `payment`, `payment-e2e`, `cabinet`, `cabinet-e2e`, `admin-users-stats`) |
| 7 | Прямой API-запрос на обход Purchase Guard (`POST /api/v1/cart/items` для «Чолпон» с `price: 1`) | Живой локальный backend (`127.0.0.1:4000`) + реальная локальная PostgreSQL | **PASS** | Отклонено: `HTTP 400`, `PATTERN_FILE_NOT_READY` («Выкройка пока готовится конструктором») |
| 8 | `cd frontend && npm run typecheck && npm run build` | Локальный workspace | **PASS** | Exit code `0`, собрано `34/34` маршрутов без ошибок |
| 9 | Применение миграции на Production DB | Production | **NOT TESTED** | Запрещено правилами TASK 49 |
| 10 | Боевой платёж и webhook FreedomPay Production | Production | **NOT TESTED** | Запрещено правилами TASK 49 |
| 11 | Загрузка и скачивание реальных 17 PDF через Cloudflare R2 Production | Production | **NOT TESTED** | Запрещено правилами TASK 49 |

---

## 2. Покрытие сценариев `tests/bundle-all-e2e.test.ts`

Все `11` блоков (13 сценариев) прошли успешно на реальной локальной PostgreSQL (с `MockStorageService` и `simulatePaymentResult`):
1. Блокировка Purchase Guard при отсутствии / неполных файлах (`0/16`).
2. Блокировка при `15/16` готовых вариантов.
3. Блокировка при `DEMO_OR_TEST_STUB` и при `isVerified = false`.
4. Успешное добавление Full Bundle ALL в корзину при `16/16` готовых верифицированных файлах.
5. Защита от дублирования ALL в корзине (уникальный частичный индекс + логика сервиса).
6. Защита от подмены цены на стороне клиента (`price: 1` → серверная цена `1400 KGS`).
7. Создание заказа, успешная оплата и атомарная выдача ровно `16` `PurchaseEntitlement`.
8. Идемпотентность при повторном `SUCCEEDED` webhook (остаётся `16`, без дублей).
9. Частичная докупка (1 вариант куплен ранее → покупка ALL добавляет недостающие `15`, итого `16`).
10. Смешанная корзина (ALL + обычный вариант другого товара → `17` прав).
11. Кабинет, генерация ссылок скачивания и IDOR-защита (`403` для чужого пользователя).
12. Обратная совместимость со старыми обычными `CartItem` / `OrderItem`.
13. **(Добавлено в TASK 49)** Запоздалый `SUCCEEDED` webhook на `CANCELLED` заказ → статус остаётся `CANCELLED`, новых прав `0`.

---

## 3. Обратная совместимость

- Все 12 существующих backend-сьютов (`npm test`) прошли без регрессий.
- Обычная покупка одиночных вариантов (размер + ростовка + формат) работает без изменений.
- Frontend полностью компилируется (`typecheck` + `next build`, `34/34` роута).
