# TASK 104 — PREVIEW DATABASE CONNECTION PREPARATION REPORT

**Проект:** LEKALO ZHIIDE (`medinaalievait-1908/lekalojiide`)  
**Ветка / коммит:** `adilet/site-design` (`217a99bc0db15538ed6f7f3ea746a561cb47b91b`)  
**Preview URL:** `https://lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app`  
**Дата:** 2026-12-07

---

## 1. Статус актуального Preview deployment (`217a99b`)

- **Backend runtime (`GET /health`):** **`HTTP 200 OK`** (`status: "ok"`, `service: "lekalo-zhiide-backend"`).
- **Frontend (`/`, `/admin`, `/login`):** **`HTTP 200 OK`** (защита `/admin` для неавторизованных работает).
- **Изоляция от Production БД:** **`PASS`** — по живому ответу `GET /health/ready` (`503`, `database.status: "disconnected"`, `Environment variable not found: DATABASE_URL`) подтверждено, что **Preview НЕ использует Production `DATABASE_URL`** и полностью изолирован от рабочей БД.

---

## 2. Матрица Preview Environment Variables (без раскрытия секретов)

*(Локальный `Vercel CLI` авторизован под `adiletbaktybekov` и не имеет доступа к scope `medinaalievait-1908`, поэтому статус определён по живому диагностическому ответу `GET /health/ready` Preview и коду `prisma/schema.prisma`.)*

| Переменная | Статус в Preview | Необходимость для входа и работы Preview |
|---|---|---|
| `DATABASE_URL` | **MISSING** *(подтверждено `/health/ready`)* | **ОБЯЗАТЕЛЬНО** — pooled URL **отдельной** тестовой ветки Neon (НЕ Production!) |
| `DIRECT_URL` | **MISSING / UNVERIFIED** | **ОБЯЗАТЕЛЬНО** — direct (non-pooled) URL той же тестовой ветки Neon (для `prisma migrate deploy`) |
| `JWT_SECRET` | **UNVERIFIED** | **ОБЯЗАТЕЛЬНО** — отдельная тестовая строка длиной ≥ 32 символа (иначе `login()` отклонит подпись JWT в `NODE_ENV=production`) |
| `RUN_MIGRATIONS` | **UNSET (безопасно по умолчанию)** | Не задавать постоянно; включать `true` только осознанно или прогонять `prisma migrate deploy` отдельно против тестовой ветки |
| `STORAGE_DRIVER` / `R2_*` | **NOT SET (`mock` fallback)** | Опционально для Preview (после `217a99b` backend стартует без падения; позже можно подключить отдельные Staging R2-бакеты) |
| `PAYMENT_GATEWAY` / `FREEDOM_PAY_*` | **NOT SET (`MOCK` fallback)** | Опционально для Preview (безопасный режим без реальных платежей) |
| `RESEND_API_KEY` | **NOT SET (`CONSOLE` fallback)** | Опционально для Preview (письма не отправляются реальным пользователям) |

---

## 3. Точная пошаговая инструкция подключения отдельной Neon Preview DB (для владелицы)

> **Правило безопасности:** никогда не выбирать галочку `Production` при редактировании тестовых переменных и никогда не вставлять в Preview строку подключения от основной ветки `main`!

### Шаг 1. Создать изолированную тестовую ветку в Neon
1. Открыть **Neon Console** (`https://console.neon.tech` или из Vercel → `lekalojiide` → **Storage → Open in Neon**).
2. Перейти в **Branches → Create Branch**:
   - **Branch name:** `preview-db` *(или использовать `restore-drill-task97`, если уже создана по TASK 99)*;
   - **Parent branch:** `main` (текущая копия схемы и пользователей, **без влияния на Production**).
3. Открыть созданную ветку `preview-db` → нажать **Connect**:
   - скопировать **Pooled connection string** (с `-pooler` в хосте) → это будет `DATABASE_URL`;
   - снять галочку *Connection pooling* и скопировать **Direct connection string** (без `-pooler`) → это будет `DIRECT_URL`.
   - **Проверить глазами:** имя ветки в заголовке — `preview-db` (НЕ `main`), хост отличается от Production!

### Шаг 2. Добавить переменные ТОЛЬКО для окружения `Preview` в Vercel
1. Открыть **Vercel Dashboard** (`medinaalievait-1908/lekalojiide`) → **Settings → Environment Variables**.
2. Добавить 3 переменные, отметив **ТОЛЬКО галочку `Preview`** *(снять `Production` и `Development`!)*:
   - `DATABASE_URL` = Pooled URL ветки `preview-db`
   - `DIRECT_URL` = Direct URL ветки `preview-db`
   - `JWT_SECRET` = отдельная случайная строка длиной ≥ 32 символа (например, результат `openssl rand -hex 32`) — только если `JWT_SECRET` ещё не задан для `Preview`.
3. Сохранить и перейти в **Deployments** → последний деплой ветки `adilet/site-design` (`217a99b`) → **⋯ → Redeploy**.

---

## 4. Безопасный порядок применения 11 Prisma migrations (ТОЛЬКО на тестовой ветке `preview-db`)

В `docker-entrypoint.sh` миграции **не запускаются автоматически**, пока не задано `RUN_MIGRATIONS=true`. После подключения тестовой ветки выполнить в строгом порядке (ТОЛЬКО против `preview-db`, никогда не против Production):

1. **Проверить статус миграций (read-only):**
   ```bash
   npx prisma migrate status
   ```
   Убедиться, что подключение идёт именно к хосту тестовой ветки `preview-db`, и зафиксировать, какие из 11 миграций уже применены (ожидается `0_init`).
2. **Применить ожидающие миграции одним процессом через `DIRECT_URL`:**
   ```bash
   npx prisma migrate deploy
   ```
   Точная последовательность 11 канонических миграций в `prisma/migrations/`:
   1. `0_init`
   2. `20261126100100_manual_password_reset_tokens`
   3. `20261126100200_stage_5_24_heights_and_formats`
   4. `20261126100300_stage_5_26_discount_from`
   5. `20261126220500_stage_7_cad_and_3d_models`
   6. `20261126235400_stage_7_1_cad_studio_annotations`
   7. `20261127004000_stage_8_production_ready_files`
   8. `20261128120000_stages_6_to_15_homepage_and_cad_constructor` *(проверить отдельно: содержит `CREATE TYPE` / `DROP CONSTRAINT` / `DROP INDEX` без `IF EXISTS`)*
   9. `20261201141500_stage_19_measurement_profiles`
   10. `20261204174200_task_48_full_bundle_all`
   11. `20261204185800_task_57_reconcile_is_verified_default`
3. **Повторно проверить статус и `/health/ready`:**
   - `npx prisma migrate status` → `Database schema is up to date!`
   - `GET https://lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app/health/ready` → **`HTTP 200 OK`** (`database.status: "connected"`).
4. **Проверить вход в админ-панель** (`/login?redirect=%2Fadmin` → `/admin` → выход).

---

## 5. Итоги TASK 104

- **Preview deployment:** `PASS` *(после `217a99b` `/health` отвечает `200 OK`, frontend и защита `/admin` работают)*
- **Preview DB:** `BLOCKED` *(в Vercel `Preview` отсутствуют `DATABASE_URL` и `DIRECT_URL`)*
- **Production isolation:** `PASS` *(подтверждено: Preview не подключён к Production `DATABASE_URL`; Production, его переменные и БД не затрагивались)*
- **Какие действия Antigravity выполнил самостоятельно:**
  - Проверен актуальный Preview deployment (`217a99b`) и живой статус переменных окружения через `/health/ready` без раскрытия секретов.
  - Подтверждена полная изоляция Preview от Production `DATABASE_URL`.
  - Проверены 11 каталогов `prisma/migrations/` и защитный флаг `RUN_MIGRATIONS=true` в `docker-entrypoint.sh`.
  - Подготовлена точная инструкция подключения отдельной Neon Preview DB и безопасный порядок применения миграций.
  - Фиктивный администратор не создавался, миграции без тестового подключения не запускались.
- **Что конкретно требуется от владелицы:**
  1. Создать в **Neon Console** изолированную ветку `preview-db` (или `restore-drill-task97`) от `main`.
  2. В **Vercel (`medinaalievait-1908/lekalojiide` → Settings → Environment Variables)** добавить **ТОЛЬКО для `Preview`** переменные `DATABASE_URL` (pooled), `DIRECT_URL` (direct) от этой тестовой ветки и тестовый `JWT_SECRET` (≥ 32 символов, если не задан).
  3. Выполнить **Redeploy** последнего Preview ветки `adilet/site-design` (`217a99b`) и подтвердить готовность к прогону миграций на тестовой ветке и проверке входа в `/admin`.
