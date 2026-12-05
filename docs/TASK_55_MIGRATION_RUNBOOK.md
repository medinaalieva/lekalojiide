# TASK 55 — PRODUCTION MIGRATION RUNBOOK (FUTURE EXECUTION PLAN)

**Проект:** LEKALO ZHIIDE  
**Статус документа:** План к исполнению **ТОЛЬКО** после отдельной задачи reconciliation 7 плоских `.sql` файлов и отдельного письменного разрешения владельца проекта.

---

## Пошаговый безопасный план обновления Production PostgreSQL

### Шаг 1. Подтверждение бэкапа и проверка восстановления
1. Снять свежий `pg_dump` Production DB в защищённое хранилище.
2. Проверить наличие автоматического снапшота / PITR у провайдера БД.
3. Развернуть снятый дамп на **изолированной staging/временной БД** и убедиться, что восстановление проходит без ошибок и количество строк в `users`, `products`, `orders`, `order_items`, `payments`, `purchase_entitlements` совпадает.

### Шаг 2. Read-only сверка Production migration history
На Production DB выполнить **только SELECT**:
1. Проверить содержимое `_prisma_migrations` (наличие `0_init`, отсутствие `rolled_back_at IS NULL AND finished_at IS NULL`).
2. Проверить фактическое наличие таблиц/колонок из 7 плоских `.sql` файлов этапов 5–19 (`password_reset_tokens`, `product_technical_drawings`, `product_models_3d`, `measurement_profiles`, `products.readiness_status`, `file_versions.is_verified` с проверкой дефолта `false`, `products.discount_from`, `heights.min_height`).

### Шаг 3. Отдельная задача Migration Reconciliation (ДО Production!)
1. Оформить недостающую историю 7 плоских `.sql` файлов в канонические директории Prisma (исправив дефолт `file_versions.is_verified` на `false` и выровняв `measurement_profiles.id` / `measurement_profile_history.id`), либо подготовить утверждённый baseline-план.
2. **Не** создавать фиктивные записи в `_prisma_migrations` вручную и **не** запускать `prisma migrate resolve` без подтверждённого списка фактически существующих в Production объектов.

### Шаг 4. Полная репетиция на Staging-копии Production DB
1. Прогнать утверждённую последовательность миграций (включая `20261204174200_task_48_full_bundle_all`) на staging-копии Production DB через `DIRECT_URL`.
2. Выполнить `npx prisma migrate status` (убедиться `Database schema is up to date!`) и `npx prisma migrate diff` (убедиться в отсутствии drift).
3. Прогнать smoke-проверки чтения старых `Order`, `OrderItem`, `Payment`, `PurchaseEntitlement` и `DigitalFile`.

### Шаг 5. План отката (Rollback / Recovery Plan)
- При любом сбое во время окна миграции:
  1. Немедленно остановить rollout новых реплик backend.
  2. Не выполнять `prisma migrate reset`.
  3. Восстановить Production DB из подтверждённого pre-migration снапшота / `pg_dump` (Шаг 1) либо выполнить точечный аддитивный откат по согласованному плану.

### Шаг 6. Получение отдельного разрешения и выполнение в окне обслуживания
1. Получить явное разрешение на Production migration.
2. Убедиться, что на runtime-инстансах `RUN_MIGRATIONS=false` (исключить параллельный запуск миграций несколькими репликами).
3. Выполнить миграцию **одним** выделенным процессом через `DIRECT_URL`, проверить `prisma migrate status`, `/health/ready` и контрольные read-only выборки.
