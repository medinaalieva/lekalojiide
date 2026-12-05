# TASK 49 — PRISMA MIGRATION AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Объект аудита:** Миграция Full Bundle ALL из TASK 48 (`CartItem`, `OrderItem`)  
**Статус миграции после локального исправления:** **PASS WITH WARNINGS** (TASK 48 миграция исправлена и подтверждена на локальной PostgreSQL; в репозитории остаются более ранние loose `.sql` файлы этапов 5–19 вне стандартных директорий Prisma)

---

## 1. Обнаруженный дефект (P1 — Исправлено локально)

При первичном аудите было обнаружено, что миграция TASK 48 была сохранена в виде плоского файла:
- `prisma/migrations/task_48_full_bundle_all.sql`

Проверка штатной командой `npx prisma migrate status` на локальной PostgreSQL (`localhost:5432`) **до исправления** показала:
- Prisma обнаружила только **1 миграцию** (`0_init`).
- Плоский файл `prisma/migrations/task_48_full_bundle_all.sql` **игнорировался** `prisma migrate deploy` и не попадал в таблицу `_prisma_migrations`.
- На новой или Production БД запуск `npx prisma migrate deploy` не применил бы изменения схемы для Full Bundle ALL.

### Выполненное исправление
1. Плоский файл перенесён в каноническую структуру Prisma:
   - **Реальный путь:** `prisma/migrations/20261204174200_task_48_full_bundle_all/migration.sql`
   - Старый файл `prisma/migrations/task_48_full_bundle_all.sql` удалён.
2. Повторно выполнены штатные команды Prisma на локальной PostgreSQL:
   - `npx prisma validate` → **PASS** (`schema.prisma` валиден).
   - `npx prisma migrate deploy` → **PASS** (`2 migrations found in prisma/migrations`, `Applying migration 20261204174200_task_48_full_bundle_all`, `All migrations have been successfully applied`).
   - `npx prisma migrate status` → **PASS** (`2 migrations found in prisma/migrations`, `Database schema is up to date!`).

---

## 2. Проверка SQL-содержимого и идемпотентности

Миграция `prisma/migrations/20261204174200_task_48_full_bundle_all/migration.sql` проверена на:
1. **Идемпотентность:** использованы безопасные конструкции (`IF NOT EXISTS`, `DROP NOT NULL`, проверка существования constraint/index) — повторное применение на локальной БД, где SQL ранее уже выполнялся вручную в TASK 48, прошло без ошибок и зарегистрировалось в `_prisma_migrations`.
2. **Совместимость со старыми записями:**
   - Все существующие `CartItem` и `OrderItem` с заполненным `productVariantId` и `isFullBundle = false` сохранены без потери данных.
   - `productVariantId` стал nullable только при `isFullBundle = true` (контролируется CHECK constraints).
3. **Ограничения целостности (PostgreSQL Constraints & Indexes):**
   - `cart_items`: добавлены `product_id`, `is_full_bundle` (`DEFAULT false`), CHECK constraint, запрещающий невалидные комбинации (`is_full_bundle = false` без `product_variant_id`, либо `is_full_bundle = true` с `product_variant_id` или без `product_id`).
   - `cart_items`: создан частичный уникальный индекс `cart_items_cart_product_full_bundle_key` по `(cart_id, product_id) WHERE is_full_bundle = true`, предотвращающий дублирование одного и того же комплекта ALL в корзине на уровне БД.
   - `order_items`: добавлены `product_id`, `is_full_bundle` (`DEFAULT false`), аналогичный CHECK constraint для консистентности позиций заказа.
4. **Отсутствие деструктивных операций:** `DROP TABLE`, `DELETE`, `TRUNCATE`, удаление `DigitalFile` или `ProductModel3D` отсутствуют.

---

## 3. Проверка на реальной PostgreSQL vs Production

| Проверка | Среда | Статус |
| --- | --- | --- |
| `npx prisma validate` | Локальный workspace | **PASS** |
| `npx prisma migrate deploy` | Реальная локальная PostgreSQL (`localhost:5432`) | **PASS** |
| `npx prisma migrate status` (`_prisma_migrations`) | Реальная локальная PostgreSQL (`localhost:5432`) | **PASS** |
| Сохранность старых `CartItem` / `OrderItem` | Реальная локальная PostgreSQL (`localhost:5432`) | **PASS** |
| Применение миграции на Production DB | Production | **NOT TESTED** (запрещено правилами задачи; требует отдельного окна релиза и подтверждения) |

---

## 4. Замечания (Warnings вне scope TASK 48)

- В директории `prisma/migrations/` исторически присутствуют более ранние плоские `.sql` файлы предыдущих этапов (Stages 5–19), не оформленные в поддиректории `<timestamp>_<name>/migration.sql`. В рамках TASK 49 они не изменялись (не относятся к TASK 48), но перед релизом на чистую БД следует учитывать, что `prisma migrate deploy` применяет только `0_init` и `20261204174200_task_48_full_bundle_all`.
