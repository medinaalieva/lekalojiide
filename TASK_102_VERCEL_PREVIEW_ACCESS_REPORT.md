# TASK 102 — VERCEL PREVIEW ACCESS SELF-SERVICE REPORT

**Проект:** LEKALO ZHIIDE (`medinaalievait-1908/lekalojiide`)  
**Ветка / коммит:** `adilet/site-design` (`7b8f2d25312883d5437c1cf1203f68974bc4b0fc`)  
**Preview URL:** `https://lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app`  
**Дата:** 2026-12-07

---

## 1. Проверка доступных авторизованных инструментов

| Инструмент / канал | Результат проверки |
|---|---|
| **Vercel CLI (`Vercel CLI 68.6.0`)** | Авторизован как `adiletbaktybekov`. Единственная доступная команда — `adilet-baktybekovs-projects` (план `hobby`). |
| **Доступ к `medinaalievait-1908` / `lekalojiide`** | **НЕТ ПРАВ:** `vercel ls lekalojiide --scope medinaalievait-1908` → `Error: The specified scope does not exist`. Проект `lekalojiide` отсутствует в `adilet-baktybekovs-projects`. |
| **Подключённые плагины** | Подключённых Vercel-аккаунтов в плагинах нет. |
| **Браузерная сессия** | Вкладка браузера находится на `https://vercel.com/login` (не авторизована в `medinaalievait-1908`); Preview защищён **Vercel Deployment Protection** (подтверждено в TASK 101). |

---

## 2. Точная причина блокировки

**Отсутствие прав доступа (RBAC / владение аккаунтом Vercel):**
- Проект `lekalojiide` размещён в личном Vercel-аккаунте владелицы (`medinaalievait-1908`), к которому у локально авторизованного аккаунта `adiletbaktybekov` нет доступа.
- На Preview-деплоях включена **Vercel Deployment Protection**, поэтому открыть Preview или создать **Shareable Preview Link** через CLI/API без прав владельца невозможно.
- Повторные попытки с теми же ограничениями и обход защиты не выполнялись.

---

## 3. Что удалось сделать самостоятельно

- Проверены все доступные авторизованные каналы: локальный `Vercel CLI 68.6.0` (`whoami`, `teams ls`, `projects ls`, `--scope medinaalievait-1908`), плагины и состояние браузерной сессии.
- Точно установлена причина блокировки (отсутствие доступа `adiletbaktybekov` к scope `medinaalievait-1908`, а не техническая ошибка Preview).
- Все ограничения соблюдены: Production, Environment Variables, Deployment Protection, миграции, Git и биллинг не затрагивались; пароли и секреты не запрашивались.

---

## 4. Итоги TASK 102

- **Vercel access:** `BLOCKED` *(у `adiletbaktybekov` нет доступа к scope `medinaalievait-1908`)*
- **Preview access:** `BLOCKED` *(Vercel Deployment Protection → `https://vercel.com/login`)*
- **QA:** `BLOCKED`
- **Что удалось сделать самостоятельно:** проверены Vercel CLI, список команд/проектов, scope `medinaalievait-1908`, плагины и браузерная сессия; подтверждена точная причина блокировки без лишних повторных попыток.
- **Одно конкретное действие от владелицы:** открыть [https://vercel.com](https://vercel.com) (`medinaalievait-1908`) → проект **`lekalojiide`** → **Deployments** → последний Preview ветки **`adilet/site-design`** (коммит `7b8f2d2`) → нажать **Share** и прислать **Shareable Preview Link** *(только просмотр этого Preview, без передачи пароля и без отключения защиты)*.
