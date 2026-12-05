# TASK 64 — Production PostgreSQL DBA Handoff & Read-only Evidence Package

**Проект:** LEKALO ZHIIDE  
**Дата подготовки:** 2026-12-05  
**Ветка:** `adilet/site-design`  
**Аудитория:** Владелец Production-инфраструктуры / DBA PostgreSQL  
**Режим:** Строго **READ-ONLY** сбор доказательств. Никаких миграций, DDL/DML или изменений Production DB не выполнять.

> **КРИТИЧЕСКОЕ ПРАВИЛО БЕЗОПАСНОСТИ:** Никогда не отправляйте в чат, тикеты или документы пароли, токены, `DATABASE_URL`, `DIRECT_URL`, connection strings или персональные данные пользователей (email, имена, телефоны). Передавайте только системные метаданные схемы, `_prisma_migrations` и факты резервного копирования.

---

## 1. Требуемая версия PostgreSQL и расширения

- **Целевая версия:** PostgreSQL **16.x** (локальный эталон проверки TASK 57–64: PostgreSQL `16.15`; минимально допустимая версия — PostgreSQL `14+` с нативной функцией `gen_random_uuid()`).
- **Схема:** `public`.
- **Обязательные функции:** `gen_random_uuid()` (`CHECK_10_UUID_FUNC` должен вернуть `true`).
- **Кодировка:** `UTF8`.

---

## 2. Список 11 канонических Prisma-миграций и эталонные SHA-256 checksums

Контрольные суммы вычислены алгоритмом **SHA-256** от точного байтового содержимого `prisma/migrations/<migration_name>/migration.sql` (совпадают 100% с TASK 57, TASK 58 и `02_migration_checksum_manifest.md`):

| # | Migration ID (`migration_name`) | Эталонный SHA-256 (`migration.sql`) | Ключевые объекты |
|---:|---|---|---|
| 1 | `0_init` | `1447634e0d0382b4f663c13fd5dcb6acad557f9eba8ff5beae4b7d77f4bb3ac6` | 23 базовые таблицы (`users`, `products`, `product_variants`, `orders`, `payments`, `purchase_entitlements` и др.) |
| 2 | `20261126100100_manual_password_reset_tokens` | `8973fffc9539a8c1d3f0f8c42e3d7dcccce4ed6e30b3a6ad75c46814b3aa300c` | Таблица `password_reset_tokens`, индексы и FK на `users` |
| 3 | `20261126100200_stage_5_24_heights_and_formats` | `ef1c57bf69635940b018c5fb42aeb089fb2c361b189d624cb83ae49c4c61575a` | Колонки `heights.min_height`, `heights.max_height`, `heights.is_active`, `formats.max_print_width`, `formats.is_active` |
| 4 | `20261126100300_stage_5_26_discount_from` | `431ba6ac3b8e45d533baee03299c3325ec39d0238e2ade5bee11628f7c4b4d42` | Колонка `products.discount_from` |
| 5 | `20261126220500_stage_7_cad_and_3d_models` | `3fd9ef7a0bc38333447dea91ceb8c4587c44861db2cf522f6ed4431c206a33dc` | Таблицы `product_technical_drawings`, `product_models_3d` |
| 6 | `20261126235400_stage_7_1_cad_studio_annotations` | `bbae85fd169534d3e564556e0dbdeea3d1af984fd4b62a6de7d317de76e9ba5f` | Таблица `product_technical_drawing_versions`, колонки аннотаций |
| 7 | `20261127004000_stage_8_production_ready_files` | `76144feec1aec8fdbed275ac7f87449fa0bae85d7273671013969db3ebdc4143` | `products.readiness_status`, `file_versions.is_verified`, `pdf_page_count`, `pdf_version`, `product_models_3d.is_demo` |
| 8 | `20261128120000_stages_6_to_15_homepage_and_cad_constructor` | `9576605c39f68220b5de23a662acce5d382c78ee86979882f35757eaafead9fc` | 13 таблиц Homepage и CAD-конструктора (`homepage_config`, `garment_projects`, `pattern_pieces` и др.), `Role.CONSTRUCTOR`, `products.bundle_price`, `has_bundle_option` |
| 9 | `20261201141500_stage_19_measurement_profiles` | `c59e4b7b87d4f7c2afaa404e0ea1cbdefec128c675985ae22a248fabe330b12b` | `measurement_profiles`, `measurement_profile_history`, `garment_projects.measurement_profile_id` |
| 10 | `20261204174200_task_48_full_bundle_all` | `ed3abb125d8486dd06aa3ad0bee08090a8e720bcd0b22c8d3c702e1fb8e3d75c` | Bundle ALL: nullable `product_variant_id`, `product_id`, `is_full_bundle`, `CHECK` constraints и partial unique index |
| 11 | `20261204185800_task_57_reconcile_is_verified_default` | `9ed741971439c24aaceeaf7b0357781c8ed36b01a506ffd1626476e4f3298ff9` | `ALTER TABLE file_versions ALTER COLUMN is_verified SET DEFAULT false` |

---

## 3. Read-only SQL-запросы для DBA

Основной готовый скрипт находится в `docs/production-evidence/01_production_readonly_audit.sql` (содержит `BEGIN READ ONLY;`, `SET LOCAL statement_timeout = '10s';`, 10 `SELECT`-проверок и завершающий `ROLLBACK;`).

Ниже приведена разбивка по ключевым проверкам:

### 3.1. Проверка `_prisma_migrations` (`CHECK_2`, `CHECK_3`, `CHECK_4`)
```sql
BEGIN READ ONLY;
SET LOCAL statement_timeout = '10s';

SELECT EXISTS (
  SELECT 1 FROM information_schema.tables
  WHERE table_schema = 'public' AND table_name = '_prisma_migrations'
) AS has_prisma_migrations_table;

SELECT migration_name, checksum, started_at, finished_at, rolled_back_at, applied_steps_count,
  CASE
    WHEN rolled_back_at IS NOT NULL THEN 'ROLLED_BACK'
    WHEN finished_at IS NULL THEN 'FAILED_OR_INCOMPLETE'
    ELSE 'APPLIED'
  END AS migration_state
FROM _prisma_migrations
ORDER BY started_at ASC;

SELECT
  COUNT(*) AS total_rows,
  COUNT(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) AS applied_count,
  COUNT(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL) AS failed_or_incomplete_count,
  COUNT(*) FILTER (WHERE rolled_back_at IS NOT NULL) AS rolled_back_count
FROM _prisma_migrations;

ROLLBACK;
```

### 3.2. Проверка фактической схемы, 43 таблиц и ключевых индексов (`CHECK_5`, `CHECK_8`)
- `CHECK_5_TABLES_MATRIX` проверяет наличие всех **43** ожидаемых таблиц (`_prisma_migrations` + 42 бизнес-таблицы) в схеме `public`.
- `CHECK_8_INDEXES` выводит все индексы (`pg_indexes`) на `cart_items`, `order_items`, `purchase_entitlements`, `password_reset_tokens`.

### 3.3. Проверка Bundle ALL constraints и индексов (`CHECK_6`, `CHECK_7`, `CHECK_8`)
Необходимо подтвердить наличие (либо запланированное применение в миграции #10):
- `cart_items`: `product_variant_id` (`is_nullable = 'YES'`), `product_id` (`uuid`), `is_full_bundle` (`boolean`, default `false`);
- `order_items`: `product_variant_id` (`is_nullable = 'YES'`), `product_id` (`uuid`), `is_full_bundle` (`boolean`, default `false`);
- `CHECK` constraint на `cart_items` (`is_full_bundle = false AND product_variant_id IS NOT NULL` OR `is_full_bundle = true AND product_id IS NOT NULL AND product_variant_id IS NULL`);
- `CHECK` constraint на `order_items`;
- Partial Unique Index `cart_items_cart_product_full_bundle_key` (`WHERE is_full_bundle = true`) и составные индексы `cart_items_cart_id_product_id_is_full_bundle_idx`, `order_items_product_id_is_full_bundle_idx`.

### 3.4. Проверка `file_versions.is_verified DEFAULT false` (`CHECK_6`)
```sql
BEGIN READ ONLY;
SET LOCAL statement_timeout = '10s';
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'file_versions' AND column_name = 'is_verified';
ROLLBACK;
```
Ожидаемое значение после миграции #11: `column_default = 'false'`, `is_nullable = 'NO'`.

---

## 4. Требования к PITR, резервной копии и тестовому восстановлению

| Требование | Минимальный критерий готовности |
|---|---|
| **PITR (Point-in-Time Recovery)** | Включён непрерывный WAL-архив / PITR с окном восстановления не менее `7 дней` (или документированное окно провайдера Managed PG / Neon / Supabase). |
| **Свежая резервная копия** | Автоматический или ручной full snapshot / logical `pg_dump` непосредственно перед окном миграции (давность `< 24 ч`, перед `deploy` — `< 1 ч`). |
| **Тестовое восстановление (Restore Drill)** | Документально подтверждённый успешный тест восстановления backup на **изолированной staging/временной БД** (проверка целостности таблиц, индексов и контрольного числа строк — **наличие файла бэкапа без restore drill НЕ засчитывается**). |

---

## 5. Список подтверждений от DBA

1. Вывод всех 10 блоков `docs/production-evidence/01_production_readonly_audit.sql` (без секретов и PII).
2. Заполненная таблица сверки 11 checksums (`docs/production-evidence/02_migration_checksum_manifest.md`).
3. Заполненный чек-лист резервного копирования и restore drill (`docs/production-evidence/03_backup_pitr_evidence.md`).
4. Подписанная (одобренная) форма отчёта DBA (раздел 6 ниже).

---

## 6. Форма отчёта DBA (шаблон для заполнения)

*Заполняется владельцем Production / DBA. Пароли, токены и connection strings НЕ указывать.*

| Поле отчёта | Значение (заполняется DBA) |
|---|---|
| **PostgreSQL version** (`version()`, `server_version_num`) | `[PENDING]` |
| **Migration count** (всего строк в `_prisma_migrations`) | `[PENDING]` |
| **Applied migration IDs** (список `migration_name` со статусом `APPLIED`) | `[PENDING]` |
| **Checksum match** (`ALL MATCH` / `MISMATCH: <список>` / `NO_TABLE`) | `[PENDING]` |
| **Missing migrations** (какие из 11 канонических отсутствуют в `_prisma_migrations`) | `[PENDING]` |
| **Failed migrations** (строки с `finished_at IS NULL` или `rolled_back_at IS NOT NULL`) | `[PENDING]` |
| **Database schema comparison** (`43/43` таблиц, Bundle ALL constraints, `is_verified` default) | `[PENDING]` |
| **PITR status** (`ENABLED` + окно восстановления / `DISABLED`) | `[PENDING]` |
| **Backup timestamp** (UTC дата и время последнего успешного backup) | `[PENDING]` |
| **Restore drill date** (UTC дата последнего успешного тестового восстановления на staging) | `[PENDING]` |
| **Restore verification** (`PASSED` + ссылка на тикет/протокол / `NOT DONE`) | `[PENDING]` |
| **DBA approval** (Имя / роль / дата UTC / статус `APPROVED FOR STAGING` или `HOLD`) | `[PENDING]` |
