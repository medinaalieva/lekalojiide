# TASK 92 — PRODUCTION RELEASE PREFLIGHT (LEKALO ZHIIDE)

**Проект:** LEKALO ZHIIDE (`https://github.com/medinaalieva/lekalojiide`)  
**Кандидат на публикацию:** ветка `adilet/site-design`, commit `4354ef772dd87f9840569e025bccf2dd5e0f2336`  
**Действующий Production:** `https://lekalojiide.vercel.app` (`origin/main`: `11856e2f6f5c09e1019bb8bea7bc68672e4a0e87`)  
**Дата проверки:** 2026-12-07  
**Режим:** строго read-only (без merge в `main`, без deploy, без миграций, без удаления данных и без раскрытия секретов)

---

## Итоговый вердикт: **NO-GO** *(немедленный merge в `main` сейчас опасен для работающего Production)*

Публикация возможна только после закрытия **4 критических предпусковых блокеров** ниже (на стороне аккаунта владелицы `medinaalievait-1908`).

---

## Проверка 7 критических условий

| # | Условие | Статус | Фактический результат и риск |
|---|---|---|---|
| 1 | **Совместимость с действующей Production PostgreSQL** | **BLOCKED (не подтверждена)** | Действующая Production БД онлайн (`/health/ready` → `200`, `postgresql connected`), но из локального CLI нет доступа к её состоянию (`prisma migrate status`) и **нет подтверждённого бэкапа + плана восстановления** перед миграциями. |
| 2 | **Обязательные Production Environment Variables** | **BLOCKED (риск падения при старте!)** | В `src/modules/storage/storage.module.ts` (`L27-L70`) включён **fail-closed**: при `NODE_ENV=production` отсутствие `STORAGE_DRIVER=r2` + `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_PATTERNS`, `R2_BUCKET_IMAGES` (либо `STORAGE_DRIVER=mock`) **обрушит старт Production Backend** (`STORAGE_UNCONFIGURED_IN_PRODUCTION`). Также обязательны `DATABASE_URL`, `JWT_SECRET`, `ALLOWED_ORIGINS`, `APP_URL`, `FRONTEND_URL`, `NEXT_PUBLIC_SITE_URL`. Наличие этих переменных в Vercel-проекте `medinaalievait-1908/lekalojiide` **не подтверждено**. |
| 3 | **Безопасность 11 миграций Prisma** | **CONDITIONAL (риск без бэкапа)** | Деструктивных `DROP TABLE`/`DROP COLUMN`/`TRUNCATE` нет; `RUN_MIGRATIONS` по умолчанию выключен (`docker-entrypoint.sh`). **Риск:** миграция `20261128120000_stages_6_to_15_homepage_and_cad_constructor` содержит `CREATE TYPE "ProjectStatus"`, `DROP CONSTRAINT` и `DROP INDEX` без `IF EXISTS`, а в `origin/main` были 3 ручных `.sql`-файла. Запуск на Production БД без предварительного бэкапа и проверки `prisma migrate status` опасен. |
| 4 | **Готовность R2 и Resend в Production** | **BLOCKED (не подтверждена)** | Наличие приватного Production R2 бакета для PDF, публичного R2 CDN для изображений и верифицированного Resend (`RESEND_API_KEY`, `MAIL_FROM`, SPF/DKIM/DMARC) в аккаунте владелицы не подтверждено. При отсутствии R2 Backend не стартует; при отсутствии Resend не отправятся письма. |
| 5 | **Риск показа тестовых товаров и демо 3D-модели** | **PARTIAL RISK** | Backend guard (`catalog.service.ts`) в `NODE_ENV=production` скрывает `isDemo: true` 3D и известные E2E-фикстуры. **Остающиеся риски:** 1) в действующей Production БД всё ещё опубликован тестовый товар `sgsgesg` (нужно деактивировать вручную в админке); 2) статический файл `frontend/public/models/palto-cholpon-sample.glb` (992 байта) доступен по прямому URL, если его не заменить реальной моделью или не убрать. |
| 6 | **Работоспособность Production и возможность отката** | **PASS (с оговоркой по БД)** | Production сейчас стабилен (`GET /health` `200`, `uptime: 539s`; `GET /health/ready` `200`). Откат кода/контейнера в Vercel возможен за 1 клик (**Instant Rollback** на предыдущий деплой `11856e2f`). **Оговорка:** Vercel Rollback **не откатывает миграции БД** — для полного отката обязателен предварительный снапшот/дамп Production PostgreSQL. |
| 7 | **Preview Browser QA (TASK 91)** | **BLOCKED (не пройден)** | Preview URL заблокирован `Vercel Deployment Protection` (`vercel.com/login`). Визуальная и функциональная проверка новой сборки на реальном Vercel runtime **не выполнена**. |

---

## Обязательные действия для перевода статуса из `NO-GO` в `GO`

1. **Проверить и заполнить Production env в Vercel (`medinaalievait-1908/lekalojiide` → Settings → Environment Variables → `Production`):**
   - Обязательно (иначе Backend упадёт при старте): `STORAGE_DRIVER=r2`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT`, `R2_BUCKET_PATTERNS` (приватный), `R2_BUCKET_IMAGES` (публичный), `R2_PUBLIC_IMAGES_URL`.
   - Обязательно для работы и безопасности: `DATABASE_URL`, `JWT_SECRET`, `APP_URL`, `FRONTEND_URL`, `NEXT_PUBLIC_SITE_URL`, `ALLOWED_ORIGINS`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=lax`.
   - Для почты и оплат: `RESEND_API_KEY`, `MAIL_FROM`, `ADMIN_ALERT_EMAIL`, `PAYMENT_GATEWAY=freedompay` + боевые ключи FreedomPay *(Optima Bank остаётся fail-closed)*.
2. **Снять и проверить резервную копию Production PostgreSQL** (`pg_dump --format=custom` + тест восстановления в отдельную временную БД) и проверить `npx prisma migrate status` до запуска `prisma migrate deploy`.
3. **Пройти Preview Browser QA (TASK 91)** (выдать Shareable Preview Link или войти в Vercel в браузере), убедиться в отсутствии JS/UI ошибок и в работе `/health/ready` на Preview.
4. **Очистить тестовые артефакты:** деактивировать тестовый товар `sgsgesg` в Production-админке и убрать/заменить `frontend/public/models/palto-cholpon-sample.glb`.

---

## Безопасная стратегия публикации ветки `adilet/site-design` в Production (после выполнения пп. 1–4)

1. Снять свежий бэкап Production PostgreSQL и зафиксировать текущий рабочий Deployment ID в Vercel (точка отката).
2. Применить 11 миграций на Production БД (`npx prisma migrate deploy` → `npx prisma migrate status` → `npx prisma migrate diff --exit-code`).
3. Убедиться, что все обязательные Production env-переменные (включая `STORAGE_DRIVER=r2` и `R2_*`) сохранены в Vercel `Production`.
4. Открыть PR `adilet/site-design` → `main` (`0` конфликтов) и выполнить merge после финального подтверждения владелицы.
5. Сразу после деплоя проверить: `GET /health` (`200`), `GET /health/ready` (`200`), наличие `CSP`/`HSTS`/`X-Frame-Options`, каталог (отсутствие `sgsgesg` и `isDemo`). При любой ошибке — немедленный **Vercel Instant Rollback** (и при необходимости восстановление БД из предрелизного дампа).
