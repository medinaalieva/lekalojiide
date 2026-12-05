# TASK 59 — PRODUCTION OWNER RUNBOOK AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Артефакт:** `docs/production-evidence/04_owner_runbook.md`

---

## Содержание подготовленной инструкции (9 шагов)

1. Безопасное подключение к Production PostgreSQL с read-only ролью.
2. Верификация, что подключение именно к Production (`current_database()`, `current_user`, `version()`).
3. Запуск `docs/production-evidence/01_production_readonly_audit.sql` (с обработкой случая отсутствующей `_prisma_migrations` без её создания).
4. Сохранение результатов `CHECK_1..CHECK_10` без секретов и без персональных данных.
5. Безопасная передача обезличенных результатов разработчику.
6. Сверка `migration_name` и `checksum` с `02_migration_checksum_manifest.md`.
7. Заполнение `03_backup_pitr_evidence.md`.
8. Проведение restore drill строго на отдельной staging-копии (никогда на живой Production DB).
9. Явный список запрещённых до согласования команд (`migrate deploy`, `migrate resolve`, `migrate reset`, `db push`, любые DDL/DML) и прямое предупреждение **не отправлять пароли и connection strings в чат**.
