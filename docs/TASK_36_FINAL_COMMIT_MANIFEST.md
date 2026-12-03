# TASK 36 — FINAL COMMIT MANIFEST (LEKALO ZHIIDE)

> **Ветка:** `adilet/site-design` (`HEAD`: `a38b310`, `main`: `11856e2` — без изменений с Task 35)  
> **Всего файлов в манифесте:** **106** (`23` изменённых + `83` новых, `0` удалённых, `0` секретов, `0` дублей между группами).  
> **Каждый файл принадлежит строго ОДНОЙ группе.**

---

## Группа 1 — Database (`2` файла)
- `prisma/schema.prisma`
- `prisma/migrations/stage_19_measurement_profiles.sql`

## Группа 2 — Infrastructure (`10` файлов)
- `.github/workflows/ci.yml`
- `src/main.ts`
- `src/config/r2.config.ts`
- `src/modules/storage/r2-storage.service.ts`
- `src/modules/storage/storage.module.ts`
- `src/modules/auth/auth.module.ts`
- `src/modules/auth/mail.service.ts`
- `src/modules/auth/password-reset.service.ts`
- `src/modules/health/health.service.ts`
- `src/modules/payments/gateways/freedom-pay.gateway.ts` *(5-строчная fail-closed защита из Stage 25)*

## Группа 3 — Backend (`29` файлов)
- `src/app.module.ts`
- `src/modules/measurements/measurement-categories.config.ts`
- `src/modules/measurements/measurements.controller.ts`
- `src/modules/measurements/measurements.dto.ts`
- `src/modules/measurements/measurements.module.ts`
- `src/modules/measurements/measurements.service.ts`
- `src/modules/constructor/constructor.controller.ts`
- `src/modules/constructor/constructor.dto.ts`
- `src/modules/constructor/constructor.service.ts`
- `src/modules/constructor/exporters/dxf-exporter.ts`
- `src/modules/constructor/exporters/glb-garment-exporter.ts`
- `src/modules/constructor/exporters/pdf-pattern-generator.ts`
- `src/modules/constructor/geometry/pattern-geometry.engine.ts`
- `src/modules/constructor/geometry/auto-grading.engine.ts`
- `src/modules/constructor/geometry/generators/garment-generator.interface.ts`
- `src/modules/constructor/geometry/generators/generator.registry.ts`
- `src/modules/constructor/geometry/generators/trousers.generator.ts`
- `src/modules/constructor/geometry/generators/bodice.generator.ts`
- `src/modules/constructor/geometry/generators/sleeve.generator.ts`
- `src/modules/constructor/geometry/generators/dress.generator.ts`
- `src/modules/constructor/geometry/generators/outerwear.generator.ts`
- `src/modules/constructor/simulation/fabric-materials.config.ts`
- `src/modules/constructor/simulation/parametric-avatar.engine.ts`
- `src/modules/constructor/simulation/cloth-mesh.builder.ts`
- `src/modules/constructor/simulation/xpbd-cloth.solver.ts`
- `src/modules/constructor/tech-pack/tech-pack.types.ts`
- `src/modules/constructor/tech-pack/tech-pack.service.ts`
- `src/modules/constructor/tech-pack/tech-pack-pdf.generator.ts`
- `src/modules/constructor/validation/physical-validation.service.ts`

## Группа 4 — Frontend (`8` файлов)
- `frontend/src/lib/cad-editor.ts`
- `frontend/src/app/HomeView.tsx`
- `frontend/src/app/admin/layout.tsx`
- `frontend/src/app/admin/homepage/page.tsx`
- `frontend/src/app/admin/measurements/page.tsx`
- `frontend/src/app/admin/constructor/[id]/page.tsx`
- `frontend/src/components/constructor/ClothSimulationViewer.tsx`
- `frontend/src/components/constructor/TechPackAndPublishPanel.tsx`

## Группа 5 — Tests (`15` файлов)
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

## Группа 6 — Documentation (`42` файла)
- `docs/LEKALOZHIYDE_MASTER_ROADMAP.md`, `LEKALOZHIYDE_MASTER_STATUS.md`, `LEKALOZHIYDE_REMAINING_TASKS.md`, `LEKALOZHIYDE_FINAL_ACCEPTANCE_CRITERIA.md`
- `docs/STAGE_25_*.md` (6 файлов), `docs/STAGE_26_*.md` (5 файлов)
- `docs/FINAL_PRE_LAUNCH_*.md` (2 файла), `docs/FINAL_SMOKE_TEST_REPORT.md`, `docs/PHYSICAL_SKIRT_44_TEST_PACKAGE.md`, `docs/PRODUCTION_DATABASE_FINAL_RUNBOOK.md`, `docs/R2_AND_EMAIL_FINAL_SETUP.md`
- `docs/TASK_27..36*.md` (21 файл)

## Исключённые файлы (НИКОГДА не добавлять в коммиты)
- `.env`, `.env.local`, `.env.production`, `.env.lab.final`, `*.pem`, `*.key`
- `dist/`, `frontend/.next/`, `node_modules/`, `*.log`, `*.dump`
- Внешние артефакты печати (`*.pdf`, `*.dxf`, `*.glb` из artifacts dir)
