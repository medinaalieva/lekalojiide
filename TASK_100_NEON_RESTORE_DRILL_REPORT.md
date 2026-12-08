# TASK 100 — NEON RESTORE DRILL EXECUTION READINESS REPORT

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-07  
**Основание:** TASK 97, TASK 98, TASK 99

---

## 1. Проверка готовности (без повторения предыдущих аудитов)

| Проверка | Статус | Детали |
|---|---|---|
| Провайдер Production БД (TASK 98) | **ОПРЕДЕЛЁН** | **Neon Serverless PostgreSQL** (аккаунт владелицы `medialieva04@gmail.com` / Vercel `medinaalievait-1908/lekalojiide`) |
| Инструкция для владелицы (TASK 99) | **ГОТОВА** | `TASK_99_NEON_RESTORE_BRANCH_GUIDE.md` |
| Локальная среда (`psql` / `pg_restore` 16.15, `prisma`) | **ГОТОВА** | Готова принять дамп или подключиться к изолированной ветке |
| Ветка `restore-drill-task97` в Neon | **НЕ ПОДТВЕРЖДЕНА** | Нет доступа к Neon Console владелицы |
| Временный безопасный доступ к `restore-drill-task97` | **ОТСУТСТВУЕТ** | Локальных файлов/переменных `RESTORE_DRILL` / `NEON_*` не обнаружено (`.env` не менялся с 27 ноября, указывает только на `localhost:5432`) |

В соответствии с ограничениями TASK 100:
- ветка самостоятельно не создавалась;
- миграции не запускались;
- Production, Vercel, Git и данные не затрагивались;
- фиктивные проверки не выполнялись.

---

## 2. Короткое сообщение для владелицы (готово к отправке)

> Медина, привет! Чтобы безопасно проверить обновления базы данных сайта **не трогая рабочий сайт**, нужно сделать 3 коротких шага в Neon (займёт 3–5 минут, подробная инструкция в файле `TASK_99_NEON_RESTORE_BRANCH_GUIDE.md`):
>
> 1. Открой **Neon Console** (`https://console.neon.tech` или из Vercel → проект `lekalojiide` → **Storage → Open in Neon**).
> 2. В **Settings** посмотри текущий тариф и глубину истории восстановления (**PITR / Restore**).
> 3. В разделе **Branches** нажми **Create Branch** от основной ветки **`main`** с именем **`restore-drill-task97`** (рабочий сайт при этом не остановится и не изменится).
>
> **Сообщи, пожалуйста, два результата:**
> 1. Тариф Neon и глубину истории PITR (например: «Free, 24 часа»).
> 2. Подтверждение, что ветка `restore-drill-task97` создана — и передай временную строку подключения **только от ветки `restore-drill-task97`** через одноразовую защищённую ссылку (Bitwarden Send / OneTimeSecret / 1Password — **не отправляй пароль или `DATABASE_URL` в обычный чат**).

---

## 3. Что будет выполнено сразу после получения доступа к `restore-drill-task97`

1. Подключение **только** к изолированной ветке `restore-drill-task97` (проверка, что endpoint != Production).
2. Определение версии PostgreSQL (`SELECT version();`).
3. Read-only проверка `npx prisma migrate status` на `restore-drill-task97`.
4. Снятие резервной копии (`pg_dump --format=custom`) с `restore-drill-task97` + проверка SHA-256 и тестовое восстановление в локальную временную БД.
5. Тестовый прогон `npx prisma migrate deploy` **только на `restore-drill-task97`** (включая проверку `20261128120000_stages_6_to_15_homepage_and_cad_constructor`) и проверка основных таблиц и связей.

---

## 4. Итог

- **RESTORE DRILL:** **BLOCKED**
- **MIGRATION TEST:** **BLOCKED**
- **Production затронут:** **NO**
- **Следующий конкретный шаг:** отправить владелице сообщение из раздела 2, дождаться создания ветки `restore-drill-task97`, информации о тарифе/PITR и передачи временного доступа к `restore-drill-task97` через защищённый одноразовый канал.
