# TASK 108 — PREVIEW DATABASE UNBLOCK (Инструкция для владелицы)

**Проект:** LEKALO ZHIIDE (`medinaalievait-1908/lekalojiide`)  
**Дата:** 2026-12-08  
**Статус:** **ОЖИДАНИЕ ДЕЙСТВИЯ ВЛАДЕЛИЦЫ (BLOCKED — доступов к Neon и Vercel владелицы у разработчика нет)**

> **Важно:** Пароли и строки подключения **не нужно** отправлять в чат — вы вставите их напрямую из Neon в Vercel. Рабочий сайт (`Production`) при этих действиях **не изменяется и не останавливается**.

---

## Шаг 1. Создайте отдельную тестовую ветку `preview-db` в Neon

1. Откройте **Neon Console**: [https://console.neon.tech](https://console.neon.tech) *(или через Vercel → проект `lekalojiide` → вкладка **Storage** → **Open in Neon**)*.
2. Откройте проект базы данных **`lekalojiide`**.
3. В левом меню нажмите **Branches** (Ветки) → кнопку **Create Branch** (Создать ветку).
4. Заполните:
   - **Branch name:** `preview-db`
   - **Parent branch:** `main` *(основная рабочая ветка — данные скопируются без влияния на сайт)*
   - **Include data:** `Current point in time`
5. Нажмите **Create**. Через 5–10 секунд появится ветка **`preview-db`**.

*(Попутно в левом меню **Settings → Billing / Restore** можно посмотреть тариф и глубину истории PITR — просто напишите текстом, например: «Free, 24 часа».)*

---

## Шаг 2. Где получить `DATABASE_URL` (Pooled) и `DIRECT_URL` (Direct)

1. В разделе **Branches** откройте именно ветку **`preview-db`** *(проверьте вверху экрана, что написано `preview-db`, а **НЕ `main`**!)*.
2. Нажмите кнопку **Connect** (Подключиться).
3. Скопируйте **две** строки подключения:
   - **Строка 1 — для `DATABASE_URL` (Pooled):**
     - Галочка **Connection pooling** должна быть **ВКЛЮЧЕНА** (в адресе хоста будет `-pooler`, например `ep-...-pooler...neon.tech`).
     - Нажмите **Copy** — это значение для **`DATABASE_URL`**.
   - **Строка 2 — для `DIRECT_URL` (Direct):**
     - **Снимите** галочку **Connection pooling** (слово `-pooler` исчезнет из адреса хоста).
     - Нажмите **Copy** — это значение для **`DIRECT_URL`**.

---

## Шаг 3. Добавьте переменные в Vercel (ТОЛЬКО `Environment = Preview`)

1. Откройте [https://vercel.com](https://vercel.com) (`medinaalievait-1908`) → проект **`lekalojiide`**.
2. Перейдите в **Settings → Environment Variables**.
3. Нажмите **Add New** и добавьте переменные, каждый раз отмечая **ТОЛЬКО галочку `Preview`** *(галочки `Production` и `Development` должны быть **СНЯТЫ**!)*:
   - **`DATABASE_URL`** → вставьте **Pooled** строку (с `-pooler`) от ветки `preview-db` → **Environment: ТОЛЬКО `Preview`** → **Save**.
   - **`DIRECT_URL`** → вставьте **Direct** строку (без `-pooler`) от ветки `preview-db` → **Environment: ТОЛЬКО `Preview`** → **Save**.
   - **`JWT_SECRET`** *(только если в списке ещё нет `JWT_SECRET` для `Preview`)* → вставьте любую случайную строку длиной не менее 32 символов (буквы и цифры, **не** копируйте ключ из Production) → **Environment: ТОЛЬКО `Preview`** → **Save**.
4. Перейдите во вкладку **Deployments**, найдите последний деплой ветки **`adilet/site-design`** (коммит `217a99b`), нажмите **`⋯` → Redeploy**.

---

## Шаг 4. Как проверить, что Production переменные НЕ изменились

В **Settings → Environment Variables** проверьте 3 пункта:
1. У добавленных вами строк (`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`) в колонке **Environments** указан значок **только `Preview`** (нет значка `Production`).
2. У старых строк со значком **`Production`** дата последнего изменения осталась прежней (вы их не редактировали).
3. Рабочий сайт `https://lekalojiide.vercel.app` открывается как обычно.

---

## Что будет сделано сразу после того, как вы напишете «Готово»

Как только вы выполните шаги 1–4 и сообщите об этом (плюс тариф/глубину PITR в Neon):
1. Я проверю `GET /health/ready` на Preview и подтвержу, что Preview подключён именно к изолированной `preview-db`, а не к Production.
2. Только после подтверждения изоляции выполню тест 11 Prisma-миграций **на `preview-db`** и проверю целостность БД.
3. Проведу проверку входа/выхода в `/admin` и полный Visual QA сайта на Preview.

*(Production, Production БД, платёжные настройки и режим `PAYMENT_GATEWAY=DISABLED` в рамках TASK 108 не изменялись.)*
