# TASK 98 — PRODUCTION DATABASE PROVIDER IDENTIFICATION REPORT

**Проект:** LEKALO ZHIIDE (`https://lekalojiide.vercel.app`)  
**Репозиторий:** `https://github.com/medinaalieva/lekalojiide`  
**Дата:** 2026-12-07  
**Режим:** строго read-only (без доступа к секретам, без изменений Production, без создания/удаления БД и без миграций)

---

## 1. Выявленный провайдер Production PostgreSQL

| Параметр | Фактический результат | Источник подтверждения |
|---|---|---|
| **Провайдер БД** | **Neon (Serverless PostgreSQL)** | Коммит в `origin/main`: `56c1ec85330f9e43aa6243fcfcefc2f46cb86f3d` (*«chore: configure Vercel Services and Neon»*, автор `Medina <medialieva04@gmail.com>`, `2026-11-15`), `prisma/schema.prisma` (`url = env("DATABASE_URL")` + `directUrl = env("DIRECT_URL")`), `.env.example` (*«для Neon / Serverless PostgreSQL»*) |
| **Платформа деплоя** | **Vercel Services** (`vercel.json`: Next.js `frontend` + Docker `backend`) | `vercel.json`, `GET https://lekalojiide.vercel.app/health/ready` → `{"status":"ready","database":{"status":"connected","provider":"postgresql"}}` |
| **Владелец / аккаунт управления** | Аккаунт владелицы **Medina** (`medialieva04@gmail.com` / GitHub `medinaalieva` / Vercel-проект `medinaalievait-1908/lekalojiide`) | Git-история `origin/main` и аудит TASK 85 / TASK 93 |
| **Другие провайдеры (Railway, Render, Fly.io)** | **Не используются** | Конфигурационных файлов (`render.yaml`, `railway.json`, `fly.toml`) в репозитории нет |
| **Примечание по Supabase** | **Не Production БД** | Упоминавшийся ранее домен `storage.supabase.co` использовался только для старого S3-хранилища картинок (позже заменён на Cloudflare R2) |

---

## 2. Проверка Environment Variable Names (без значений и URL)

| Переменная | Назначение (`prisma/schema.prisma`) | Локальный `.env` | Vercel Production (`medinaalievait-1908/lekalojiide`) |
|---|---|---|---|
| `DATABASE_URL` | Основное (pooled) подключение Runtime | `PRESENT` *(только `localhost:5432`)* | `PRESENT` *(подтверждено живым `/health/ready`: `postgresql connected`; значение скрыто)* |
| `DIRECT_URL` | Прямое (non-pooled) подключение для Prisma migrations | `PRESENT` *(только `localhost:5432`)* | `UNVERIFIED` *(проверить наличие в Vercel Project Settings → Environment Variables)* |

*(Доступ к панели Vercel и консоли Neon из локальной среды отсутствует — секреты, токены и URL не запрашивались и не выводились.)*

---

## 3. Где владелице открыть настройки (точные адреса)

1. **Vercel Dashboard:**
   - Войти на `https://vercel.com` под аккаунтом владелицы (`medinaalievait-1908` / GitHub `medinaalieva` / `medialieva04@gmail.com`).
   - Открыть проект **`lekalojiide`**.
   - Проверить вкладку **Storage** (или **Integrations → Neon**) — там отображается подключённая Neon БД и кнопка **Open in Neon**.
   - Проверить **Settings → Environment Variables** (раздел `Production`) — убедиться, что заданы `DATABASE_URL` и `DIRECT_URL` (и 7 переменных Cloudflare R2 из TASK 94).
2. **Neon Console:**
   - Открыть `https://console.neon.tech` (либо перейти напрямую через **Open in Neon** из Vercel Storage).
   - Выбрать проект базы данных **`lekalojiide`**.

---

## 4. Резервное копирование, Snapshots, PITR и Branching в Neon

| Возможность | Статус | Детали |
|---|---|---|
| **Встроенный PITR (Point-in-Time Restore)** | **Поддерживается провайдером Neon** *(фактический тариф/окно — `UNVERIFIED`, проверить в Neon Console → Settings → Restore)* | В Neon по умолчанию включена история изменений (PITR): на Free-тарифе обычно 6–24 ч, на платных тарифах (Launch/Scale) — 7–30 дней. |
| **Изолированный Database Branch / Clone** | **ДА, поддерживается нативно в Neon** | Neon позволяет создать мгновенную copy-on-write ветку (branch) от Production (`main`) за несколько секунд **без влияния и без нагрузки на живой Production**. |
| **Логический backup (`pg_dump`)** | **Поддерживается** | Можно безопасно снять `pg_dump --format=custom --no-owner --no-acl --compress=9` (желательно прямо с изолированного Neon branch, чтобы вообще не нагружать Production). |

---

## 5. Как безопасно получить копию для проверки миграций (без передачи секретов в чат)

1. **В Neon Console** (проект `lekalojiide`) открыть вкладку **Branches** → нажать **Create Branch**:
   - Parent branch: `main` (Production)
   - Branch name: `restore-drill-task97`
   - Data: `Current point in time` (или конкретный момент).
   *(Production при этом не изменяется и не останавливается.)*
2. **Проверить PITR** в Neon Console → **Settings → Restore** (зафиксировать доступное окно восстановления).
3. **Запустить проверку миграций ТОЛЬКО на изолированной ветке `restore-drill-task97`:**
   - Либо владелица запускает локально/в защищённой сессии `npx prisma migrate status` и `npx prisma migrate deploy` против `restore-drill-task97` (не Production!) и присылает **только текстовый вывод статуса миграций** (без URL и паролей);
   - Либо владелица снимает логический дамп `pg_dump --format=custom --no-owner --no-acl --compress=9` с ветки `restore-drill-task97` и передаёт файл дампа + `.sha256` по защищённому каналу (не через чат с паролями) для локального Restore Drill (TASK 97).
4. После проверки ветку `restore-drill-task97` можно безопасно удалить в Neon Console.
