# TASK 48 — DATABASE MIGRATION REPORT
## Аддитивная миграция `task_48_full_bundle_all.sql`

**Файл миграции:** [prisma/migrations/task_48_full_bundle_all.sql](file:///Users/user/.gemini/antigravity/scratch/lekalojiide/prisma/migrations/task_48_full_bundle_all.sql)  
**Применение:** протестирована **ТОЛЬКО на локальной БД** (`localhost:5432`). К Production DB **НЕ применялась**.

---

## 1. Состав изменений (100% аддитивная, zero destructive SQL)

1. **Таблица `cart_items`:**
   - `product_variant_id`: снято ограничение `NOT NULL` (`DROP NOT NULL`) — необходимо только для full-bundle позиций без фиктивного `ProductVariant`.
   - Добавлены колонки `product_id UUID` (FK → `products(id) ON DELETE CASCADE`) и `is_full_bundle BOOLEAN NOT NULL DEFAULT false`.
   - Выполнен безопасный backfill `product_id` для всех существующих записей из `product_variants`.
   - Добавлен CHECK-constraint `cart_items_bundle_integrity_check`:
     - либо обычный вариант (`is_full_bundle = false AND product_variant_id IS NOT NULL`),
     - либо полный комплект (`is_full_bundle = true AND product_id IS NOT NULL AND product_variant_id IS NULL`).
   - Добавлен частичный уникальный индекс `cart_items_cart_product_full_bundle_key` (`UNIQUE (cart_id, product_id) WHERE is_full_bundle = true`) — гарантирует на уровне БД невозможность дублирования комплекта ALL в одной корзине.
   - Сохраняется существующий `@@unique([cartId, productVariantId])` для обычных вариантов.

2. **Таблица `order_items`:**
   - `product_variant_id`: `DROP NOT NULL`.
   - Добавлены колонки `product_id UUID` (FK → `products(id) ON DELETE RESTRICT`) и `is_full_bundle BOOLEAN NOT NULL DEFAULT false`.
   - Выполнен безопасный backfill `product_id` для всех исторических `order_items`.
   - Добавлен CHECK-constraint `order_items_bundle_integrity_check` и индекс `order_items_product_id_is_full_bundle_idx`.

---

## 2. Проверка обратной совместимости

- Ни одна существующая колонка, таблица или запись не удалялись и не перезаписывались.
- Все исторические `OrderItem` автоматически имеют `is_full_bundle = false`, заполненный `product_variant_id` и заполненный `product_id`.
- Проверка в `tests/bundle-all-e2e.test.ts` (тест 10) и `npm test` (все 12 существующих наборов) подтвердила, что старые заказы, корзины и права скачивания работают без изменений.
- Повторный запуск миграции полностью идемпотентен (`IF NOT EXISTS` + `pg_constraint` guards).
