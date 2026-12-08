# TASK 86 — SAFE RELEASE PREPARATION REPORT (LEKALO ZHIIDE)

**Проект:** LEKALO ZHIIDE (`/Users/user/.gemini/antigravity/scratch/lekalojiide`)  
**Ветка:** `adilet/site-design` (`HEAD`: `4354ef772dd87f9840569e025bccf2dd5e0f2336`)  
**База сравнения:** `origin/adilet/site-design` (`a38b310d`) и `origin/main` (`11856e2f`)  
**Дата:** 2026-12-07  
**Режим:** строго read-only (без `git push`, без деплоя, без миграций, без изменений Production и без раскрытия секретов)

---

## 1. Аудит всех 29 локальных коммитов (`origin/adilet/site-design..HEAD`)

> **Важно:** `origin/main` (`11856e2f`) является прямым предком `HEAD` (`git merge-base origin/main HEAD === origin/main`). Полная дистанция `origin/main..HEAD` составляет **77 коммитов** (48 уже в `origin/adilet/site-design` + **29 локальных**).

| # | Commit | Дата | Область | Классификация готовности |
|---|---|---|---|---|
| 1 | `1879c36` | 2026-12-03 | Prisma / DB (`MeasurementProfile`, Stage 19) | **Требует проверки миграций на Staging** |
| 2 | `5aa50ed` | 2026-12-03 | Infra / Security (headers, fail-closed R2/Resend/payments) | **Требует проверки env-переменных (fail-closed!)** |
| 3 | `3956efa` | 2026-12-03 | Backend Constructor (7 generators, grading, XPBD 3D, Tech Pack) | Безопасен для Staging (код готов) |
| 4 | `b421d3b` | 2026-12-03 | Frontend (2D CAD, 3D XPBD viewer, Tech Pack UI, admin) | Безопасен для Staging (код готов) |
| 5 | `add15d0` | 2026-12-03 | Tests (Stages 19–26, Tasks 27–31) | **Безопасен** (только тесты) |
| 6 | `c5a97a2` | 2026-12-03 | Docs (runbooks, validation pack, release plans) | **Безопасен** (только документация) |
| 7 | `e01ff09` | 2026-12-05 | Prisma (11 canonical migrations, Bundle ALL schema) | **Требует проверки миграций и Restore Drill на Staging** |
| 8 | `d9408b8` | 2026-12-05 | Storage (R2/S3 fail-closed driver, Cache-Control, Purchase Guard) | **Требует проверки R2 env перед деплоем** |
| 9 | `624e9bf` | 2026-12-05 | Payments (Bundle ALL checkout, FreedomPay webhook/state machine) | **Требует FreedomPay Sandbox/Prod env** |
| 10 | `69b9d08` | 2026-12-05 | Backend (CORS, Fastify urlencoded, E2E isolation, Docker runtime) | **Требует проверки `ALLOWED_ORIGINS` и `STORAGE_DRIVER`** |
| 11 | `1a6b828` | 2026-12-05 | Frontend (storefront, Bundle ALL UI, admin files UX, mobile reg) | Безопасен для Staging |
| 12 | `7fe7492` | 2026-12-05 | Tests & Docs (TASK 48–69 suites, test-data guard) | **Безопасен** |
| 13 | `abc48d1` | 2026-12-06 | Docs (TASK 71–72 audit & launch plan) | **Безопасен** |
| 14 | `a9de960` | 2026-12-06 | Legal & Checkout (TASK 73 consent & legal pages) | **Требует реальных реквизитов `LEGAL-01` и юриста `LEGAL-02` до Prod** |
| 15 | `e1b167b` | 2026-12-06 | Brand & Auth (TASK 74 LEKALO ZHIIDE spelling, empty-body refresh) | **Безопасен** |
| 16 | `ad3694f` | 2026-12-06 | Docs (TASK 75 readiness audit) | **Безопасен** |
| 17 | `aa00d18` | 2026-12-06 | Security & Delivery (TASK 76 catalog demo guard, CSP, Cholpon preflight) | **Безопасен** (проверить совместимость CSP на Staging) |
| 18 | `4f5f9d1` | 2026-12-06 | Docs (TASK 77 audit & release plan) | **Безопасен** |
| 19 | `49c5aa0` | 2026-12-06 | Docs (TASK 78 commit report) | **Безопасен** |
| 20 | `b4252f9` | 2026-12-06 | Readiness (TASK 79 homepage guard, R2 PDF guard, mail branding) | **Безопасен** (требует Resend/R2 env на Staging) |
| 21 | `562fa48` | 2026-12-06 | Docs (TASK 79 readiness & staging runbook) | **Безопасен** |
| 22 | `45d55cb` | 2026-12-06 | Intake & Payments (TASK 80 PDF intake, Cholpon manifest, FreedomPay fix) | **Требует 17 оригиналов PDF «Чолпон» (`B-06`) до Prod** |
| 23 | `d73b17e` | 2026-12-06 | Docs (TASK 80 catalog audit & PDF spec) | **Безопасен** |
| 24 | `c7c4b15` | 2026-12-06 | Payments & Staging (TASK 81 `simulatePaymentResult` guard, `.env.staging.example`) | **Безопасен** (блокирует mock в Prod) |
| 25 | `0e79bbc` | 2026-12-06 | Docs (TASK 81 payment audit & matrix) | **Безопасен** |
| 26 | `98f6bd4` | 2026-12-06 | Docs (TASK 82 GO/NO-GO & deployment sequence) | **Безопасен** |
| 27 | `972d27e` | 2026-12-06 | Docs (TASK 83 owner coordination package) | **Безопасен** |
| 28 | `135a05c` | 2026-12-06 | 3D & Payments (TASK 84 3D viewer hardening, fail-closed `OptimaBankGateway`) | **Безопасен** (Optima fail-closed; проверить `palto-cholpon-sample.glb`) |
| 29 | `4354ef7` | 2026-12-06 | Docs (TASK 84 completion report & blockers) | **Безопасен** |

---

## 2. Изменённые файлы и функциональные области

- **`origin/adilet/site-design..HEAD` (29 коммитов):** **407 файлов** (`+41 091 / -1 777` строк):
  - `docs/release` (61), `docs/production-evidence` (9), `docs/products` (4), `docs/payments` (4), `docs/legal` (2)
  - `src/modules` (51), `src/utils` (4), `src/config` (2)
  - `frontend/src` (44)
  - `prisma/migrations` (11 канонических миграций)
  - `tests/` (регрессионные и E2E-сьюты TASK 51–84)
  - `vercel.json`, `Dockerfile`, `docker-entrypoint.sh`, `.env.staging.example`
- **Полный объём относительно `origin/main` (77 коммитов):** **530 файлов** (`+91 467 / -3 038` строк).

---

## 3. Проверка конфликтов и несовместимых изменений

- **Git merge-конфликты (`git merge-tree --write-tree origin/main HEAD`):** **0 конфликтов** (возможен чистый fast-forward, т.к. `origin/main` является прямым предком `HEAD`).
- **Breaking / несовместимые runtime-требования (критично проверить до деплоя!):**
  1. **Fail-closed `STORAGE_DRIVER` (`Dockerfile`, `docker-entrypoint.sh`, `d9408b8`):** если в Production/Staging не заданы `STORAGE_DRIVER=r2` и `R2_*`, Backend-контейнер **намеренно не запустится**.
  2. **Блокировка `mock` и `simulatePaymentResult` в `NODE_ENV=production` (`c7c4b15`):** в Production требуются реальные `PAYMENT_GATEWAY=freedompay` + `FREEDOM_PAY_*` (либо осознанный режим без приёма оплат на Staging с `FREEDOM_PAY_TEST_MODE=true`).
  3. **Новые заголовки `CSP` и строгий `CORS` (`aa00d18`, `69b9d08`):** необходимо убедиться, что `ALLOWED_ORIGINS` и `NEXT_PUBLIC_SITE_URL` совпадают с реальным доменом (`https://lekalojiide.vercel.app` и будущими кастомными доменами).
  4. **`RUN_MIGRATIONS` и `RUN_SEED` в `docker-entrypoint.sh`:** по умолчанию выключены (`false`) — миграции не запустятся случайно при старте контейнера, их нужно выполнять осознанно и контролируемо.

---

## 4. Аудит миграций Prisma и порядок применения

В `origin/main` присутствовали только `0_init` и 3 вне-директорийных `.sql` файла (`manual_password_reset_tokens.sql`, `stage_5_24_heights_and_formats.sql`, `stage_5_26_discount_from.sql`). В `HEAD` собраны **11 канонических директорий миграций** в строгом порядке:

1. `0_init`
2. `20261126100100_manual_password_reset_tokens` (`IF NOT EXISTS`)
3. `20261126100200_stage_5_24_heights_and_formats` (`IF NOT EXISTS`)
4. `20261126100300_stage_5_26_discount_from` (`IF NOT EXISTS`)
5. `20261126220500_stage_7_cad_and_3d_models` (`IF NOT EXISTS`)
6. `20261126235400_stage_7_1_cad_studio_annotations` (`IF NOT EXISTS`)
7. `20261127004000_stage_8_production_ready_files` (`IF NOT EXISTS`)
8. `20261128120000_stages_6_to_15_homepage_and_cad_constructor` (**Внимание:** содержит `CREATE TYPE "ProjectStatus"`, `DROP CONSTRAINT` и `DROP INDEX` без `IF EXISTS` — на чистом Staging пройдёт чисто, на существующей Production БД требуется предварительный бэкап + проверка `prisma migrate status`!)
9. `20261201141500_stage_19_measurement_profiles` (`CREATE TYPE` + `IF NOT EXISTS`)
10. `20261204174200_task_48_full_bundle_all` (zero destructive SQL; `DROP NOT NULL` + `IF NOT EXISTS`)
11. `20261204185800_task_57_reconcile_is_verified_default` (`ALTER COLUMN id DROP DEFAULT`, без потери данных)

- **Деструктивных операций (`DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DELETE FROM`) нет.**
- **Обязательное правило:** сначала выполнить `prisma migrate deploy` + `prisma migrate status` + `prisma migrate diff` на чистой **Staging БД**, а для Production БД — обязательно сделать полный бэкап/снапшот перед применением миграций и проверить, какие из `20261126100100..100300` уже были применены вручную.

---

## 5. Аудит тестовых товаров и DEMO-данных

1. **В текущем Production уже присутствует тестовый товар `sgsgesg`** (выявлен в TASK 85 на `/api/v1/catalog/products`) — миграции его не удалят; требуется ручная деактивация/удаление владельцем через админ-панель до коммерческого запуска.
2. **В репозитории есть демонстрационный 3D-файл `frontend/public/models/palto-cholpon-sample.glb` (992 байта):**
   - В каталоге `isDemo: true` модели скрываются в production guard-ом (TASK 76/79), однако сам статический файл доступен по прямому URL `/models/palto-cholpon-sample.glb` — до Production Launch его следует заменить реальной `.glb` моделью (`3D-01`) или удалить из `public/models/`.
3. **`prisma/seed.ts`:** не запускается автоматически (`RUN_SEED` по умолчанию не равен `true`).

---

## 6. Аудит конфигурации Staging и Production (без раскрытия секретов)

По `.env.staging.example` и `frontend/.env.example` для работы нового релиза обязательны (только имена переменных):
- **Общие / сеть:** `NODE_ENV`, `PORT`, `APP_URL`, `FRONTEND_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `INTERNAL_API_URL`, `ALLOWED_ORIGINS`.
- **БД и Auth:** `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `REFRESH_TOKEN_TTL_DAYS`, `COOKIE_SECURE`, `COOKIE_SAME_SITE`.
- **Storage (R2, fail-closed):** `STORAGE_DRIVER=r2`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT`, `R2_BUCKET_PATTERNS`, `R2_BUCKET_IMAGES`, `R2_PUBLIC_IMAGES_URL`.
- **Почта (Resend):** `RESEND_API_KEY`, `MAIL_FROM`, `ADMIN_ALERT_EMAIL`.
- **Платежи:** `PAYMENT_GATEWAY`, `FREEDOM_PAY_TEST_MODE`, `FREEDOM_PAY_API_URL`, `FREEDOM_PAY_MERCHANT_ID`, `FREEDOM_PAY_SECRET_KEY`.

---

## 7. Безопасная последовательность публикации (Staging → Production)

### Этап A — Публикация в Staging (можно начинать после вашего разрешения)
1. Выполнить `git push origin adilet/site-design` (не трогая `main` и действующий Production).
2. Поднять чистую **Staging PostgreSQL**, задать Staging env-переменные по `.env.staging.example` (`STORAGE_DRIVER=r2`, `FREEDOM_PAY_TEST_MODE=true`).
3. Применить все 11 миграций на Staging (`prisma migrate deploy` → `prisma migrate status` → `prisma migrate diff --exit-code`) и выполнить Restore Drill.
4. Задеплоить ветку `adilet/site-design` на **Staging / Preview** и пройти сквозную проверку:
   - `/health`, `/health/ready` (`200 OK`);
   - наличие `CSP`, `X-Frame-Options`, `HSTS`, корректность CORS;
   - каталог без `isDemo` и тестовых товаров;
   - полный sandbox-цикл покупки, webhook, presigned download (`private, no-store`), email, возврат (`403`).

### Этап B — Подготовка и публикация в Production (ТОЛЬКО после GO)
1. Закрыть все внешние блокеры из `TASK 84`: 17 оригинальных PDF «Чолпон» (`B-06`), реквизиты и утверждение юриста (`LEGAL-01/02`), боевые ключи FreedomPay или Optima (`PAY-01..03`), Production R2/Resend/домен (`INFRA-01..05`).
2. Снять бэкап текущей Production PostgreSQL, проверить `prisma migrate status`, применить миграции в окне обслуживания.
3. Задать все недостающие Production env-переменные (`STORAGE_DRIVER=r2`, `R2_*`, `RESEND_*`, `FREEDOM_PAY_*`, `ALLOWED_ORIGINS`) в Vercel аккаунта `medinaalieva`.
4. Открыть и влить PR `adilet/site-design` → `main` (конфликтов 0), дождаться Production deploy.
5. Скрыть/удалить тестовый товар `sgsgesg`, загрузить 17 оригиналов «Чолпон», выполнить **1 контролируемую живую покупку** на карту владельца.

---

## 8. Итог: какие коммиты готовы, а какие требуют дополнительной проверки

- **Безопасно готовы к включению в Staging-релиз сразу (21 из 29 коммитов):** все коммиты документации (`c5a97a2`, `abc48d1`, `ad3694f`, `4f5f9d1`, `49c5aa0`, `562fa48`, `d73b17e`, `0e79bbc`, `98f6bd4`, `972d27e`, `4354ef7`), тестовые сьюты (`add15d0`, `7fe7492`), брендинг/auth (`e1b167b`), усиление витрины/конструктора/3D/security-guards (`3956efa`, `b421d3b`, `1a6b828`, `aa00d18`, `b4252f9`, `c7c4b15`, `135a05c`).
- **Требуют обязательной проверки окружения/данных перед Production-релизом (8 из 29 коммитов):**
  - **Миграции БД:** `1879c36`, `e01ff09` (проверить `migrate status` + бэкап перед применением на Production БД, особенно миграцию `20261128120000`).
  - **Fail-closed инфраструктура и env:** `5aa50ed`, `d9408b8`, `69b9d08` (требуют заполненных `STORAGE_DRIVER=r2`, `R2_*`, `RESEND_*`, `ALLOWED_ORIGINS` до старта контейнера).
  - **Платежи, контент и юр. данные:** `624e9bf` (ключи FreedomPay), `a9de960` (реальные реквизиты продавца `LEGAL-01` и юрист `LEGAL-02`), `45d55cb` (17 оригинальных PDF «Чолпон» `B-06`).
