# TASK 33 — RELEASE FILE MANIFEST (LEKALO ZHIIDE)

> **Ветка:** `adilet/site-design` | **HEAD:** `a38b310` | **Всего проверено:** `93` файла (плюс 2 файла отчёта Task 33).

---

## 1. Файлы, которые ДОЛЖНЫ попасть в будущий релиз

### A. Конфигурация, схема БД и CI (3 файла)
- `.github/workflows/ci.yml`
- `prisma/schema.prisma`
- `prisma/migrations/stage_19_measurement_profiles.sql`

### B. Backend Source Code (39 файлов)
- `src/app.module.ts`, `src/main.ts`
- `src/config/r2.config.ts`
- `src/modules/auth/auth.module.ts`, `mail.service.ts`, `password-reset.service.ts`
- `src/modules/health/health.service.ts`
- `src/modules/storage/r2-storage.service.ts`, `storage.module.ts`
- `src/modules/payments/gateways/freedom-pay.gateway.ts` *(только fail-closed защита из Stage 25)*
- `src/modules/measurements/*` (4 файла: `measurement-categories.config.ts`, `measurements.controller.ts`, `measurements.dto.ts`, `measurements.module.ts`, `measurements.service.ts`)
- `src/modules/constructor/constructor.controller.ts`, `constructor.dto.ts`, `constructor.service.ts`
- `src/modules/constructor/exporters/dxf-exporter.ts`, `glb-garment-exporter.ts`, `pdf-pattern-generator.ts`
- `src/modules/constructor/geometry/pattern-geometry.engine.ts`, `auto-grading.engine.ts`
- `src/modules/constructor/geometry/generators/*` (7 файлов: `garment-generator.interface.ts`, `generator.registry.ts`, `trousers.generator.ts`, `bodice.generator.ts`, `sleeve.generator.ts`, `dress.generator.ts`, `outerwear.generator.ts`)
- `src/modules/constructor/simulation/*` (4 файла: `fabric-materials.config.ts`, `parametric-avatar.engine.ts`, `cloth-mesh.builder.ts`, `xpbd-cloth.solver.ts`)
- `src/modules/constructor/tech-pack/*` (3 файла: `tech-pack.types.ts`, `tech-pack.service.ts`, `tech-pack-pdf.generator.ts`)
- `src/modules/constructor/validation/physical-validation.service.ts`

### C. Frontend Source Code (7 файлов)
- `frontend/src/app/HomeView.tsx`
- `frontend/src/app/admin/layout.tsx`
- `frontend/src/app/admin/homepage/page.tsx`
- `frontend/src/app/admin/constructor/[id]/page.tsx`
- `frontend/src/app/admin/measurements/page.tsx`
- `frontend/src/components/constructor/ClothSimulationViewer.tsx`
- `frontend/src/components/constructor/TechPackAndPublishPanel.tsx`
- `frontend/src/lib/cad-editor.ts`

### D. Автоматические тесты (15 файлов)
- `tests/stage-19-measurement-profiles.test.ts`
- `tests/stage-20-2d-cad-editor.test.ts`
- `tests/stage-21-grading.test.ts`
- `tests/stage-22-trousers.test.ts`
- `tests/stage-22-bodice-sleeve.test.ts`
- `tests/stage-22-dress-outerwear.test.ts`
- `tests/stage-23-3d-cloth-simulation.test.ts`
- `tests/stage-24-tech-pack-and-store-bridge.test.ts`
- `tests/stage-25-production-infrastructure.test.ts`
- `tests/stage-26-final-acceptance-e2e.test.ts`
- `tests/task-27-r2-production-readiness.test.ts`
- `tests/task-28-resend-email-readiness.test.ts`
- `tests/task-29-skirt-44-package.test.ts`
- `tests/task-30-physical-validation-workflow.test.ts`
- `tests/task-31-all-generators-validation-audit.test.ts`

### E. Ключевая эксплуатационная и архитектурная документация (`docs/`)
- `docs/LEKALOZHIYDE_MASTER_ROADMAP.md`, `LEKALOZHIYDE_MASTER_STATUS.md`, `LEKALOZHIYDE_REMAINING_TASKS.md`, `LEKALOZHIYDE_FINAL_ACCEPTANCE_CRITERIA.md`
- `docs/STAGE_25_DEPLOYMENT_RUNBOOK.md`, `STAGE_25_DATABASE_MIGRATION_PLAN.md`, `STAGE_25_ENVIRONMENT_VARIABLES.md`, `STAGE_25_ROLLBACK_PLAN.md`, `STAGE_25_SECURITY_CHECKLIST.md`
- `docs/TASK_27_R2_FINAL_REPORT.md`, `TASK_28_RESEND_FINAL_REPORT.md`, `TASK_29_SKIRT_44_PHYSICAL_VALIDATION.md`, `TASK_30_PHYSICAL_VALIDATION_WORKFLOW_REPORT.md`, `TASK_31_ALL_GENERATORS_VALIDATION_AUDIT.md`, `TASK_32_FINAL_PROJECT_READINESS_AUDIT.md`, `TASK_32_BLOCKERS_AND_ACTION_PLAN.md`, `TASK_32_FINAL_RELEASE_CHECKLIST.md`

---

## 2. Файлы, которые НЕЛЬЗЯ включать в релиз (исключить из коммита)
1. **Любые файлы секретов и окружения (уже отсутствуют в `git status`, перепроверить перед `git add`):** `.env`, `.env.local`, `.env.production`, `.env.lab.final`, `*.pem`, `*.key`.
2. **Сгенерированные билд-артефакты (уже игнорируются `.gitignore`):** `dist/`, `frontend/.next/`, `node_modules/`, `*.log`, `*.dump`.
3. **Печатные тестовые артефакты (хранятся вне репозитория в artifacts dir):** `*.pdf`, `*.dxf`, `*.glb` тестовых прогонов.
4. **Опционально — не включать дублирующие промежуточные черновики отчётов** (если владелец захочет более компактную папку `docs/`): `FINAL_PRE_LAUNCH_*.md`, `STAGE_25_PRODUCTION_READINESS_AUDIT.md`, `STAGE_26_*.md`, `PHYSICAL_SKIRT_44_TEST_PACKAGE.md`, `PRODUCTION_DATABASE_FINAL_RUNBOOK.md`, `R2_AND_EMAIL_FINAL_SETUP.md` (их содержание уже консолидировано в `TASK_27..33`).
