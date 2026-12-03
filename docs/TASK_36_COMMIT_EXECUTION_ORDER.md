# TASK 36 — COMMIT EXECUTION ORDER (LEKALO ZHIIDE)

> **ТОЛЬКО ДЛЯ БУДУЩЕГО ВЫПОЛНЕНИЯ ПОСЛЕ РАЗРЕШЕНИЯ ВЛАДЕЛЬЦА.**  
> Команды ниже сейчас **НЕ запускались**. Выполнять строго в ветке `adilet/site-design` в указанном порядке.

## Шаг 1 — Commit 1: Database (2 файла)
```bash
git add prisma/schema.prisma prisma/migrations/stage_19_measurement_profiles.sql
git diff --cached --stat
git commit -m "feat(db): add MeasurementProfile schema and Stage 19 migration"
```
**Проверка:** `npx prisma validate && npx prisma generate`

## Шаг 2 — Commit 2: Infrastructure (10 файлов)
```bash
git add .github/workflows/ci.yml \
  src/main.ts \
  src/config/r2.config.ts \
  src/modules/storage/r2-storage.service.ts \
  src/modules/storage/storage.module.ts \
  src/modules/auth/auth.module.ts \
  src/modules/auth/mail.service.ts \
  src/modules/auth/password-reset.service.ts \
  src/modules/health/health.service.ts \
  src/modules/payments/gateways/freedom-pay.gateway.ts
git diff --cached --stat
git commit -m "feat(infra): add security headers, fail-closed R2/Resend/payments hardening and CI build"
```

## Шаг 3 — Commit 3: Backend (29 файлов)
```bash
git add src/app.module.ts \
  src/modules/measurements/ \
  src/modules/constructor/
git diff --cached --stat
git commit -m "feat(constructor): add MeasurementProfile, 7 generators, auto-grading, XPBD 3D, Tech Pack & physical validation"
```
**Проверка:** `npm run build`

## Шаг 4 — Commit 4: Frontend (8 файлов)
```bash
git add frontend/src/lib/cad-editor.ts \
  frontend/src/app/HomeView.tsx \
  frontend/src/app/admin/layout.tsx \
  frontend/src/app/admin/homepage/page.tsx \
  frontend/src/app/admin/measurements/page.tsx \
  frontend/src/app/admin/constructor/\[id\]/page.tsx \
  frontend/src/components/constructor/
git diff --cached --stat
git commit -m "feat(frontend): add 2D CAD tools, 3D XPBD viewer, Tech Pack UI, measurements admin & hero image fix"
```
**Проверка:** `cd frontend && npx tsc --noEmit && npm run build`

## Шаг 5 — Commit 5: Tests (15 файлов)
```bash
git add tests/stage-19-measurement-profiles.test.ts \
  tests/stage-20-2d-cad-editor.test.ts \
  tests/stage-21-grading.test.ts \
  tests/stage-22-trousers.test.ts \
  tests/stage-22-bodice-sleeve.test.ts \
  tests/stage-22-dress-outerwear.test.ts \
  tests/stage-23-3d-cloth-simulation.test.ts \
  tests/stage-24-tech-pack-and-store-bridge.test.ts \
  tests/stage-25-production-infrastructure.test.ts \
  tests/stage-26-final-acceptance-e2e.test.ts \
  tests/task-27-r2-production-readiness.test.ts \
  tests/task-28-resend-email-readiness.test.ts \
  tests/task-29-skirt-44-package.test.ts \
  tests/task-30-physical-validation-workflow.test.ts \
  tests/task-31-all-generators-validation-audit.test.ts
git diff --cached --stat
git commit -m "test: add automated verification and E2E suites for Stages 19-26 and Tasks 27-31"
```

## Шаг 6 — Commit 6: Documentation (42 файла)
```bash
git add docs/LEKALOZHIYDE_*.md \
  docs/STAGE_25_*.md \
  docs/STAGE_26_*.md \
  docs/FINAL_*.md \
  docs/PHYSICAL_SKIRT_44_TEST_PACKAGE.md \
  docs/PRODUCTION_DATABASE_FINAL_RUNBOOK.md \
  docs/R2_AND_EMAIL_FINAL_SETUP.md \
  docs/TASK_27_*.md docs/TASK_28_*.md docs/TASK_29_*.md docs/TASK_30_*.md \
  docs/TASK_31_*.md docs/TASK_32_*.md docs/TASK_33_*.md docs/TASK_34_*.md \
  docs/TASK_35_*.md docs/TASK_36_*.md
git diff --cached --stat
git commit -m "docs: add production readiness runbooks, physical validation package and release plans"
```

## Шаг 7 — Финальная проверка после 6 коммитов (перед `git push`)
```bash
git status
git log -6 --oneline
```
Ожидаемый результат: `nothing to commit, working tree clean`.
