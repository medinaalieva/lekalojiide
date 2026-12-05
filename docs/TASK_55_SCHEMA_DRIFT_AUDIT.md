# TASK 55 — PRISMA SCHEMA DRIFT AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Режим проверки:** Read-Only (`npx prisma validate`, `npx prisma migrate diff --from-schema-datasource --to-schema-datamodel --exit-code`).

---

## 1. Валидность `prisma/schema.prisma`

- `npx prisma validate` → **PASS** (`The schema at prisma/schema.prisma is valid`).
- `datasource db`: `provider = "postgresql"`, `url = env("DATABASE_URL")`, `directUrl = env("DIRECT_URL")` (корректно поддерживает PgBouncer / pooled runtime URL + прямой URL для миграций).

---

## 2. Drift между локальной PostgreSQL (`16.15`) и `prisma/schema.prisma`

Выполнена read-only команда `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code` (код выхода `2` — обнаружено 2 некритичных расхождения дефолтов):
1. `measurement_profiles.id`: в БД `DEFAULT gen_random_uuid()` (из `stage_19_measurement_profiles.sql`), в `schema.prisma` — `@default(uuid())` (генерируется Prisma Client).
2. `measurement_profile_history.id`: в БД `DEFAULT gen_random_uuid()`, в `schema.prisma` — `@default(uuid())`.

Все ключевые модели (`User`, `Product`, `ProductVariant`, `CartItem`, `Order`, `OrderItem`, `Payment`, `PaymentWebhookEvent`, `DigitalFile`, `FileVersion`, `PurchaseEntitlement`, `ProductInstruction`) на локальной БД совпадают с `schema.prisma` по таблицам, колонкам, типам, nullable, уникальным ключам, индексам и FK.

---

## 3. Критический Drift между распознанными миграциями (`prisma migrate deploy`) и `schema.prisma`

- Prisma `migrate deploy` обнаруживает **только 2 директории**: `0_init` и `20261204174200_task_48_full_bundle_all`.
- **7 плоских `.sql` файлов этапов 5–19 игнорируются Prisma.**
- **Последствие:**
  - На **чистой БД** запуск `prisma migrate deploy` не создаст таблицы `password_reset_tokens`, `product_technical_drawings`, `product_technical_drawing_versions`, `product_models_3d`, `measurement_profiles`, `measurement_profile_history` и не добавит колонки `readiness_status`, `is_verified`, `pdf_page_count`, `pdf_version`, `discount_from`, `min_height`, `max_height`, `max_print_width`, `measurement_profile_id`.
  - В `stage_8_production_ready_files.sql` задан `is_verified BOOLEAN NOT NULL DEFAULT true`, тогда как в `schema.prisma` и Purchase Guard требуется `@default(false)` (при ручном накате старого SQL без проверки возможен дрейф дефолта!).

---

## 4. Механизмы запуска миграций и конкурентность (`Dockerfile` / `docker-entrypoint.sh`)

- `docker-entrypoint.sh` (строки 10–17): запускает `npx prisma migrate deploy` **только** при явном флаге `RUN_MIGRATIONS=true`.
- **Риск конкурентности:** если в Production одновременно стартуют несколько реплик backend с `RUN_MIGRATIONS=true`, возможна гонка `prisma migrate deploy`. Рекомендация: в Production держать `RUN_MIGRATIONS=false` на runtime-инстансах и выполнять миграции выделенным одноразовым job/release-шагом до старта новых реплик.
- Альтернативных автоматических механизмов миграции в `package.json` нет (`prisma:validate`, `prisma:generate`, `prisma:seed`).
