# TASK 61 — Test Data Isolation & Production Guard Report

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**Ветка:** `adilet/site-design`

---

## 1. Новый модуль защиты `src/utils/test-data-guard.ts`

Создан единый модуль изоляции тестовых данных:
1. **`assertTestEnvironmentSafe(scriptName)`** — fail-closed проверка для тестовых и seed-скриптов:
   - Блокирует запуск при `NODE_ENV=production` (`TEST_ENV_FORBIDDEN_IN_PRODUCTION`).
   - Блокирует запуск, если `DATABASE_URL` указывает на удалённый (не локальный) хост БД (`TEST_DB_NOT_LOCAL` — разрешены только `localhost`, `127.0.0.1`, `::1`, `postgres`, `db`).
2. **`isTestOrE2EProduct(product)`** — детерминированный классификатор E2E/тестовых товаров по slug, title и категории (`E2E_FIXTURE_SLUG_PREFIXES`, `E2E_FIXTURE_CATEGORY_SLUG_PREFIXES`, `GENERAL_TEST_PRODUCT_REGEX`).
3. **`buildPublicCatalogTestExclusionWhere()`** — Prisma `WHERE`-фильтр для исключения E2E-фикстур из публичной витрины каталога.

---

## 2. Интеграция защиты в скрипты и тесты

- **`scripts/seed-stage7-product.ts`:** добавлен `assertTestEnvironmentSafe("scripts/seed-stage7-product.ts")` — скрипт физически не сможет выполниться против Production или удалённой БД.
- **`tests/task-51-purchase-guard.test.ts`:**
  - добавлен `assertTestEnvironmentSafe(...)`;
  - исправлен порядок очистки в `finally` (`digitalFile.currentVersionId = null` → `fileVersion.deleteMany` → `digitalFile.deleteMany` → `productVariant.deleteMany` → `productInstruction.deleteMany` → `product.delete` → `category.delete`) — удаляются **только** записи, созданные текущим прогоном.
- **`tests/task-54-freedompay-hardening.test.ts`:**
  - добавлен `assertTestEnvironmentSafe(...)`;
  - аналогично исправлен порядок очистки в `finally` — удаляются **только** записи текущего прогона.
- **`tests/task-61-ux-isolation-safety.test.ts`:** добавлен `assertTestEnvironmentSafe(...)`, проверены все защитные инварианты (8/8 PASS).

---

## 3. Доказательство отсутствия новых утечек

- До прогона регрессии в локальной БД `lekalo_zhiide`: `19` записей в `Product` (1 реальный + 18 исторических E2E).
- После прогона `tests/task-51-purchase-guard.test.ts`, `tests/task-54-freedompay-hardening.test.ts` и `tests/task-61-ux-isolation-safety.test.ts`: **`DB_PRODUCTS_AFTER = 19`** (**0** новых утечек, **0** существующих записей удалено).
- Примечание по `prisma/seed.ts`: скрипт наполняет исключительно базовые справочники (`Sizes`, `Heights`, `Formats`) через `upsert` и не создаёт никаких тестовых товаров.
