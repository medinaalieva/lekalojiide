# TASK 55 — BACKUP, RECOVERY & POOLING AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Режим проверки:** Read-Only Audit (production backups и настройки хранения не создавались и не изменялись).

---

## 1. Статус резервного копирования и инфраструктуры БД

| Параметр | Статус в аудите | Комментарий |
| --- | --- | --- |
| Backup strategy (Production) | **`NOT VERIFIED`** | Нет read-only доступа к панели провайдера Production PostgreSQL (Supabase / managed Postgres) из локальной песочницы |
| Point-in-Time Recovery (PITR) | **`NOT VERIFIED`** | Требуется подтверждение тарифа и активности PITR у провайдера БД перед миграцией |
| Retention policy | **`NOT VERIFIED`** | Требуется подтвердить срок хранения ежедневных снапшотов (рекомендуется >= 7–30 дней) |
| Проверенный тест восстановления (restore drill) | **`NOT VERIFIED`** | Необходимо подтвердить возможность восстановления из `pg_dump` на тестовой БД |
| Роли БД и минимальные права | **`NOT VERIFIED`** | Runtime-подключение (`DATABASE_URL`) и миграционное подключение (`DIRECT_URL`) разделены в `prisma/schema.prisma`, но фактические права ролей в Production не проверены |
| Connection pooling | **CONFIGURED IN SCHEMA** | `prisma/schema.prisma` корректно использует `url = env("DATABASE_URL")` (pooled) и `directUrl = env("DIRECT_URL")` (direct non-pooled для Prisma CLI) |

---

## 2. Обязательные подтверждения перед любой будущей Production-миграцией

1. Свежий логический бэкап `pg_dump --format=custom --no-owner` непосредственно перед окном миграции + подтверждение его ненулевого размера и успешного тестового восстановления на staging/временной БД.
2. Подтверждение автоматического снапшота / PITR в панели провайдера Production PostgreSQL.
3. Подтверждение, что `DIRECT_URL` (прямое соединение без PgBouncer transaction pooling) используется для выполнения DDL-миграций.
4. Письменное разрешение владельца проекта на проведение окна обслуживания.
