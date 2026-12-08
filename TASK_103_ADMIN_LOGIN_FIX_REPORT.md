# TASK 103 — FIX ADMIN LOGIN IN VERCEL PREVIEW REPORT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Commit исправления:** `217a99bc0db15538ed6f7f3ea746a561cb47b91b`  
**Preview URL:** `https://lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app`  
**Дата:** 2026-12-07

---

## 1. Воспроизведение и выявленные причины

### Причина №1 (КОД — УСТРАНЕНА в `217a99b`): падение Backend при старте в Preview (`500 FUNCTION_INVOCATION_FAILED`)
- До исправления **каждый** backend-маршрут в Preview (`/health`, `/health/ready`, `/api/v1/catalog/*`, `POST /api/v1/auth/login`) возвращал **`HTTP 500 FUNCTION_INVOCATION_FAILED`** (`x-vercel-error: FUNCTION_INVOCATION_FAILED`), а форма входа показывала `Некорректный ответ сервера (500)`.
- **Механизм сбоя:** `Dockerfile` задаёт `ENV NODE_ENV=production` для всех контейнерных деплоев, включая Vercel Preview (`VERCEL_ENV=preview`). При старте `NestFactory.create(AppModule)` модули `PaymentsModule` и `StorageModule` проверяли только `NODE_ENV === "production"` и аварийно завершали процесс (`PAYMENT_MOCK_FORBIDDEN_IN_PRODUCTION` / `STORAGE_UNCONFIGURED_IN_PRODUCTION`), если в Preview не заданы боевые ключи FreedomPay и R2.
- **Связанная проблема CORS/CSRF:** `src/config/http.config.ts` добавлял `VERCEL_PROJECT_PRODUCTION_URL` и `VERCEL_URL`, но не добавлял `VERCEL_BRANCH_URL` (`lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app`), что блокировало бы `POST /api/v1/auth/refresh`, `logout` и `/api/v1/admin/*` с `403 CSRF_VIOLATION`.

### Причина №2 (ИНФРАСТРУКТУРА VERCEL PREVIEW — ТРЕБУЕТСЯ ДЕЙСТВИЕ ВЛАДЕЛИЦЫ): отсутствует `DATABASE_URL` в Preview
- После исправления падения контейнера Backend успешно запустился (`GET /health` → **`HTTP 200 OK`**), но все запросы к БД возвращают точную ошибку Prisma:
  - `GET /health/ready` → **`HTTP 503`** (`database.status: "disconnected"`, `Environment variable not found: DATABASE_URL`)
  - `POST /api/v1/auth/login` → **`HTTP 500`** (`Environment variable not found: DATABASE_URL` в `prisma.user.findUnique()`)
- В проекте `medinaalievait-1908/lekalojiide` для окружения **Preview** не настроена переменная `DATABASE_URL` (и, вероятно, `DIRECT_URL` / `JWT_SECRET`).

---

## 2. Что исправлено в коде (`adilet/site-design`, commit `217a99b`)

| Файл | Исправление |
|---|---|
| `src/modules/payments/payments.module.ts` | Введена проверка `isStrictProd = env.NODE_ENV === "production" && env.VERCEL_ENV !== "preview"`: в реальном Production fail-closed остаётся 100% строгим, а в Vercel Preview backend запускается без падения при отсутствии боевых ключей FreedomPay. |
| `src/modules/storage/storage.module.ts` | Аналогично: реальный Production остаётся строго fail-closed (запрет `mock`/`local`/`vfs` и неконфигурированного хранилища), а в Vercel Preview backend запускается без падения при отсутствии R2-ключей. |
| `src/config/http.config.ts` | В `getAllowedOrigins()` добавлена поддержка `VERCEL_BRANCH_URL` (с запретом `localhost` в `NODE_ENV=production`) для корректной работы CORS/CSRF на branch Preview URL. |
| `tests/task-103-preview-admin-login.test.ts` | Добавлены 3 теста: запуск в `VERCEL_ENV=preview`, сохранение строгого fail-closed в реальном Production (`VERCEL_ENV=production` и без `VERCEL_ENV`), проверка `VERCEL_BRANCH_URL` в `isAllowedOrigin()`. |

---

## 3. Результаты проверки

### Локальные тесты и сборка
- `npx ts-node tests/task-103-preview-admin-login.test.ts` — **PASS (3/3)**
- `npx ts-node tests/task-94-r2-config-consistency.test.ts` — **PASS (7/7)**
- `npx ts-node tests/task-53-infra-hardening.test.ts` — **PASS (12/12)**
- `npm run typecheck` — **PASS**
- `npm run build` — **PASS**
- Локальный smoke-тест `NODE_ENV=production VERCEL_ENV=preview node dist/main.js` → `GET /health` **`HTTP 200 OK`**

### Живая проверка Vercel Preview (после деплоя `217a99b`)
| Проверка | Результат | Подробности |
|---|---|---|
| `GET /health` | **PASS (`200 OK`)** | Backend-контейнер стабильно стартует и отвечает JSON |
| Защита `/admin` без авторизации | **PASS (`200 OK`)** | Показывает экран «Доступ ограничен», кнопка ведёт на `/login?redirect=%2Fadmin` |
| `GET /health/ready` | **BLOCKED (`503`)** | `Environment variable not found: DATABASE_URL` (нет тестовой БД в Preview) |
| `POST /api/v1/auth/login` | **BLOCKED (`500`)** | `Environment variable not found: DATABASE_URL` |
| Успешный вход администратора и выход | **BLOCKED** | Невозможно выполнить до подключения изолированной тестовой БД в Vercel Preview |

*(Примечание: `/admin/login` возвращает штатный 404, так как страница входа единая — `/login?redirect=%2Fadmin`. Также при 500-ошибке `AuthController` сейчас возвращает сырой текст ошибки Prisma в `error.message` — рекомендуется замаскировать в отдельной задаче.)*

---

## 4. Требуется ли действие владелицы?

**ДА.** Чтобы завершить проверку входа в админ-панель на Preview (не затрагивая Production):

1. В **Neon Console** создать изолированную тестовую ветку от `main` (например, `restore-drill-task97` из TASK 99) — **не подключать Production БД к Preview!**
2. В **Vercel Dashboard** (`medinaalievait-1908/lekalojiide` → **Settings → Environment Variables**) добавить **ТОЛЬКО для окружения `Preview`** *(снять галочку с `Production`!)*:
   - `DATABASE_URL` — строка подключения от изолированной тестовой ветки Neon;
   - `DIRECT_URL` — прямая строка подключения от этой же тестовой ветки;
   - `JWT_SECRET` — отдельная тестовая случайная строка длиной ≥ 32 символа (если ещё не задана для `Preview`).
3. Нажать **Redeploy** для последнего Preview-деплоя ветки `adilet/site-design` (`217a99b`).
4. Подтвердить наличие административной учётной записи в этой тестовой ветке БД для проверки входа.

---

## 5. Изменялись ли Production и база данных?

- **Production код / деплой (`main`):** **НЕТ** (изменения отправлены только в `adilet/site-design`).
- **Production Environment Variables:** **НЕТ**.
- **Production PostgreSQL и миграции:** **НЕТ**.
- **Фиктивные администраторы:** **НЕ создавались**.
