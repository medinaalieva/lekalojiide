# TASK 34 — MASTER RELEASE PLAN (LEKALO ZHIIDE)

> **Дата составления:** 2026-12-03  
> **Рабочая ветка:** `adilet/site-design` (HEAD `a38b310`, **0 позади / 48 коммитов впереди `main` `11856e2`**, локально 95 незакоммиченных файлов этапов 19–33)  
> **Режим документа:** План планирования и допуска. Ни один шаг не выполняется автоматически без явного разрешения владельца.

---

## Этап A — Git Preparation (подготовка репозитория)
1. **Проверка ветки и HEAD:** убедиться, что рабочая ветка `adilet/site-design`, HEAD = `a38b310`, `main` = `11856e2` (`0 behind, 48 ahead` — чистая история без дивергенции).
2. **Проверка незакоммиченных изменений:** сверить `git status -uall --short` с `TASK_33_RELEASE_FILE_MANIFEST.md` (0 секретов, 0 `.env*`, 0 `dist/`/`.next/`, 0 маркеров конфликтов).
3. **План логической группировки будущих коммитов (после разрешения владельца):**
   - **Commit 1 (Stage 19):** `prisma/schema.prisma`, `prisma/migrations/stage_19_measurement_profiles.sql`, `src/modules/measurements/*`, `frontend/src/app/admin/measurements/page.tsx`, `frontend/src/app/admin/layout.tsx`, `src/app.module.ts`, `tests/stage-19-*.test.ts`.
   - **Commit 2 (Stages 20–22 — CAD, Grading, 7 Generators):** `frontend/src/lib/cad-editor.ts`, `src/modules/constructor/geometry/*`, `src/modules/constructor/exporters/{pdf,dxf}*`, `tests/stage-20..22*.test.ts`.
   - **Commit 3 (Stage 23 — XPBD 3D):** `src/modules/constructor/simulation/*`, `src/modules/constructor/exporters/glb-garment-exporter.ts`, `frontend/src/components/constructor/ClothSimulationViewer.tsx`, `tests/stage-23-*.test.ts`.
   - **Commit 4 (Stage 24 & Tasks 30–31 — Tech Pack, Store Bridge, Physical Validation):** `src/modules/constructor/tech-pack/*`, `src/modules/constructor/validation/*`, `src/modules/constructor/constructor.{controller,dto,service}.ts`, `frontend/src/components/constructor/TechPackAndPublishPanel.tsx`, `frontend/src/app/admin/constructor/[id]/page.tsx`, `tests/stage-24-*.test.ts`, `tests/task-29..31*.test.ts`.
   - **Commit 5 (Stage 25–28 — Production Hardening, R2, Resend, CI, Homepage Fix):** `src/main.ts`, `src/modules/health/health.service.ts`, `src/config/r2.config.ts`, `src/modules/storage/*`, `src/modules/auth/*`, `src/modules/payments/gateways/freedom-pay.gateway.ts`, `frontend/src/app/HomeView.tsx`, `frontend/src/app/admin/homepage/page.tsx`, `.github/workflows/ci.yml`, `tests/stage-25..26*.test.ts`, `tests/task-27..28*.test.ts`.
   - **Commit 6 (Docs):** `docs/LEKALOZHIYDE_MASTER_*.md`, `docs/STAGE_25_*.md`, `docs/TASK_27..34*.md`.
4. **Проверка `main` и `remote`:** выполнить `git fetch origin` перед PR, убедиться что `origin/main` не ушёл вперёд.
5. **PR Review Checklist:** зелёный GitHub Actions CI (`prisma validate`, `tsc --noEmit`, `npm run build`, `next build`, unit tests), 0 секретов в diff, явное одобрение владельца на merge `adilet/site-design` → `main`.

---

## Этап B — Database (Neon PostgreSQL + Prisma)
> **Текущее состояние production Neon DB:** `UNKNOWN` (доступ на запись запрещён; проверяется владельцем в Neon Console через read-only `\dt` и `SELECT count(*)`).
1. **Backup:** создать именованную ветку-снимок `backup-pre-launch-YYYYMMDD` в Neon Console + локальный `pg_dump --format=custom --no-owner` и проверить целостность (`pg_restore --list`).
2. **Инвентаризация и строгий порядок 8 миграций (`prisma/migrations/`):**
   1. `0_init/migration.sql`
   2. `manual_password_reset_tokens.sql` *(критично для `PasswordResetService`)*
   3. `stage_5_24_heights_and_formats.sql`
   4. `stage_5_26_discount_from.sql`
   5. `stage_7_cad_and_3d_models.sql`
   6. `stage_7_1_cad_studio_annotations.sql`
   7. `stage_8_production_ready_files.sql`
   8. `stage_19_measurement_profiles.sql` *(обратно совместима: новые таблицы + nullable FK)*
3. **Совместимость схемы:** подтверждена `npx prisma validate` (exit 0) и локальными E2E-тестами; деструктивных `DROP` нет.
4. **Rollback Plan:** при ошибке миграции не выполнять ручной `DROP` — немедленно переключить `DATABASE_URL` на ветку-снимок `backup-pre-launch-YYYYMMDD` или восстановить через Neon PITR.

---

## Этап C — Infrastructure (R2, Resend, Backend, Vercel, DNS, Monitoring)
1. **Cloudflare R2:** создать 2 prod-бакета (`R2_PATTERN_BUCKET` приватный Public=OFF, `R2_IMAGES_BUCKET` публичный с CDN `R2_PUBLIC_IMAGES_URL`), применить `R2_CORS_POLICY_PROD`, выдать R2 API Token (Object Read & Write). *(Код fail-closed в `NODE_ENV=production`: dev-бакеты и mock заблокированы.)*
2. **Resend Email:** добавить домен в Resend, прописать DNS-записи **SPF, DKIM, DMARC** до статуса Verified, создать боевой `RESEND_API_KEY`, задать `MAIL_FROM` и `ADMIN_ALERT_EMAIL`. *(Код fail-closed в `NODE_ENV=production`: `ConsoleMailService` не используется.)*
3. **Backend & Vercel Env:** заполнить все переменные по `TASK_34_ENVIRONMENT_CONFIGURATION_MATRIX.md` (криптостойкий `JWT_SECRET` ≥ 64 байт, `FRONTEND_URL`, `APP_URL`, `NEXT_PUBLIC_SITE_URL`, `INTERNAL_API_URL`).
4. **Domain, DNS & HTTPS:** проверить A/CNAME записи домена и SSL-сертификаты (`UNKNOWN` — проверяется владельцем у DNS-регистратора и в Vercel Domains).
5. **Health Checks & Logs:** настроить внешний uptime-мониторинг на `GET /health` (`ok`) и `GET /health/ready` (`database.status: connected`, `r2Configured: true`, `mailConfigured: true`), убедиться в отсутствии PII и секретов в логах.

---

## Этап D — Payments (строго без изменений кода)
1. **Текущее состояние Freedom Pay:** интеграция существует (`src/modules/payments/gateways/freedom-pay.gateway.ts`), подпись `pg_sig`, webhook, идемпотентность и возвраты проверены в sandbox; в `NODE_ENV=production` с `FREEDOM_PAY_TEST_MODE=false` при отсутствии боевых ключей срабатывает fail-closed (`FREEDOM_PAY_CREDENTIALS_MISSING`). Боевые ключи отсутствуют (`UNKNOWN` статус договора).
2. **Необходимые условия для Optima Bank (если владелец выберет Optima Bank вместо/вместе с Freedom Pay):**
   - Действующий договор интернет-эквайринга с Optima Bank и официальная техническая документация API/3DS.
   - Тестовая (sandbox) и боевая учётные записи мерчанта, URL callback/webhook и механизм проверки криптографической подписи.
   - Реализация отдельного шлюза `OptimaBankGateway implements IPaymentGateway` (по существующему интерфейсу, без переписывания `PaymentsService`) в отдельной будущей задаче.
3. **Политика запуска:** до подключения боевого эквайринга онлайн-оплата намеренно отключена; реальные транзакции не проводятся.

---

## Этап E — Physical Validation (контрольный отшив и Gatekeeper)
1. **Первый объект — `SKIRT` размер 44:**
   - Распечатать `task29_skirt_44_tiled_a4.pdf` (23 листа A4, 1:1) или `task29_skirt_44_astm.dxf` по `TASK_29_SKIRT_44_PHYSICAL_VALIDATION.md`.
   - Измерить контрольный квадрат `100 × 100 мм` линейкой ГОСТ 427-75 (допуск `±0.5 мм`).
   - Раскроить и сшить макет, снять контрольные промеры, сделать 4 обязательные фото (`SCALE_SQUARE`, `FRONT`, `SIDE`, `BACK`).
   - Зарегистрировать протокол через `POST /api/v1/constructor/projects/:id/physical-validations` (UI `/admin/constructor/[id]` → **«Tech Pack → Статусы и Отшив»**) → статус `PHYSICALLY_VERIFIED` → `PRODUCTION_APPROVED`.
2. **Остальные 6 генераторов (`TROUSERS`, `BODICE`, `SLEEVE`, `DRESS`, `JACKET`, `COAT`) и крайние размеры 40/54:** остаются в статусе `ALGORITHMIC_VERIFIED` и проходят тот же регламент поэтапно.
3. **Production Gatekeeper:** остаётся строго включённым и блокирует активную публикацию любого изделия без `PHYSICALLY_VERIFIED` (`HTTP 400`).

---

## Этап F — Final Release Sequence (последовательность выпуска)
1. **Pre-release checklist:** закрыты все `CRITICAL` блокеры из `TASK_34_RELEASE_BLOCKERS.md` и отмечены все пункты `TASK_34_GO_NO_GO_CHECKLIST.md`.
2. **Staging / Preview Smoke Tests:** развернуть Vercel Preview + staging backend, проверить каталог, карточки, мобильную версию `390×844`, вход/регистрацию, сброс пароля (реальное письмо Resend), загрузку файла в R2, `/admin/constructor/[id]`.
3. **Production Deployment Sequence:**
   1. Neon DB Backup → проверка backup → применение SQL-миграций.
   2. Backend Deploy (`npm ci && npx prisma generate && npm run build && node dist/main.js`).
   3. Проверка `GET /health/ready` (`200 OK`, все флаги `true`).
   4. Frontend Vercel Promote to Production.
   5. Публикация первого физически проверенного товара (`SKIRT` 44) через Store Bridge.
4. **Post-Deployment Verification:** проверка HTTPS/HSTS, логов ошибок (0 `5xx`), доставки писем Resend, Presigned URL R2 (TTL 600 с), запрета прямого доступа к `R2_PATTERN_BUCKET`.
5. **Rollback Procedure:**
   - Frontend: Vercel **Instant Rollback** (< 1 мин).
   - Backend: откат на предыдущий стабильный коммит/образ (2–5 мин).
   - Database: переключение `DATABASE_URL` на `backup-pre-launch-YYYYMMDD` или Neon PITR.
6. **Критерии GO / NO-GO:** определены в `TASK_34_GO_NO_GO_CHECKLIST.md`.
