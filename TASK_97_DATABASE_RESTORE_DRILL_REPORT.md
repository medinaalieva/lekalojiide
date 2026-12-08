# TASK 97 — PRODUCTION DATABASE RESTORE DRILL REPORT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design` (HEAD `7b8f2d25312883d5437c1cf1203f68974bc4b0fc`)  
**Дата:** 2026-12-07  
**Итоговый вердикт:** **BLOCKED**  
**Можно ли безопасно планировать Production migration сейчас:** **НЕТ (до прохождения Restore Drill на реальной копии Production БД)**

---

## 1. Проверка наличия подтверждённого Production PostgreSQL Backup

| Проверка | Результат |
|---|---|
| Поиск файлов бэкапа (`*.dump`, `*.sql`, `*.bak`, `*.backup`, `*.sql.gz`) | Найден только `prisma/backup_lekalo_zhiide_stage8_pre.dump` (70 KB, `2026-11-27 00:40`) |
| Проверка метаданных `prisma/backup_lekalo_zhiide_stage8_pre.dump` (`pg_restore -l`) | **НЕ Production:** локальный dev-дамп (`PostgreSQL 16.15 (Homebrew)`, `dbname: lekalo_zhiide`, owner `user`, дата `2026-11-27`) |
| Доступ к Production `DATABASE_URL` / консоли БД владелицы | **Отсутствует** (локальный `.env` указывает только на `localhost:5432`) |
| Подтверждённый Production PostgreSQL backup | **ОТСУТСТВУЕТ (BLOCKED)** |

В соответствии с правилом безопасности TASK 97 (*«Если backup отсутствует, остановись и укажи, что нужно получить от владелицы»*):
- подмена Production-бэкапа локальным dev-дампом **не выполнялась**;
- восстановление и прогон миграций **остановлены до получения реального Production backup**;
- Production БД, миграции, реальные данные и код не затрагивались; секреты не раскрывались.

---

## 2. Готовность локальной временной среды PostgreSQL

Локальная изолированная среда **полностью готова** принять Production-дамп сразу после получения:
- Локальный PostgreSQL: `127.0.0.1:5432` — **принимает подключения**;
- Клиентские утилиты: `psql (PostgreSQL) 16.15 (Homebrew)`, `pg_restore (PostgreSQL) 16.15 (Homebrew)`.
*(Если Production PostgreSQL работает на мажорной версии > 16, потребуется совместимый `pg_restore` той же мажорной версии или изолированная временная ветка/инстанс у провайдера БД.)*

---

## 3. Что нужно получить от владелицы для выполнения Restore Drill

Для безопасного проведения TASK 97 (без прямого подключения к Production для записи) необходим **один из двух вариантов**:

### Вариант A (предпочтительный): Логический дамп Production БД
1. Актуальный сжатый дамп Production PostgreSQL, снятый в режиме **read-only**:
   ```bash
   STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
   BACKUP_FILE="lekalo-prod-pre-release-${STAMP}.dump"
   pg_dump --format=custom --no-owner --no-acl --compress=9 -f "${BACKUP_FILE}"
   shasum -a 256 "${BACKUP_FILE}" > "${BACKUP_FILE}.sha256"
   ```
   *(Параметры подключения передавать через переменные окружения `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`, `PGSSLMODE=require`, не в открытом виде.)*
2. Файл контрольной суммы `.sha256` рядом с дампом.
3. Мажорная версия сервера Production PostgreSQL (вывод `SHOW server_version;` или `pg_dump --version`).

### Вариант B (если Production БД в Neon / Managed PG): Изолированная временная ветка / клон
1. Создать отдельную **изолированную временную копию / branch** от Production БД (например, `restore-drill-task97`), полностью отделённую от Production endpoint.
2. Передать временный connection string **только от этой изолированной копии** (никогда не от Production).

### Дополнительно перед окном Production migration
- Подтвердить наличие автоматического **Snapshot / PITR** у провайдера Production PostgreSQL.

---

## 4. План действий сразу после получения Production backup

1. Проверить SHA-256 контрольную сумму дампа.
2. Восстановить дамп в **отдельную чистую временную БД** (`lekalo_prod_restore_drill_97`).
3. Проверить целостность таблиц, индексов и количества записей.
4. Выполнить `npx prisma migrate status` на временной БД.
5. Выполнить `npx prisma migrate deploy` на временной БД и отдельно проверить прохождение миграции `20261128120000_stages_6_to_15_homepage_and_cad_constructor` (а также всех последующих до `20261204185800_task_57_reconcile_is_verified_default`).
6. Проверить целостность основных таблиц, внешних ключей и связей после миграций.
7. Удалить временную БД после фиксации результатов.

---

## 5. Итог

- **Статус TASK 97:** **BLOCKED**
- **Можно ли безопасно планировать Production migration:** **НЕТ.** До получения подтверждённого Production PostgreSQL backup и успешного прохождения Restore Drill + тестового `prisma migrate deploy` (особенно миграции `20261128120000_stages_6_to_15_homepage_and_cad_constructor`) на временной копии Production БД запускать или планировать Production migration небезопасно.
