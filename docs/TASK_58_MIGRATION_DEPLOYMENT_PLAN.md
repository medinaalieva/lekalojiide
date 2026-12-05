# TASK 58 — PRODUCTION MIGRATION DEPLOYMENT PLAN

**Проект:** LEKALO ZHIIDE  
**Статус документа:** Пошаговый регламент для будущего окна обслуживания (**ни один шаг в рамках TASK 58 не выполнялся**).

---

## 1. Pre-deployment Snapshot & Backup Confirmation
1. Подтвердить активный PITR и снять ручной `pg_dump --format=custom --no-owner` Production DB.
2. Проверить восстановление дампа на отдельной временной staging DB.
3. Убедиться, что на всех runtime-инстансах backend `RUN_MIGRATIONS=false`.

## 2. Read-only сверка Production `_prisma_migrations` и Checksums
1. Выполнить `SELECT migration_name, checksum, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY started_at;`.
2. Сверить `checksum` каждой применённой миграции с таблицей SHA-256 из `TASK_58_PRODUCTION_MIGRATION_HISTORY.md`.
3. **План остановки при несовпадении checksum:** если `checksum` для уже применённой миграции (например, `0_init`) НЕ совпадает с эталонным SHA-256 — **НЕМЕДЛЕННО ОСТАНОВИТЬСЯ**, не запускать `prisma migrate deploy` и не изменять `_prisma_migrations`, а провести ручной diff старой и новой версии SQL.

## 3. Проверка существующих таблиц и решение по каждой из 11 миграций
1. Проверить через `information_schema` наличие объектов миграций #1–#11 (список маркеров — в `TASK_57_PRODUCTION_RECONCILIATION_PLAN.md`).
2. Классифицировать каждую из 11 миграций:
   - **Уже в `_prisma_migrations` и checksum совпадает:** пропустить (уже учтена Prisma).
   - **Применялась вручную / через `db push` (100% таблиц/колонок/индексов уже есть, но записи в `_prisma_migrations` нет):** только после подтверждения 100% совпадения и репетиции на staging допустимо `npx prisma migrate resolve --applied <migration_name>`.
   - **Не применялась (например, #10 `20261204174200_task_48_full_bundle_all` и #11 `20261204185800_task_57_reconcile_is_verified_default`):** применять штатным `npx prisma migrate deploy` через `DIRECT_URL`.
3. **Когда `migrate resolve` категорически запрещён:** если хотя бы 1 таблица/колонка/индекс миграции отсутствует, имеет другой тип или состояние Production DB не проверено.

## 4. Репетиция и Rollback / Recovery Plan
1. Прогнать точную последовательность команд на staging-копии Production DB и проверить `npx prisma migrate status` (`Database schema is up to date!`).
2. Только после отдельного письменного согласования выполнить на Production через `DIRECT_URL` одним процессом.
3. **Rollback / Recovery (учитывая необратимость части DDL):** при ошибке остановить rollout новых реплик, **никогда** не запускать `prisma migrate reset`, и восстановить БД из pre-deployment снапшота / `pg_dump` (или PITR на момент до начала окна).
