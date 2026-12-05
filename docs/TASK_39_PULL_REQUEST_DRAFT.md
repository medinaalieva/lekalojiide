# TASK 39 — PULL REQUEST DRAFT (`adilet/site-design` → `main`)

> **Черновик PR.** Pull Request на GitHub НЕ создавался.

- **Source branch:** `adilet/site-design` (`HEAD`: `c5a97a2`)
- **Target branch:** `main` (`HEAD`: `11856e2`)
- **Метод слияния:** `Create a merge commit` (НЕ squash, НЕ force-push)
- **Секреты и временные файлы в PR:** `0` (проверено в Tasks 33–38)

## Заголовок PR
`feat: Stages 19-26 & Tasks 27-37 — MeasurementProfile, 2D CAD, 7 Garment Generators, XPBD 3D, Tech Pack, Physical Validation & Production Hardening`

## 6 новых коммитов (поверх `a38b310`)
1. `1879c36` — `feat(db): add MeasurementProfile schema and Stage 19 migration` (2 файла)
2. `5aa50ed` — `feat(infra): add security headers, fail-closed R2/Resend/payments hardening and CI build` (10 файлов)
3. `3956efa` — `feat(constructor): add MeasurementProfile, 7 generators, auto-grading, XPBD 3D, Tech Pack & physical validation` (29 файлов)
4. `b421d3b` — `feat(frontend): add 2D CAD tools, 3D XPBD viewer, Tech Pack UI, measurements admin & hero image fix` (8 файлов)
5. `add15d0` — `test: add automated verification and E2E suites for Stages 19-26 and Tasks 27-31` (15 файлов)
6. `c5a97a2` — `docs: add production readiness runbooks, physical validation package and release plans` (45 файлов)

## Краткое описание изменений
- **Stage 19:** Единая система профилей индивидуальных мерок (`MeasurementProfile`, 7 категорий, канонические мм, версионирование, RBAC/IDOR, UI `/admin/measurements`).
- **Stages 20–22:** Интерактивный 2D CAD-редактор, автоградация 40–54, мультиразмерный PDF A4 1:1 / ASTM DXF, 7 параметрических генераторов (`SKIRT`, `TROUSERS`, `BODICE`, `SLEEVE`, `DRESS`, `JACKET`, `COAT`).
- **Stage 23:** Self-hosted физический решатель ткани XPBD (`isRealPhysics: true`), параметрический 3D-аватар, 6 пресетов тканей, Strain Heatmap `.glb` и WebGL-вьюпорт `ClothSimulationViewer`.
- **Stage 24 & Tasks 30–31:** 5-страничный Tech Pack PDF, BOM (9 типов без выдумывания цен), Store Bridge с защитой от дублей и Production Gatekeeper, Physical Validation Workflow с антифродом.
- **Stage 25 & Tasks 27–28:** HTTP Security Headers, fail-closed Cloudflare R2 (magic bytes, MIME, retry, запрет `-dev`/mock в prod), fail-closed `ResendMailService` (HTML+text, retry, timeout), fail-closed `FreedomPayGateway`, фикс битой hero-картинки на главной.

## Обязательные проверки перед Merge в `main`
- [ ] GitHub Actions CI (`audit-and-test`) — 100% зелёный на новом HEAD `c5a97a2`.
- [ ] Vercel Preview Deployment проверен на Desktop и Mobile (`390×844`).
- [ ] Создан Neon DB snapshot (`backup-pre-launch-YYYYMMDD`) и применены миграции (`manual_password_reset_tokens.sql`, `stage_19_measurement_profiles.sql`).
- [ ] В Production Runtime Env заданы `STORAGE_DRIVER=r2`, `R2_*`, `RESEND_API_KEY`, `MAIL_FROM`, `JWT_SECRET`, `FRONTEND_URL`.

## Рекомендуемый порядок Code Review
1. `1879c36` (Prisma schema + Stage 19 SQL migration)
2. `5aa50ed` (Infrastructure security, R2/Resend/Freedom Pay fail-closed, `ci.yml`)
3. `3956efa` (Backend domain modules & Gatekeeper)
4. `b421d3b` (Frontend UI & hero fix)
5. `add15d0` (15 тестовых наборов)
6. `c5a97a2` (Runbooks & Release Docs)
