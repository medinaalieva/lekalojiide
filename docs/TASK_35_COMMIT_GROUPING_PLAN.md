# TASK 35 — COMMIT GROUPING PLAN (LEKALO ZHIIDE)

> **Важно:** Коммиты НЕ создавались. Ниже приведён безопасный порядок будущих коммитов в `adilet/site-design` (после отдельного разрешения владельца), сохраняющий компилируемость и целостность на каждом шаге.

## Группа 1 — Database (Схема и миграция Stage 19)
- **Файлы (2):** `prisma/schema.prisma`, `prisma/migrations/stage_19_measurement_profiles.sql`.
- **Зависимости:** нет (фундамент для `MeasurementsModule` и `GarmentProject.measurementProfileId`).
- **Проверки:** `npx prisma validate && npx prisma generate`.
- **Риски:** низкий (миграция обратно совместима, FK nullable).
- **Рекомендуемое сообщение:** `feat(db): add MeasurementProfile schema and Stage 19 migration`.

## Группа 2 — Infrastructure & Security Hardening (Stage 25, Tasks 27–28)
- **Файлы (9):** `.github/workflows/ci.yml`, `src/main.ts`, `src/config/r2.config.ts`, `src/modules/storage/r2-storage.service.ts`, `src/modules/storage/storage.module.ts`, `src/modules/auth/auth.module.ts`, `src/modules/auth/mail.service.ts`, `src/modules/auth/password-reset.service.ts`, `src/modules/health/health.service.ts`, `src/modules/payments/gateways/freedom-pay.gateway.ts`.
- **Зависимости:** нет.
- **Проверки:** `npm run build`, `stage-25`, `task-27`, `task-28`, `auth.test.ts`.
- **Риски:** средний — убедиться перед production deploy, что в Env заданы `R2_*` и `RESEND_API_KEY`, т.к. включён fail-closed режим.
- **Рекомендуемое сообщение:** `feat(infra): add security headers, fail-closed R2/Resend/payments hardening and CI build`.

## Группа 3 — Backend Domain Modules (Stages 19–24, Tasks 30–31)
- **Файлы (29):** `src/app.module.ts`, `src/modules/measurements/*`, `src/modules/constructor/constructor.{controller,dto,service}.ts`, `src/modules/constructor/geometry/{pattern-geometry.engine,auto-grading.engine}.ts`, `src/modules/constructor/geometry/generators/*`, `src/modules/constructor/exporters/{dxf,glb,pdf}*.ts`, `src/modules/constructor/simulation/*`, `src/modules/constructor/tech-pack/*`, `src/modules/constructor/validation/physical-validation.service.ts`.
- **Зависимости:** Группа 1 (Prisma Client с `MeasurementProfile`).
- **Проверки:** `npm run build`, `stage-19..24`, `task-29..31`.
- **Риски:** низкий (0 ошибок `tsc`, 100% обратная совместимость).
- **Рекомендуемое сообщение:** `feat(constructor): add MeasurementProfile, 7 generators, auto-grading, XPBD 3D, Tech Pack & physical validation`.

## Группа 4 — Frontend (Stages 19–24, Task 30, Homepage Fix)
- **Файлы (8):** `frontend/src/lib/cad-editor.ts`, `frontend/src/app/admin/layout.tsx`, `frontend/src/app/admin/measurements/page.tsx`, `frontend/src/components/constructor/ClothSimulationViewer.tsx`, `frontend/src/components/constructor/TechPackAndPublishPanel.tsx`, `frontend/src/app/admin/constructor/[id]/page.tsx`, `frontend/src/app/HomeView.tsx`, `frontend/src/app/admin/homepage/page.tsx`.
- **Зависимости:** Группа 3 (Backend API эндпоинты).
- **Проверки:** `cd frontend && npx tsc --noEmit && npm run build`.
- **Риски:** низкий (`next build` 33/33 маршрутов, 0 консольных ошибок на Desktop и Mobile).
- **Рекомендуемое сообщение:** `feat(frontend): add 2D CAD tools, 3D XPBD viewer, Tech Pack UI, measurements admin & hero image fix`.

## Группа 5 — Automated Tests (15 файлов)
- **Файлы (15):** `tests/stage-19..26*.test.ts`, `tests/task-27..31*.test.ts`.
- **Зависимости:** Группы 1–4.
- **Проверки:** полный `npm test` + прогон всех 15 файлов (`exit 0`).
- **Риски:** минимальный (все тесты очищают за собой тестовые записи).
- **Рекомендуемое сообщение:** `test: add automated verification and E2E suites for Stages 19-26 and Tasks 27-31`.

## Группа 6 — Documentation (`docs/`)
- **Файлы (35):** `docs/LEKALOZHIYDE_MASTER_*.md`, `docs/STAGE_25_*.md`, `docs/STAGE_26_*.md`, `docs/FINAL_*.md`, `docs/PHYSICAL_*.md`, `docs/PRODUCTION_DATABASE_*.md`, `docs/R2_AND_EMAIL_*.md`, `docs/TASK_27..35*.md`.
- **Зависимости:** нет (опционально можно оставить только финальные консолидированные отчёты по `TASK_33_RELEASE_FILE_MANIFEST.md`).
- **Проверки:** повторный скан на отсутствие секретов.
- **Риски:** минимальный.
- **Рекомендуемое сообщение:** `docs: add production readiness runbooks, physical validation package and release plans`.
