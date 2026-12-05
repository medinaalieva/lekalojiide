# TASK 55 — PRODUCTION DB STATUS (READ-ONLY)

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Примечание по безопасности:** Connection strings, пароли, токены, email и персональные данные не выводятся.

---

## 1. Статус Production PostgreSQL

- **Доступ из локальной среды:** **`NOT VERIFIED`** (в локальном `.env` задано подключение только к локальной PostgreSQL `localhost:5432`, Production DB credentials отсутствуют).
- **PostgreSQL version (Production):** `NOT VERIFIED`.
- **Состояние `_prisma_migrations` (Production):** `NOT VERIFIED`.
- **Незавершённые / failed миграции (Production):** `NOT VERIFIED`.

---

## 2. Статус локальной PostgreSQL (для справки, `localhost:5432`)

- **PostgreSQL version:** `PostgreSQL 16.15`.
- **Таблица `_prisma_migrations` (2 записи, `0` failed, `0` rolled_back):**
  1. `0_init` — `finished_at: 2026-11-26T10:34:47.650Z`, `rolled_back_at: null`, `applied_steps_count: 1`.
  2. `20261204174200_task_48_full_bundle_all` — `finished_at: 2026-12-04T11:54:23.512Z`, `rolled_back_at: null`, `applied_steps_count: 1`.
- **Агрегированные счётчики таблиц (без PII):**
  - `orders`: `3`
  - `order_items`: `3` (все `3` — legacy `isFullBundle = false, productVariantId != null`; `0` — bundle)
  - `cart_items`: `0`
  - `payments`: `0`
  - `purchase_entitlements`: `1`
  - `digital_files`: `116`
  - `file_versions`: `113`
