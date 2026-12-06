# TASK 79 — Production Readiness Execution Report (LEKALO ZHIIDE)

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Базовый HEAD до TASK 79:** `4f5f9d1598c7249985145de4b21f7bc8fc538e49`  
**Коммит ЭТАПА 1 (`TASK_78_COMMIT_EXECUTION_REPORT.md`):** `49c5aa0`  
**Дата:** 2026-12-06

---

## 1. Что реально проверено и исправлено локально

### A. Production Catalog Safety (`src/modules/catalog/catalog.service.ts`)
- **Проверено:** `getProducts`, `getProductBySlug`, `getProductVariants`, `getHomepageConfig`, `getProductsForAdmin`, `CatalogController`.
- **Обнаруженная локальная брешь:** `getHomepageConfig(isPublic = true)` проверял только `prod.isActive`, но не фильтровал `E2E_FIXTURE_SLUG_PREFIXES` и тестовые/демо-товары в `NODE_ENV=production` (в отличие от `getProducts`, `getProductBySlug` и `getProductVariants`).
- **Исправление:** добавлен единый экспортируемый guard `isProductAllowedInPublicCatalog(product, env)` и подключён в `getHomepageConfig` для публичной витрины. Администратор (`isPublic = false`) сохраняет доступ ко всем товарам и демо 3D-моделям.

### B. Digital Delivery & Cloudflare R2 Storage (`src/modules/storage/r2-storage.service.ts`, `src/modules/cabinet/cabinet.controller.ts`)
- **Проверено:** Single Purchase (`550 KGS`), Bundle ALL (`1400 KGS`, 16 прав), защита неоплаченных заказов (`0` прав до подтверждённого вебхука), TTL presigned URL (`60..900s`), повторные скачивания, `Cache-Control: private, no-store, max-age=0`, обработка ошибок недоступности/отсутствия конфигурации Storage (`R2_CONFIG_INVALID` fail-closed), IDOR `403`, отзыв/возврат/истечение `403`.
- **Усиление (Defense-in-Depth):** в `R2StorageService.getPublicUrl(bucket, key)` добавлена явная блокировка любых `.pdf` ключей (`403 PUBLIC_ACCESS_FORBIDDEN_FOR_PDF`) в дополнение к блокировке `patternBucket` (`403 PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS`), что полностью исключает выдачу публичного CDN URL на платные PDF даже при ошибке конфигурации.

### C. Resend / Email Service (`src/modules/auth/mail.service.ts`)
- **Проверено:** fail-closed фабрика `createMailService()` (в `NODE_ENV=production` без `RESEND_API_KEY` возвращает fail-closed `ResendMailService`, выбрасывающий `MAIL_PROVIDER_UNCONFIGURED`, никогда не имитируя успешную отправку), экспоненциальный retry до 3 попыток на 429/5xx, таймаут `8000ms`, экранирование HTML (`escapeHtml`), маскирование email в логах (`maskEmail`), отсутствие секретов/токенов в логах.
- **Исправление:** устранены `18` оставшихся устаревших написаний `LEKALOZHIYDE` в `ConsoleMailService` и `ResendMailService` — все темы и тексты писем унифицированы на **`LEKALO ZHIIDE`**.

### D. Legal Pages & Mobile UX (`frontend/src/app/privacy/page.tsx`)
- **Проверено:** `/terms`, `/privacy`, `/delivery`, `/returns`, `/contacts`, `/checkout` (fail-closed consent checkbox и серверная проверка `assertCheckoutLegalConsent`).
- **Исправление:** в `frontend/src/app/privacy/page.tsx` добавлен `break-words` и адаптивный `text-2xl sm:text-4xl` на `<h1>` для устранения визуального выхода длинного слова «конфиденциальности» за внутреннюю границу карточки на `390×844` / `360×800` (юридический текст не изменялся).

### E. PDF Preflight & Real Product Readiness (`scripts/preflight-cholpon-pdfs.ts`)
- **Проверено:** скрипт `scripts/preflight-cholpon-pdfs.ts` валидирует 17 канонических PDF «Пальто оверсайз Чолпон» (`8` A4 + `8` PLOTTER_900 + `1` инструкция): `%PDF-`, `%%EOF`, `startxref`, отсутствие `/Encrypt`, `MediaBox`, размер `<= 30 MB`, SHA-256.
- **Фактический результат:** `Found: 0/17`, `Status: FAIL`, `exit 1` — оригинальные 17 PDF владельца отсутствуют (внешний блокер **B-06**). Фиктивные PDF не создавались и не подменялись.

### F. Database Readiness (`prisma/schema.prisma`, `prisma/migrations/`)
- **Проверено:** `npx prisma validate` — **PASS**; все 11 директорий миграций (`0_init` → `20261204185800_task_57_reconcile_is_verified_default`) упорядочены и готовы к `npx prisma migrate deploy` на чистой Staging/Production PostgreSQL.
- **Расхождение локальной dev-БД:** зафиксировано, что на локальной БД 9 миграций не отмечены в `_prisma_migrations` из-за раннего `db push`; подготовлен безопасный сценарий проверки на чистой Staging PostgreSQL в `docs/release/TASK_79_STAGING_DEPLOYMENT_RUNBOOK.md`.

### G. Payments Readiness (FreedomPay vs Optima Bank)
- **FreedomPay:** `12/12` hardening + `11/11` contract tests **PASS** (подпись `pg_sig`, сумма, валюта `KGS`, XML Result URL, идемпотентность дубликатов, защита `REFUNDED`/`CANCELLED`, запрет `mock` в production).
- **Optima Bank:** архитектура `IPaymentGateway` готова, но реализация `OptimaBankGateway` заблокирована до получения официальной API-документации и sandbox от банка.

---

## 2. Матрица результатов тестирования (ЭТАП 7)

| # | Проверка | Результат | Exit Code |
|---|---|---|---|
| 1 | Backend build (`npm run build`) | **PASS** | `0` |
| 2 | Frontend typecheck (`npm run typecheck`) | **PASS** | `0` |
| 3 | Frontend production build (`npm run build`) | **PASS** (`34/34` pages) | `0` |
| 4 | Core backend tests (`npm test`, 12 suites) | **PASS** | `0` |
| 5 | TASK 73 legal tests (`tests/task-73-legal-checkout-hygiene.test.ts`) | **PASS** (`8/8`) | `0` |
| 6 | TASK 74 auth/brand tests (`tests/task-74-brand-and-auth-refresh.test.ts`) | **PASS** (`5/5`) | `0` |
| 7 | TASK 76 safety tests (`tests/task-76-local-safety-and-preflight.test.ts`) | **PASS** (`11/11`) | `0` |
| 8 | TASK 76 delivery E2E (`tests/task-76-digital-delivery-e2e.test.ts`) | **PASS** (`8/8`) | `0` |
| 9 | Bundle ALL tests (`tests/bundle-all-e2e.test.ts`) | **PASS** (`11/11`) | `0` |
| 10 | FreedomPay hardening (`tests/task-54-freedompay-hardening.test.ts`) | **PASS** (`12/12`) | `0` |
| 11 | Gateway contract (`tests/task-66-payment-gateway-contract.test.ts`) | **PASS** (`11/11` blocks, `12/12` scenarios) | `0` |
| 12 | TASK 79 production readiness (`tests/task-79-production-readiness.test.ts`) | **PASS** (`6/6`) | `0` |
| 13 | Cholpon 17 PDF Preflight (`scripts/preflight-cholpon-pdfs.ts`) | **EXPECTED FAIL (`0/17`, блокер B-06)** | `1` |
| 14 | Prisma schema validation + `git diff --check` + DB count | **PASS** (`DB_PRODUCTS_AFTER=19`) | `0` |
