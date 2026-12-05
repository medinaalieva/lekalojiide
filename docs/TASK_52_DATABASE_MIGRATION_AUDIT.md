# TASK 52 — PRODUCTION POSTGRESQL & PRISMA MIGRATION AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Режим проверки:** Read-only аудит локальной PostgreSQL (`localhost:5432`) и истории миграций в `prisma/migrations/`. Миграции и destructive SQL не выполнялись.  
**Итоговый статус компонента:** **`BLOCKED`** для чистой Production DB / **`CONFIGURED BUT UNVERIFIED`** для существующей Production DB

---

## 1. Состояние конфигурации подключения и Prisma Schema

- `prisma/schema.prisma`: валидна (`npx prisma validate` → **PASS**).
- Локальный `.env`: `DATABASE_URL` и `DIRECT_URL` установлены и указывают на локальную PostgreSQL (`localhost:5432`, БД `lekalo_zhiide`).
- Production DB connection strings в локальной среде отсутствуют и не тестировались (**NOT TESTED**).
- `docker-entrypoint.sh`: миграции `npx prisma migrate deploy` запускаются **только** при явном `RUN_MIGRATIONS=true` (безопасное поведение — исключает неконтролируемые миграции при рестарте контейнера).

---

## 2. Аудит истории миграций (`prisma/migrations/`)

### 2.1. Стандартные директории Prisma (обнаруживаются `prisma migrate deploy`)
1. `prisma/migrations/0_init/migration.sql`
2. `prisma/migrations/20261204174200_task_48_full_bundle_all/migration.sql` (исправлено в TASK 49)

Проверка `npx prisma migrate status` на локальной PostgreSQL:
- `2 migrations found in prisma/migrations`
- `Database schema is up to date!`

### 2.2. Исторические плоские `.sql` файлы этапов 5–19 (РИСК!)
В директории `prisma/migrations/` присутствуют **7 плоских `.sql` файлов**, не оформленных в стандартную структуру `<timestamp>_<name>/migration.sql`:
1. `manual_password_reset_tokens.sql`
2. `stage_5_24_heights_and_formats.sql`
3. `stage_5_26_discount_from.sql`
4. `stage_7_cad_and_3d_models.sql`
5. `stage_7_1_cad_studio_annotations.sql`
6. `stage_8_production_ready_files.sql`
7. `stage_19_measurement_profiles.sql`

### 2.3. Риски `prisma migrate deploy` и конфликты `_prisma_migrations`
- **На чистой Production DB:** `npx prisma migrate deploy` применит **только** `0_init` и `20261204174200_task_48_full_bundle_all`, пропустив 7 плоских `.sql` файлов. В результате схема БД не совпадёт с `prisma/schema.prisma`, и запросы Prisma упадут с `P2022` (отсутствующие таблицы/колонки).
- **На существующей Production DB:** если схема ранее обновлялась через `prisma db push` или ручной SQL без записи в `_prisma_migrations`, `prisma migrate deploy` может попытаться заново применить `0_init` и упасть на уже существующих таблицах (требуется `prisma migrate resolve --applied` после сверки `_prisma_migrations`).
- **Миграция TASK 48 (`20261204174200_task_48_full_bundle_all`):** написана идемпотентно (`IF NOT EXISTS`, `DROP NOT NULL`, проверка существования constraints/indexes) и сохраняет полную обратную совместимость со старыми заказами (`OrderItem` / `CartItem` с `isFullBundle = false` и заполненным `productVariantId`).

---

## 3. Что требуется до Production-релиза БД

1. Снять полный `pg_dump` бэкап Production PostgreSQL.
2. Проверить таблицу `_prisma_migrations` в Production (read-only) и сверить наличие всех таблиц/колонок из 7 плоских `.sql` файлов.
3. Отдельной задачей оформить/консолидировать базовую историю миграций (либо выработать утверждённый runbook `prisma migrate resolve` + `prisma migrate deploy`) и проверить прогон на временной staging-копии БД.
