# TASK 60 — Release Candidate Manifest

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Базовый коммит (HEAD):** `c5a97a2870f8aa505deb330aa8f8f3583e073ac2`  
**Назначение:** Группировка всех изменений TASK 40–60 для будущей подготовки структурированных релизных коммитов *(в TASK 60 коммиты и push НЕ выполняются)*.

---

## 1. Backend (`src/`) — Рекомендуемый коммит #1 (`feat/fix(backend)`)
- `src/main.ts` *(URL-encoded parser + TASK 60 FastifyAdapter fix)*
- `src/config/http.config.ts` *(Production CORS hardening)*
- `src/modules/catalog/catalog.service.ts`
- `src/modules/catalog/catalog-admin.controller.ts`
- `src/modules/cart/cart.dto.ts`
- `src/modules/cart/cart.service.ts`
- `src/modules/orders/orders.service.ts`
- `src/modules/cabinet/cabinet.dto.ts`
- `src/modules/cabinet/cabinet.service.ts`
- `src/modules/payments/gateways/freedom-pay.gateway.ts`
- `src/modules/payments/payment-webhooks.controller.ts`
- `src/modules/payments/payments.module.ts`
- `src/modules/payments/payments.service.ts`
- `src/modules/storage/r2-storage.service.ts`
- `src/modules/storage/s3-storage.service.ts`
- `src/modules/storage/storage-admin.controller.ts`
- `src/modules/storage/storage.module.ts`
- `src/utils/pattern-availability.ts`
- `src/utils/pdf-validator.ts`
- `src/utils/product-readiness.ts`

## 2. Prisma Migrations (`prisma/`) — Рекомендуемый коммит #2 (`feat(prisma)`)
- `prisma/schema.prisma`
- `prisma/migrations/20261126100100_manual_password_reset_tokens/`
- `prisma/migrations/20261126100200_stage_5_24_heights_and_formats/`
- `prisma/migrations/20261126100300_stage_5_26_discount_from/`
- `prisma/migrations/20261126220500_stage_7_cad_and_3d_models/`
- `prisma/migrations/20261126235400_stage_7_1_cad_studio_annotations/`
- `prisma/migrations/20261127004000_stage_8_production_ready_files/`
- `prisma/migrations/20261128120000_stages_6_to_15_homepage_and_cad_constructor/`
- `prisma/migrations/20261201141500_stage_19_measurement_profiles/`
- `prisma/migrations/20261204174200_task_48_full_bundle_all/`
- `prisma/migrations/20261204185800_task_57_reconcile_is_verified_default/`
*(7 исторических loose `.sql` файлов в `prisma/migrations/` остаются нетронутыми до отдельного решения после сверки Production DB).*

## 3. Infrastructure (`Dockerfile`, `docker-entrypoint.sh`, `vercel.json`) — Рекомендуемый коммит #3 (`chore(infra)`)
- `Dockerfile`
- `docker-entrypoint.sh`
- `vercel.json`

## 4. Frontend (`frontend/src/`) — Рекомендуемый коммит #4 (`feat(frontend)`)
- `frontend/src/app/HomeView.tsx`
- `frontend/src/app/globals.css`
- `frontend/src/app/catalog/page.tsx`, `CatalogView.tsx`, `[slug]/ProductDetailView.tsx`
- `frontend/src/app/cart/page.tsx`, `checkout/page.tsx`, `login/page.tsx`, `register/page.tsx`
- `frontend/src/app/cabinet/page.tsx`, `library/page.tsx`, `downloads/page.tsx`, `measurements/`
- `frontend/src/app/admin/layout.tsx`, `homepage/page.tsx`, `products/page.tsx`, `products/[id]/files/page.tsx`
- `frontend/src/components/cabinet/`
- `frontend/src/components/catalog/CatalogFilters.tsx`, `ProductCard.tsx`
- `frontend/src/components/layout/Footer.tsx`, `Navbar.tsx`
- `frontend/src/components/ui/Button.tsx`
- `frontend/src/lib/cart-context.tsx`
- `frontend/src/types/index.ts`

## 5. Tests (`tests/`) — Рекомендуемый коммит #5 (`test`)
- `tests/cart-orders-e2e.test.ts` *(modified)*
- `tests/catalog-e2e.test.ts` *(modified)*
- `tests/purchase-availability.test.ts` *(modified)*
- `tests/bundle-all-e2e.test.ts`
- `tests/task-50-upload-readiness.test.ts`
- `tests/task-51-purchase-guard.test.ts`
- `tests/task-53-infra-hardening.test.ts`
- `tests/task-54-freedompay-hardening.test.ts`
- `tests/task-58-private-cache-control.test.ts`

## 6. Documentation (`docs/`) — Рекомендуемый коммит #6 (`docs`)
- `docs/production-evidence/` *(пакет read-only доказательств TASK 59 — обязательно включить)*
- `docs/TASK_39_*.md` .. `docs/TASK_60_*.md` *(аудиторские отчёты и runbooks)*

## 7. Exclude From Release (НЕ включать в релизные коммиты)
- Любые локальные `.env`, `.env.local`, дампы БД, `dist/`, `.next/`, `node_modules/`, `scratch/` *(уже исключены через `.gitignore`, в `git status` отсутствуют)*.
- Локальные тестовые E2E-товары в локальной PostgreSQL `lekalo_zhiide` (живут только в локальной БД, в Git не попадают).
