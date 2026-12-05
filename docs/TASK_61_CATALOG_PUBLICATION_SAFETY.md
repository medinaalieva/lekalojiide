# TASK 61 — Catalog Publication Safety Audit

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**Ветка:** `adilet/site-design`

---

## 1. Многоуровневая защита публикации и продаж

| Уровень защиты | Механизм | Проверенный результат |
|---|---|---|
| **1. `isActive` (статус публикации)** | `getProducts(query, isPublic=true)` требует `where.isActive = true`; `getProductBySlug(slug, isPublic=true)` и `getProductVariants(id, isPublic=true)` возвращают `404 PRODUCT_NOT_FOUND` для неактивных товаров | **PASS** — черновики/неактивные товары не видны ни в списке, ни по прямому URL |
| **2. Изоляция E2E/тестовых товаров (TASK 61)** | `CatalogService.getCategories(false)`, `getProducts(..., true)`, `getProductBySlug(..., true)` и `getProductVariants(..., true)` фильтруют известные E2E-фикстуры (`E2E_FIXTURE_SLUG_PREFIXES` / `E2E_FIXTURE_CATEGORY_SLUG_PREFIXES`); при `NODE_ENV=production` дополнительно блокируется любой товар, распознанный `isTestOrE2EProduct()` | **PASS** — на `/catalog` отображается ровно `1` реальный товар («Пальто оверсайз «Чолпон»»), `0/18` E2E-фикстур; прямой URL к E2E-фикстуре возвращает `404 PRODUCT_NOT_FOUND`; в `/admin/products` администратор по-прежнему видит все `19` записей с меткой `ТЕСТОВЫЙ` |
| **3. Purchase Guard (одиночный вариант)** | `checkPatternAvailability()` в `cart.service.ts`, `orders.service.ts`, `catalog.service.ts` требует: `isActive=true`, валидную `ProductInstruction` (`MISSING_INSTRUCTIONS`), активный `DigitalFile` с `FileVersion.isVerified=true` (`NO_DIGITAL_FILE` / `PATTERN_FILE_NOT_READY`) | **PASS** — даже при `isActive=true` активный «Чолпон» без PDF/инструкции имеет `isAvailable=false` по всем 16 вариантам и не может быть добавлен в корзину или куплен через прямой API |
| **4. Purchase Guard (Bundle ALL)** | `checkFullBundleAvailability()` требует `hasBundleOption=true`, `bundlePrice > 0`, валидную `ProductInstruction` и `16/16` верифицированных вариантов | **PASS** — для «Чолпон» `bundleAvailability.isAvailable === false`, `reason === "MISSING_INSTRUCTIONS"`, кнопка покупки отключена, прямой API возвращает отказ |
| **5. Безопасность существующих записей** | Реальные `Product` records в БД не изменялись; существующие 18 тестовых записей в локальной `lekalo_zhiide` не удалялись автоматически | **PASS** — `DB_PRODUCTS_AFTER = 19` |

---

## 2. Вывод

Активация товара (`isActive = true`) сама по себе **не даёт возможности его купить**, если отсутствуют валидная PDF-инструкция или верифицированные файлы выкроек (`isVerified = true`). Тестовые и E2E-товары дополнительно изолированы от публичной витрины и прямых публичных URL.
