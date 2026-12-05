# TASK 59 — SQL EVIDENCE SCRIPT AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Артефакт:** `docs/production-evidence/01_production_readonly_audit.sql`  
**Статус скрипта:** **`PASS`** (подтверждён строго read-only характер и валидность всех 10 `SELECT`-проверок на локальной PostgreSQL `16.15`)

---

## 1. Подтверждение Read-Only безопасности

- Открытие транзакции: `BEGIN READ ONLY;`
- Ограничение времени выполнения: `SET LOCAL statement_timeout = '10s';`
- Завершение транзакции: `ROLLBACK;`
- Статический скан на `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `GRANT`, `REVOKE`: **`ZERO_WRITE_STATEMENTS_CONFIRMED`**.

---

## 2. Состав 10 подготовленных SQL-проверок (dry-run на локальной PostgreSQL `16.15` — 10/10 OK)

1. `CHECK_1_PG_IDENTITY`: `version()`, `server_version_num`, `current_database()`, `current_user`, `current_schema()`.
2. `CHECK_2_PRISMA_TABLE_EXISTS`: проверка наличия `_prisma_migrations` без её создания.
3. `CHECK_3_PRISMA_HISTORY`: `migration_name`, `checksum`, `started_at`, `finished_at`, `rolled_back_at`, `applied_steps_count`, классификация `APPLIED` / `FAILED_OR_INCOMPLETE` / `ROLLED_BACK`.
4. `CHECK_4_PRISMA_SUMMARY`: сводные счётчики применённых, незавершённых и откаченных миграций.
5. `CHECK_5_TABLES_MATRIX`: матрица наличия всех `43` ожидаемых таблиц (`EXISTS` / `MISSING`).
6. `CHECK_6_KEY_COLUMNS`: проверка ключевых колонок Bundle ALL (`cart_items`, `order_items`), `file_versions.is_verified` (вкл. `column_default`), `products`, `heights`, `formats`, `product_models_3d`, `garment_projects`.
7. `CHECK_7_CONSTRAINTS`: foreign keys и CHECK constraints (`cart_items_bundle_integrity_check`, `order_items_bundle_integrity_check` и др.).
8. `CHECK_8_INDEXES`: индексы `cart_items`, `order_items`, `purchase_entitlements`, `password_reset_tokens` (вкл. частичный уникальный индекс TASK 48).
9. `CHECK_9_EXTENSIONS`: список установленных расширений PostgreSQL (`pg_extension`).
10. `CHECK_10_UUID_FUNC`: проверка доступности встроенной функции `gen_random_uuid()`.
