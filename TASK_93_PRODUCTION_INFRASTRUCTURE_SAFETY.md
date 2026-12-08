# TASK 93 — PRODUCTION INFRASTRUCTURE SAFETY (LEKALO ZHIIDE)

**Проект:** LEKALO ZHIIDE (`https://github.com/medinaalieva/lekalojiide`)  
**Commit:** `4354ef772dd87f9840569e025bccf2dd5e0f2336`  
**Дата:** 2026-12-07  
**Режим:** строго read-only (Production, БД, миграции и деплои не затрагивались; секреты не раскрывались)

---

## 1. Обязательные Production Environment Variables для Cloudflare R2 (`PRESENT / MISSING`)

> **Критическая находка в коде (`src/config/r2.config.ts:49-96`):**  
> Реальный валидатор `validateR2Config()` читает **`R2_PATTERN_BUCKET`** и **`R2_IMAGES_BUCKET`** (а **не** `R2_BUCKET_PATTERNS` / `R2_BUCKET_IMAGES`, как было указано в `.env.staging.example`) и в `NODE_ENV=production` **запрещает** имена бакетов с суффиксом `-dev`. Если в Vercel задать неправильные имена переменных, Backend упадёт на старте (`R2_CONFIG_INVALID`).

Поскольку проект `medinaalievait-1908/lekalojiide` находится в Vercel-аккаунте владелицы (локальный Vercel CLI авторизован под `adiletbaktybekov` и не имеет доступа к этому проекту), статус в Vercel Production требует прямой проверки в Vercel Dashboard `medinaalievait-1908/lekalojiide`:

| Переменная (точные имена из `src/config/r2.config.ts` и `storage.module.ts`) | Локальный `.env` | Vercel Production (`medinaalievait-1908/lekalojiide`) | Требование кода в `NODE_ENV=production` |
|---|---|---|---|
| `STORAGE_DRIVER` | `PRESENT` | **UNVERIFIED (проверить в Vercel)** | Должно быть `r2` (`mock` и пустое значение → crash) |
| `R2_ENDPOINT` (или `R2_ACCOUNT_ID`) | `PRESENT` | **UNVERIFIED (проверить в Vercel)** | Обязательно |
| `R2_ACCESS_KEY_ID` | `PRESENT` | **UNVERIFIED (проверить в Vercel)** | Обязательно |
| `R2_SECRET_ACCESS_KEY` | `PRESENT` | **UNVERIFIED (проверить в Vercel)** | Обязательно |
| `R2_PATTERN_BUCKET` | **проверить имя** | **UNVERIFIED (проверить в Vercel)** | Обязательно, **без суффикса `-dev`**, бакет приватный |
| `R2_IMAGES_BUCKET` | **проверить имя** | **UNVERIFIED (проверить в Vercel)** | Обязательно, **без суффикса `-dev`**, бакет публичный |
| `R2_PUBLIC_IMAGES_URL` | `PRESENT` | **UNVERIFIED (проверить в Vercel)** | Обязательно (HTTPS URL CDN) |

---

## 2. Проверка наличия Production PostgreSQL Backup

- **Статус:** **НЕ ПОДТВЕРЖДЁН.** Из локальной среды нет доступа к Production `DATABASE_URL` (локальный `.env` указывает на `localhost:5432/lekalo_zhiide`), поэтому наличие актуального Production-бэкапа должно быть подтверждено владелицей/DBA в консоли провайдера Production PostgreSQL.

---

## 3. Безопасная инструкция создания Production PostgreSQL Backup (read-only)

Выполняется на машине/хосте с доступом к Production `DATABASE_URL` (секреты передаются через переменные окружения, не в `argv`):

```bash
# 1. Проверить совпадение мажорной версии pg_dump с версией сервера Production PostgreSQL
pg_dump --version

# 2. Снять сжатый логический дамп (строго read-only, без блокировки чтения)
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="/tmp/lekalo-prod-pre-release-${STAMP}.dump"

# Передать PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD, PGSSLMODE=require через env:
pg_dump --format=custom --no-owner --no-acl --compress=9 -f "${BACKUP_FILE}"

# 3. Зафиксировать SHA-256 контрольную сумму и размер
shasum -a 256 "${BACKUP_FILE}" > "${BACKUP_FILE}.sha256"
ls -lh "${BACKUP_FILE}"
```

Также, если Production PostgreSQL размещён в Neon / Managed PG — дополнительно создать **Snapshot / Branch** (или убедиться, что включён PITR) перед запуском миграций.

---

## 4. Проверка восстановления на отдельной временной базе (НЕ на Production!)

Перед применением любых миграций на Production обязательно проверить, что дамп реально восстанавливается в **отдельную чистую временную БД** (например, локальный PostgreSQL или отдельный временный инстанс):

```bash
# На ОТДЕЛЬНОМ временном сервере/БД (НИКОГДА не на Production DB!):
createdb lekalo_prod_restore_verify
pg_restore --no-owner --no-acl --exit-on-error -d lekalo_prod_restore_verify "${BACKUP_FILE}"

# Проверить целостность таблиц и строк:
psql -d lekalo_prod_restore_verify -c "\dt public.*"
psql -d lekalo_prod_restore_verify -c "SELECT count(*) AS users FROM users; SELECT count(*) AS products FROM products; SELECT count(*) AS orders FROM orders;"

# После успешной проверки удалить временную БД:
dropdb lekalo_prod_restore_verify
```

---

## 5. Проверка `prisma migrate status` (read-only)

- **На локальной БД (`localhost:5432/lekalo_zhiide`):** `npx prisma migrate status` выполнен успешно в режиме read-only — найдено **11 миграций**, 9 из них отмечены как ещё не применённые к локальной БД.
- **На Production БД:** выполнить **строго read-only** перед миграцией (с Production `DATABASE_URL` в защищённом окружении владелицы):
  ```bash
  npx prisma migrate status
  ```
  Это покажет, какие миграции уже зарегистрированы в `_prisma_migrations` на Production (ожидается `0_init` и возможные ручные изменения из 3 старых `.sql`-файлов `origin/main`).

---

## 6. Точная последовательность 11 миграций и возможные риски

| # | Миграция | Риск на существующей Production БД | Безопасное действие |
|---|---|---|---|
| 1 | `0_init` | Уже применена в `origin/main` | Проверить в `prisma migrate status` |
| 2 | `20261126100100_manual_password_reset_tokens` | Низкий (`CREATE TABLE IF NOT EXISTS`) | Идемпотентна |
| 3 | `20261126100200_stage_5_24_heights_and_formats` | Низкий (`ADD COLUMN IF NOT EXISTS`) | Идемпотентна |
| 4 | `20261126100300_stage_5_26_discount_from` | Низкий (`ADD COLUMN IF NOT EXISTS`) | Идемпотентна |
| 5 | `20261126220500_stage_7_cad_and_3d_models` | Низкий (`CREATE TABLE IF NOT EXISTS`) | Идемпотентна |
| 6 | `20261126235400_stage_7_1_cad_studio_annotations` | Низкий (`ADD COLUMN / CREATE TABLE IF NOT EXISTS`) | Идемпотентна |
| 7 | `20261127004000_stage_8_production_ready_files` | Низкий (`ADD COLUMN IF NOT EXISTS`) | Идемпотентна |
| 8 | `20261128120000_stages_6_to_15_homepage_and_cad_constructor` | **СРЕДНИЙ:** содержит `CREATE TYPE "ProjectStatus"`, `DROP CONSTRAINT` (4 шт.) и `DROP INDEX` (4 шт., включая `purchase_entitlements_order_item_id_key`) **без `IF EXISTS`** | Если на Production БД этих индексов/ограничений ещё нет или `ProjectStatus` уже существует, `migrate deploy` остановится с ошибкой (транзакционно откатится без потери данных). Проверить на копии Production дампа (шаг 4) **до** запуска на Production! |
| 9 | `20261201141500_stage_19_measurement_profiles` | Низкий (`CREATE TYPE` + `CREATE TABLE IF NOT EXISTS`) | Проверить на копии Production дампа |
| 10 | `20261204174200_task_48_full_bundle_all` | Низкий (zero destructive SQL, `IF NOT EXISTS`) | Безопасна |
| 11 | `20261204185800_task_57_reconcile_is_verified_default` | Низкий (`ALTER COLUMN id DROP DEFAULT`) | Безопасна |

### Главная рекомендация для 100% безопасного закрытия обоих блокеров
1. В Vercel (`medinaalievait-1908/lekalojiide` → `Production`) проверить наличие всех 7 переменных из таблицы п. 1 — **обязательно с точными именами `R2_PATTERN_BUCKET` и `R2_IMAGES_BUCKET` (без `-dev`)**.
2. Снять `pg_dump` Production БД → восстановить его в отдельную временную БД (п. 4) → прогнать `npx prisma migrate deploy` **на этой временной копии Production БД**, чтобы на 100% проверить прохождение миграции #8 (`20261128120000`) без единого риска для живого Production.
