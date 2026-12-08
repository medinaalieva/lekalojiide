# TASK 106 — PRODUCTION DEPLOY DECISION (LEKALO ZHIIDE)

**Дата:** 2026-12-08  
**Кандидат на релиз:** ветка `adilet/site-design`, commit `217a99bc0db15538ed6f7f3ea746a561cb47b91b`  
**Текущий Production (`origin/main`):** `11856e2f6f5c09e1019bb8bea7bc68672e4a0e87` (`https://lekalojiide.vercel.app`, работает, HTTP `200`)  
**Итоговый вердикт:** **`NO-GO`** *(обновлять Production сейчас НЕЛЬЗЯ — критический риск немедленного падения сайта при старте)*

---

## 1. Что именно будет опубликовано

- **Ветка / commit:** `adilet/site-design` → `217a99bc0db15538ed6f7f3ea746a561cb47b91b` (совпадает с `origin/adilet/site-design`, **80 коммитов** поверх `origin/main`).
- Включает: весь функционал TASK 48–84 (новый дизайн, каталог, Bundle ALL, 2D/3D-конструктор, юридическое согласие, FreedomPay + Optima scaffold, fail-closed безопасность), CI fix (`c5c0548`), унификацию R2-переменных (`7b8f2d2`) и фикс запуска/CORS для Preview (`217a99b`).

---

## 2. Готовность сборки и тестов

- **Статус:** **`PASS`** (подтверждено в TASK 94 и TASK 103).
- `npm run typecheck`, `npm run build`, а также наборы тестов (`task-103` 3/3, `task-94` 7/7, `task-53` 12/12, `task-50` 7/7, `task-27` 4/4, `storage-admin` 28/28) пройдены без ошибок.
- Preview Backend (`217a99b`) успешно стартует (`GET /health` → `200 OK`).

---

## 3. Совместимость с Production БД и Environment Variables

- **Статус:** **`FAIL / КРИТИЧЕСКИЙ РИСК ПАДЕНИЯ`**
- **Fail-closed при старте Backend в реальном Production (`NODE_ENV=production && VERCEL_ENV !== "preview"`):**
  1. **`PaymentsModule`** немедленно роняет старт контейнера (`PAYMENT_GATEWAY_UNCONFIGURED_IN_PRODUCTION` / `PAYMENT_MOCK_FORBIDDEN_IN_PRODUCTION`), если в Vercel `Production` не заданы `PAYMENT_GATEWAY=FREEDOM_PAY` + `FREEDOM_PAY_MERCHANT_ID` + `FREEDOM_PAY_SECRET_KEY` (либо `OPTIMA_BANK`). Сейчас на Production FreedomPay не подключён.
  2. **`StorageModule`** немедленно роняет старт контейнера (`STORAGE_UNCONFIGURED_IN_PRODUCTION` / `R2_CONFIG_INVALID`), если в Vercel `Production` не заданы `STORAGE_DRIVER=r2` + все R2-переменные (имена бакетов без `-dev` + `R2_PUBLIC_IMAGES_URL`). Их наличие в `medinaalievait-1908/lekalojiide` **не подтверждено**.
- **Схема БД:** код `217a99b` требует **10 новых Prisma-миграций** поверх `0_init`. Без их применения запросы к каталогу, корзине, заказам и файлам будут падать с ошибками отсутствующих колонок/таблиц.

---

## 4. Риски миграций и возможность отката

- **Статус:** **`HIGH RISK / UNVERIFIED`**
- Миграция #8 (`20261128120000_stages_6_to_15_homepage_and_cad_constructor`) содержит `CREATE TYPE "ProjectStatus"`, `DROP CONSTRAINT` и `DROP INDEX` без `IF EXISTS`.
- **Restore Drill и тестовый `prisma migrate deploy` на копии Production БД не выполнены** (TASK 97–100, 104–105: `BLOCKED`).
- **Откат:** код в Vercel можно откатить через Instant Rollback, но **наличие свежего бэкапа и глубина PITR в Neon Console не подтверждены**, поэтому безопасный откат БД сейчас не гарантирован.

---

## 5. Риск поломки ключевых пользовательских сценариев

При немедленном деплое `217a99b` в Production **сломаются все 4 критических потока**:
- **Авторизация и админка:** падение всего Backend при старте (`500 FUNCTION_INVOCATION_FAILED`) из-за fail-closed `PaymentsModule` / `StorageModule`. Кроме того, живой вход в `/admin` и выход не проверены даже на Preview из-за отсутствия Preview DB.
- **Каталог:** ошибки Prisma без 10 миграций + падение Backend.
- **Оформление заказа:** падение Backend без настроенного `PAYMENT_GATEWAY` (FreedomPay / Optima).
- **Скачивание файлов:** не работает без подтверждённых Production R2-бакетов (`R2_PATTERN_BUCKET`, `R2_IMAGES_BUCKET`, `R2_PUBLIC_IMAGES_URL`) и загруженных оригинальных PDF.

---

## 6. Реальные блокеры перед обновлением Production

| # | Блокер | Необходимое действие | Кто выполняет |
|---|---|---|---|
| **B1** | **Не проверены миграции и откат Production БД** (TASK 97–100, 104–105) | Создать в Neon ветку `preview-db` от `main`, подтвердить тариф/глубину PITR, подключить `DATABASE_URL` + `DIRECT_URL` (+ `JWT_SECRET`) **только для `Preview`** в Vercel → выполнить `prisma migrate status` и `prisma migrate deploy` на `preview-db` + проверить откат/целостность. | **Владелица (Медина)** — создать ветку и прописать Preview env; **Разработчик** — прогнать тест миграций и проверку `/admin` на Preview. |
| **B2** | **Fail-closed `StorageModule` (R2) в Vercel Production** (TASK 93–94) | В Vercel `Production` (`medinaalievait-1908/lekalojiide`) подтвердить/задать `STORAGE_DRIVER=r2`, `R2_ENDPOINT`/`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PATTERN_BUCKET`, `R2_IMAGES_BUCKET` (без `-dev`), `R2_PUBLIC_IMAGES_URL` (HTTPS CDN) и `DIRECT_URL`. | **Владелица (Медина)** в Vercel Dashboard + Cloudflare R2. |
| **B3** | **Fail-closed `PaymentsModule` в Vercel Production** (TASK 84, 103) | Задать реальные ключи `PAYMENT_GATEWAY=FREEDOM_PAY` (`FREEDOM_PAY_MERCHANT_ID`, `FREEDOM_PAY_SECRET_KEY`) в Vercel `Production` **либо** (если запуск витрины нужен до подключения эквайринга) явно согласовать и реализовать безопасный режим «витрина без онлайн-оплаты» без падения старта. | **Владелица (Медина)** — ключи FreedomPay или бизнес-решение; **Разработчик** — при необходимости настройка режима витрины. |
| **B4** | **Не пройден Visual + Admin QA на Preview с БД** (TASK 101, 103) | После закрытия B1 проверить на Preview: главная, каталог, карточки, мобильная версия, 3D, корзина/чекаут, вход/выход в `/admin`, отсутствие тестовых товаров (`sgsgesg`). | **Разработчик** (после подключения `preview-db` владелицей). |

---

## Итоговый вердикт

### **`NO-GO`**

Обновлять Production сейчас **небезопасно**: без закрытия блокеров **B1–B4** выкладка `217a99b` гарантированно остановит рабочий Backend (`500 FUNCTION_INVOCATION_FAILED`) и сломает авторизацию, каталог, заказы и скачивание файлов. Production, БД, env-переменные и деплой не изменялись.
