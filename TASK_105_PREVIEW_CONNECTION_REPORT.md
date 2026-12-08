# TASK 105 — NEON AND VERCEL PREVIEW CONNECTION REPORT

**Проект:** LEKALO ZHIIDE (`medinaalievait-1908/lekalojiide`)  
**Ветка / коммит:** `adilet/site-design` (`217a99bc0db15538ed6f7f3ea746a561cb47b91b`)  
**Дата:** 2026-12-07

---

## 1. Проверка прав и доступных интеграций

| Канал / инструмент | Результат | Причина |
|---|---|---|
| **Neon CLI / API** | **BLOCKED** | `neonctl` не установлен, локальных файлов авторизации (`~/.config/neonctl/credentials.json`, `~/.neon/credentials.json`) и `NEON_API_KEY` нет; проект БД находится в аккаунте владелицы (`medialieva04@gmail.com`). |
| **Vercel CLI / API** | **BLOCKED** | Локальный `Vercel CLI 68.6.0` авторизован под `adiletbaktybekov` (`adilet-baktybekovs-projects`); доступ к `medinaalievait-1908/lekalojiide` отсутствует (подтверждено в TASK 102). |
| **Плагины / внешние интеграции** | **BLOCKED** | Подключённых аккаунтов Neon/Vercel в плагинах нет. |

У разработчика **нет прав** создавать ветки Neon и изменять Preview Environment Variables в проекте владелицы. Ограничения не обходились; пароли не запрашивались; Production, БД и миграции не затрагивались.

---

## 2. Короткая инструкция для Медины (только 3 действия — 3 минуты)

*(Пароли и строки подключения в чат отправлять НЕ нужно — всё задаётся прямо в панелях Neon и Vercel.)*

1. **Neon Console** (`https://console.neon.tech` → проект `lekalojiide` → **Branches → Create Branch**):
   - Создать ветку **`preview-db`** от основной ветки **`main`**.
   - Открыть **`preview-db`** → **Connect**: скопировать **Pooled** строку (`DATABASE_URL`) и **Direct** строку без pooling (`DIRECT_URL`). *(Убедиться, что выбрана `preview-db`, а не `main`!)*
2. **Vercel Dashboard** (`https://vercel.com` → `medinaalievait-1908/lekalojiide` → **Settings → Environment Variables**):
   - Добавить **ТОЛЬКО для `Preview`** *(обязательно снять галочку с `Production`!)*:
     - `DATABASE_URL` = Pooled URL ветки `preview-db`
     - `DIRECT_URL` = Direct URL ветки `preview-db`
     - `JWT_SECRET` = случайная тестовая строка длиной ≥ 32 символа (если ещё не задана для `Preview`)
3. **Vercel Deployments**:
   - На последнем Preview-деплое ветки **`adilet/site-design`** (`217a99b`) нажать **`⋯` → Redeploy**.

---

## 3. Итоги TASK 105

- **Neon access:** `BLOCKED`
- **Vercel Preview settings access:** `BLOCKED`
- **Preview DB connection:** `BLOCKED`
- **Что выполнено самостоятельно:** проверены локальные Neon CLI/credentials/env, Vercel CLI и плагины; подтверждено отсутствие прав на аккаунты владелицы без повторения TASK 97–104; подготовлена минимальная 3-шаговая инструкция для Медины. Production, БД и миграции не затрагивались.
- **Что осталось владельцу:** создать ветку `preview-db` в Neon, прописать `DATABASE_URL`, `DIRECT_URL` (и `JWT_SECRET` при необходимости) **только для `Preview`** в Vercel и нажать **Redeploy** для Preview `217a99b`.
- **Следующий шаг для запуска админки:** сразу после Redeploy проверить `GET /health/ready` → `200 OK` (`database: connected`), применить 11 Prisma-миграций **только на тестовой ветке `preview-db`**, затем проверить вход администратора на `/login?redirect=%2Fadmin` → `/admin` и выход из аккаунта.
