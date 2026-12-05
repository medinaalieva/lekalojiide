# TASK 55 — BUNDLE ALL MIGRATION COMPATIBILITY AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Объект аудита:** `prisma/migrations/20261204174200_task_48_full_bundle_all/migration.sql`  
**Статус совместимости самой миграции TASK 48:** **`PASS`** (подтверждено на реальной локальной PostgreSQL 16.15)

---

## 1. Проверенные изменения схемы

| Таблица | Поле / Ограничение / Индекс | Тип / Поведение | Влияние на старые записи |
| --- | --- | --- | --- |
| `cart_items` | `product_variant_id` | Стало `NULLABLE` (`DROP NOT NULL`) | Безопасно: старые записи сохраняют свой `product_variant_id` |
| `cart_items` | `product_id` | `UUID NULL`, FK `cart_items_product_id_fkey → products(id)` | Безопасно: backfill/NULL для старых строк допустим |
| `cart_items` | `is_full_bundle` | `BOOLEAN NOT NULL DEFAULT false` | Старые строки автоматически получают `false` |
| `cart_items` | `cart_items_bundle_integrity_check` | CHECK constraint | Разрешает `(is_full_bundle = false AND product_variant_id IS NOT NULL)` и `(is_full_bundle = true AND product_variant_id IS NULL AND product_id IS NOT NULL)` |
| `cart_items` | `cart_items_cart_product_full_bundle_key` | Partial UNIQUE index `(cart_id, product_id) WHERE is_full_bundle = true` | Запрещает дубли комплекта ALL в корзине, не затрагивая обычные позиции |
| `order_items` | `product_variant_id` | Стало `NULLABLE` (`DROP NOT NULL`) | Безопасно: старые заказы сохраняют свой `product_variant_id` |
| `order_items` | `product_id` | `UUID NULL`, FK `order_items_product_id_fkey → products(id)` | Безопасно для старых заказов |
| `order_items` | `is_full_bundle` | `BOOLEAN NOT NULL DEFAULT false` | Старые заказы автоматически получают `false` |
| `order_items` | `order_items_bundle_integrity_check` | CHECK constraint | Сохраняет целостность и старых, и bundle-заказов |
| `order_items` | `order_items_product_id_is_full_bundle_idx` | Индекс `(product_id, is_full_bundle)` | Ускоряет выборки без блокирующих изменений данных |

---

## 2. Проверка существующих записей и смежных таблиц

- **Старые `OrderItem` и `Order`:** на локальной PostgreSQL все `3/3` исторических `OrderItem` (`isFullBundle = false, productVariantId != null`) полностью валидны и читаются без ошибок (подтверждено тестом `bundle-all-e2e.test.ts` #10).
- **Исторические `Payment` и `PurchaseEntitlement`:** миграция TASK 48 не изменяет таблицы `payments` и `purchase_entitlements` — все исторические права доступа и платежи остаются нетронутыми.
- **Идемпотентность:** использованы `IF NOT EXISTS` и `DO $$ ... END $$` проверки существования constraints/indexes; повторное выполнение на уже обновлённой БД не вызывает ошибок.
