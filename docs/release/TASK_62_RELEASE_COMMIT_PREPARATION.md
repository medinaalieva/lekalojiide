# TASK 62 — Release Commit Preparation & Six-Group Integrity Audit

**Проект:** LEKALO ZHIIDE  
**Дата аудита:** 2026-12-05  
**Ветка:** `adilet/site-design`  
**Режим:** Подготовительный аудит (без `git add`, `git commit`, `git push`, `git merge`, PR и deploy).  
**Итоговый вердикт:** **PASS WITH WARNINGS** *(все 198 файлов учтены 1-to-1 без секретов и конфликтов; отмечено 1 важное предупреждение `.gitignore` по `01_production_readonly_audit.sql` и внешние Production-блокеры TASK 60)*.

---

## 1. Git Baseline (до создания отчёта TASK 62)

| Параметр | Значение |
|---|---|
| Текущая ветка | `adilet/site-design` |
| HEAD commit | `c5a97a2870f8aa505deb330aa8f8f3583e073ac2` |
| `git status --short` (свёрнутые директории) | `195` записей |
| `git status --short -uall` (все файлы 1-to-1) | `198` файлов |
| Modified (` M`) | `52` |
| Untracked (`??`, `-uall`) | `146` |
| Deleted (`D`) | `0` |
| Staged (`git diff --cached`) | `0` |
| Конфликты (`--diff-filter=U`) | `0` |
| Состояние `.gitignore` | Корректно исключает `.env*`, `dist/`, `.next/`, `node_modules/`, `scratch/`, `*.dump`, `*.log`, `*.sql` (с исключением `!prisma/migrations/**/*.sql`). **Внимание:** правило `*.sql` также скрывает `docs/production-evidence/01_production_readonly_audit.sql` (см. раздел 9). |
| Проверка секретов (`198` файлов) | **0 реальных секретов** (`7` проверенных false-positive: синтетические тестовые фикстуры в `tests/task-53`, `tests/task-58`, `tests/task-61` и пример формата в `docs/TASK_60_SECRET_SCAN.md:18`). |
| Проверка артефактов сборки / дампов / логов в Git | **0** подозрительных файлов в `git status`. |

---

## 2. Сводка распределения по шести группам коммитов

| Группа | Название | Baseline файлов (`-uall`) | После аудита (+TASK 62) | Исключено |
|---|---|---:|---:|---:|
| **Group 1** | Backend Core & API | `10` | `10` | `0` |
| **Group 2** | Database & Prisma | `15` | `15` | `0` |
| **Group 3** | Payments & Orders | `7` | `7` | `0` |
| **Group 4** | Storage & Digital Products | `7` | `7` | `0` |
| **Group 5** | Frontend & UX | `26` | `26` | `0` |
| **Group 6** | QA, Security & Documentation | `133` | `134` | `0` |
| **Итого** | **Все 6 групп** | **`198`** | **`199`** | **`0`** |

---

## 3. Полный список файлов и анализ целостности по группам

### Group 1 — Backend Core & API (`10` файлов)
- **Назначение:** HTTP-bootstrap (`FastifyAdapter.useBodyParser` + security headers), Production CORS hardening, каталог и админ-каталог, кабинет, модуль защиты тестовых данных, контейнерная/деплой-конфигурация.
- **Связанные тесты:** `npm test` (`auth`, `health`, `catalog`, `cabinet`, `admin-users-stats`), `tests/task-53-infra-hardening.test.ts`, `tests/task-61-ux-isolation-safety.test.ts`.
- **Зависимости от других групп:** зависит от Group 2 (Prisma Client типы), Group 3 (FreedomPay URL-encoded callback), Group 4 (`STORAGE_DRIVER`, Purchase Guard `checkPatternAvailability`/`checkFullBundleAvailability`).
- **Риск частичного коммита:** Средний — без Group 2 и Group 4 `src/modules/catalog/catalog.service.ts` и `src/modules/cabinet/cabinet.service.ts` не пройдут `tsc` (используют новые поля Prisma и утилиты Purchase Guard).
- **Секреты / временные файлы:** 0. Включение в релиз: **Обязательно**.

Список файлов (`10`):
1. `Dockerfile` *(M)*
2. `docker-entrypoint.sh` *(M)*
3. `vercel.json` *(M)*
4. `src/main.ts` *(M)*
5. `src/config/http.config.ts` *(M)*
6. `src/modules/catalog/catalog.service.ts` *(M)*
7. `src/modules/catalog/catalog-admin.controller.ts` *(M)*
8. `src/modules/cabinet/cabinet.dto.ts` *(M)*
9. `src/modules/cabinet/cabinet.service.ts` *(M)*
10. `src/utils/test-data-guard.ts` *(??)*

---

### Group 2 — Database & Prisma (`15` файлов)
- **Назначение:** Актуальная `prisma/schema.prisma` (`isFullBundle`, `FileVersion.isVerified @default(false)`), 10 новых канонических директорий миграций (итого 11 вместе с `0_init`), а также пакет документации read-only сверки Production DB (TASK 59).
- **Связанные тесты:** `npx prisma validate`, `npx prisma migrate status`, clean-DB deploy (TASK 57).
- **Зависимости от других групп:** Базовая группа — от неё зависят Group 1, Group 3, Group 4, Group 6.
- **Риск частичного коммита:** Низкий при коммите **первой** (самодостаточна и не ломает существующий код до генерации клиента).
- **Секреты / временные файлы:** 0. Включение в релиз: **Обязательно**. *(Примечание: `docs/production-evidence/01_production_readonly_audit.sql` требует отдельного разрешения/исключения в `.gitignore` перед коммитом.)*

Список файлов (`15`):
1. `prisma/schema.prisma` *(M)*
2. `prisma/migrations/20261126100100_manual_password_reset_tokens/migration.sql` *(??)*
3. `prisma/migrations/20261126100200_stage_5_24_heights_and_formats/migration.sql` *(??)*
4. `prisma/migrations/20261126100300_stage_5_26_discount_from/migration.sql` *(??)*
5. `prisma/migrations/20261126220500_stage_7_cad_and_3d_models/migration.sql` *(??)*
6. `prisma/migrations/20261126235400_stage_7_1_cad_studio_annotations/migration.sql` *(??)*
7. `prisma/migrations/20261127004000_stage_8_production_ready_files/migration.sql` *(??)*
8. `prisma/migrations/20261128120000_stages_6_to_15_homepage_and_cad_constructor/migration.sql` *(??)*
9. `prisma/migrations/20261201141500_stage_19_measurement_profiles/migration.sql` *(??)*
10. `prisma/migrations/20261204174200_task_48_full_bundle_all/migration.sql` *(??)*
11. `prisma/migrations/20261204185800_task_57_reconcile_is_verified_default/migration.sql` *(??)*
12. `docs/production-evidence/02_migration_checksum_manifest.md` *(??)*
13. `docs/production-evidence/03_backup_pitr_evidence.md` *(??)*
14. `docs/production-evidence/04_owner_runbook.md` *(??)*
15. `docs/production-evidence/05_migration_decision_matrix.md` *(??)*

---

### Group 3 — Payments & Orders (`7` файлов)
- **Назначение:** Полный комплект Bundle ALL (`1400 KGS`, 16 вариантов без фиктивного `ProductVariant`), запрет `MockPaymentGateway` в Production, fail-closed FreedomPay (`validateStartupConfig`, `fetchPaymentStatus`, подписанный XML Result URL), terminal-state guard (`CANCELLED`/`REFUNDED`/`PARTIALLY_REFUNDED` → `IGNORED`), сверка суммы и валюты, Purchase Guard в корзине и оформлении заказа.
- **Связанные тесты:** `tests/bundle-all-e2e.test.ts`, `tests/task-54-freedompay-hardening.test.ts`, `tests/cart-orders-e2e.test.ts`, `tests/payment-e2e.test.ts`.
- **Зависимости от других групп:** зависит от Group 2 (`CartItem.isFullBundle`, `OrderItem.isFullBundle`) и Group 4 (`checkPatternAvailability`, `checkFullBundleAvailability`).
- **Риск частичного коммита:** Высокий без Group 2 и Group 4 — коммитить строго **после** Group 2 и Group 4.
- **Секреты / временные файлы:** 0. Включение в релиз: **Обязательно**.

Список файлов (`7`):
1. `src/modules/cart/cart.dto.ts` *(M)*
2. `src/modules/cart/cart.service.ts` *(M)*
3. `src/modules/orders/orders.service.ts` *(M)*
4. `src/modules/payments/gateways/freedom-pay.gateway.ts` *(M)*
5. `src/modules/payments/payment-webhooks.controller.ts` *(M)*
6. `src/modules/payments/payments.module.ts` *(M)*
7. `src/modules/payments/payments.service.ts` *(M)*

---

### Group 4 — Storage & Digital Products (`7` файлов)
- **Назначение:** Fail-closed `STORAGE_DRIVER`, выравнивание R2 bucket fallback, приватный `ResponseCacheControl: "private, no-store, max-age=0"` в R2/S3, регистронезависимый bulk upload, `isVerified: false` при загрузке, физическая верификация `100±1 мм`, отбраковка 1-стр. A4 в слоте `PLOTTER_900`, обязательная `ProductInstruction` в Purchase Guard (`MISSING_INSTRUCTIONS`).
- **Связанные тесты:** `tests/task-50-upload-readiness.test.ts`, `tests/task-51-purchase-guard.test.ts`, `tests/task-58-private-cache-control.test.ts`, `tests/task-27-r2-production-readiness.test.ts`, `tests/storage-admin.test.ts`, `tests/purchase-availability.test.ts`.
- **Зависимости от других групп:** зависит от Group 2 (`FileVersion.isVerified @default(false)`). От Group 4 зависят Group 1 и Group 3.
- **Риск частичного коммита:** Низкий при коммите сразу после Group 2.
- **Секреты / временные файлы:** 0. Включение в релиз: **Обязательно**.

Список файлов (`7`):
1. `src/modules/storage/r2-storage.service.ts` *(M)*
2. `src/modules/storage/s3-storage.service.ts` *(M)*
3. `src/modules/storage/storage-admin.controller.ts` *(M)*
4. `src/modules/storage/storage.module.ts` *(M)*
5. `src/utils/pattern-availability.ts` *(M)*
6. `src/utils/pdf-validator.ts` *(M)*
7. `src/utils/product-readiness.ts` *(M)*

---

### Group 5 — Frontend & UX (`26` файлов)
- **Назначение:** Обновлённый дизайн витрины и каталога, карточка «Чолпон» с Bundle ALL и Purchase Guard UI, личный кабинет и `/cabinet/measurements`, админка `/admin/products` и `/admin/products/[id]/files` (чанкированный bulk upload ≤35 MB, 0px mobile overflow), исправление гостевого 401 (`auth-context.tsx`, `cart-context.tsx`) и mobile UX `/register`.
- **Связанные тесты:** `cd frontend && npm run typecheck && npm run build`, Browser QA Desktop (`1440×900`) & Mobile (`390×844`, `360×800`), `tests/task-61-ux-isolation-safety.test.ts`.
- **Зависимости от других групп:** опирается на API-контракты Group 1, Group 3 (`isFullBundle`) и Group 4 (`readinessStatus`, `bundleAvailability`).
- **Риск частичного коммита:** Низкий при коммите после Backend-групп (1–4).
- **Секреты / временные файлы:** 0. Включение в релиз: **Обязательно**.

Список файлов (`26`):
1. `frontend/src/app/HomeView.tsx` *(M)*
2. `frontend/src/app/globals.css` *(M)*
3. `frontend/src/app/catalog/page.tsx` *(M)*
4. `frontend/src/app/catalog/CatalogView.tsx` *(M)*
5. `frontend/src/app/catalog/[slug]/ProductDetailView.tsx` *(M)*
6. `frontend/src/app/cart/page.tsx` *(M)*
7. `frontend/src/app/checkout/page.tsx` *(M)*
8. `frontend/src/app/login/page.tsx` *(M)*
9. `frontend/src/app/register/page.tsx` *(M)*
10. `frontend/src/app/cabinet/page.tsx` *(M)*
11. `frontend/src/app/cabinet/library/page.tsx` *(M)*
12. `frontend/src/app/cabinet/downloads/page.tsx` *(M)*
13. `frontend/src/app/cabinet/measurements/page.tsx` *(??)*
14. `frontend/src/app/admin/layout.tsx` *(M)*
15. `frontend/src/app/admin/homepage/page.tsx` *(M)*
16. `frontend/src/app/admin/products/page.tsx` *(M)*
17. `frontend/src/app/admin/products/[id]/files/page.tsx` *(M)*
18. `frontend/src/components/cabinet/CabinetNav.tsx` *(??)*
19. `frontend/src/components/catalog/CatalogFilters.tsx` *(M)*
20. `frontend/src/components/catalog/ProductCard.tsx` *(M)*
21. `frontend/src/components/layout/Footer.tsx` *(M)*
22. `frontend/src/components/layout/Navbar.tsx` *(M)*
23. `frontend/src/components/ui/Button.tsx` *(M)*
24. `frontend/src/lib/auth-context.tsx` *(M)*
25. `frontend/src/lib/cart-context.tsx` *(M)*
26. `frontend/src/types/index.ts` *(M)*

---

### Group 6 — QA, Security & Documentation (`133` baseline файлов + `1` TASK 62 = `134` файла)
- **Назначение:** Автоматические E2E/security/regression тесты (TASK 48–61), защита seed-скрипта (`scripts/seed-stage7-product.ts`), полная аудиторская и релизная документация TASK 39–62.
- **Связанные тесты:** Все сьюты в `tests/`.
- **Зависимости от других групп:** зависит от Group 1–5 (тесты проверяют весь стек целиком); должна коммититься **последней**.
- **Риск частичного коммита:** Отсутствует при коммите шестым шагом.
- **Секреты / временные файлы:** 0 реальных секретов. Включение в релиз: **Обязательно** (код тестов, seed-guard и релизная доказательная база).

Список файлов (`133` baseline + `1` TASK 62):
- **Скрипт (`1`):**
  1. `scripts/seed-stage7-product.ts` *(M)*
- **Тесты (`10`):**
  2. `tests/cart-orders-e2e.test.ts` *(M)*
  3. `tests/catalog-e2e.test.ts` *(M)*
  4. `tests/purchase-availability.test.ts` *(M)*
  5. `tests/bundle-all-e2e.test.ts` *(??)*
  6. `tests/task-50-upload-readiness.test.ts` *(??)*
  7. `tests/task-51-purchase-guard.test.ts` *(??)*
  8. `tests/task-53-infra-hardening.test.ts` *(??)*
  9. `tests/task-54-freedompay-hardening.test.ts` *(??)*
  10. `tests/task-58-private-cache-control.test.ts` *(??)*
  11. `tests/task-61-ux-isolation-safety.test.ts` *(??)*
- **Документация и отчёты аудитов (`122` baseline + `1` TASK 62):**
  12–15. `docs/TASK_39_GITHUB_CI_AUDIT.md`, `docs/TASK_39_PULL_REQUEST_DRAFT.md`, `docs/TASK_39_REMOTE_READINESS_REPORT.md`, `docs/TASK_39_VERCEL_READINESS.md`
  16. `docs/TASK_41_UX_ACCEPTANCE_REPORT.md`
  17. `docs/TASK_42_FINAL_VISUAL_CONTENT_AUDIT.md`
  18–21. `docs/TASK_43_ADMIN_PANEL_AUDIT.md`, `docs/TASK_43_CATALOG_COMPLETION_PLAN.md`, `docs/TASK_43_CATALOG_INVENTORY.md`, `docs/TASK_43_MISSING_CONTENT.md`
  22. `docs/TASK_44_ADMIN_PRODUCT_MANAGEMENT_REPORT.md`
  23–26. `docs/TASK_45_ADMIN_UX_ACCEPTANCE_REPORT.md`, `docs/TASK_45_CATALOG_CONTENT_CHECKLIST.md`, `docs/TASK_45_HERO_FEATURED_RECOMMENDATION.md`, `docs/TASK_45_TEST_PRODUCTS_CLEANUP_PLAN.md`
  27–31. `docs/TASK_46_CHOLPON_VARIANT_FILE_MATRIX.md`, `docs/TASK_46_DIGITAL_ASSETS_AUDIT.md`, `docs/TASK_46_PDF_VALIDATION_SPEC.md`, `docs/TASK_46_PURCHASE_GUARD_READINESS.md`, `docs/TASK_46_UPLOAD_FLOW_AUDIT.md`
  32–36. `docs/TASK_47_BUNDLE_ALL_TECHNICAL_SPEC.md`, `docs/TASK_47_DIGITAL_ASSETS_CLEANUP_APPROVAL.md`, `docs/TASK_47_PDF_UPLOAD_RUNBOOK.md`, `docs/TASK_47_PHYSICAL_VALIDATION_PROTOCOL.md`, `docs/TASK_47_R2_READINESS_REPORT.md`
  37–40. `docs/TASK_48_BUNDLE_ALL_IMPLEMENTATION_REPORT.md`, `docs/TASK_48_DATABASE_MIGRATION_REPORT.md`, `docs/TASK_48_PAYMENT_ENTITLEMENT_FLOW.md`, `docs/TASK_48_SECURITY_TEST_REPORT.md`
  41–45. `docs/TASK_49_COMPATIBILITY_TEST_REPORT.md`, `docs/TASK_49_FINAL_REPORT.md`, `docs/TASK_49_MIGRATION_AUDIT.md`, `docs/TASK_49_PAYMENT_ENTITLEMENT_AUDIT.md`, `docs/TASK_49_SECURITY_AUDIT.md`
  46–51. `docs/TASK_50_FINAL_REPORT.md`, `docs/TASK_50_PDF_VALIDATION_AUDIT.md`, `docs/TASK_50_PURCHASE_GUARD_AUDIT.md`, `docs/TASK_50_R2_STORAGE_AUDIT.md`, `docs/TASK_50_TEST_CATALOG_CLEANUP_PLAN.md`, `docs/TASK_50_UPLOAD_PIPELINE_AUDIT.md`
  52–56. `docs/TASK_51_ADMIN_FILES_UX.md`, `docs/TASK_51_FINAL_REPORT.md`, `docs/TASK_51_INSTRUCTION_VALIDATION.md`, `docs/TASK_51_PURCHASE_GUARD_HARDENING.md`, `docs/TASK_51_SECURITY_TESTS.md`
  57–63. `docs/TASK_52_DATABASE_MIGRATION_AUDIT.md`, `docs/TASK_52_DOWNLOAD_SECURITY_AUDIT.md`, `docs/TASK_52_FINAL_REPORT.md`, `docs/TASK_52_FREEDOMPAY_AUDIT.md`, `docs/TASK_52_PRODUCTION_READINESS_MATRIX.md`, `docs/TASK_52_R2_PRODUCTION_AUDIT.md`, `docs/TASK_52_VERCEL_BACKEND_AUDIT.md`
  64–68. `docs/TASK_53_CORS_HARDENING.md`, `docs/TASK_53_FINAL_REPORT.md`, `docs/TASK_53_STORAGE_CONFIGURATION.md`, `docs/TASK_53_TEST_RESULTS.md`, `docs/TASK_53_UPLOAD_LIMITS.md`
  69–76. `docs/TASK_54_ENTITLEMENTS_AUDIT.md`, `docs/TASK_54_FINAL_REPORT.md`, `docs/TASK_54_FREEDOMPAY_CREDENTIALS.md`, `docs/TASK_54_MOCK_GATEWAY_SECURITY.md`, `docs/TASK_54_PAYMENT_STATE_MACHINE.md`, `docs/TASK_54_RESULT_URL_XML.md`, `docs/TASK_54_SIGNATURE_CALLBACK_AUDIT.md`, `docs/TASK_54_TEST_RESULTS.md`
  77–83. `docs/TASK_55_BACKUP_RECOVERY_AUDIT.md`, `docs/TASK_55_BUNDLE_ALL_COMPATIBILITY.md`, `docs/TASK_55_FINAL_REPORT.md`, `docs/TASK_55_MIGRATION_INVENTORY.md`, `docs/TASK_55_MIGRATION_RUNBOOK.md`, `docs/TASK_55_PRODUCTION_DB_STATUS.md`, `docs/TASK_55_SCHEMA_DRIFT_AUDIT.md`
  84–91. `docs/TASK_56_DOWNLOAD_SECURITY.md`, `docs/TASK_56_FINAL_REPORT.md`, `docs/TASK_56_PRODUCT_FILE_READINESS.md`, `docs/TASK_56_R2_BUCKET_AUDIT.md`, `docs/TASK_56_R2_CONNECTIVITY_AUDIT.md`, `docs/TASK_56_R2_CREDENTIALS_AUDIT.md`, `docs/TASK_56_TEST_RESULTS.md`, `docs/TASK_56_UPLOAD_SECURITY.md`
  92–100. `docs/TASK_57_CLEAN_DATABASE_TEST.md`, `docs/TASK_57_DEPENDENCY_MAP.md`, `docs/TASK_57_FINAL_REPORT.md`, `docs/TASK_57_GIT_HISTORY.md`, `docs/TASK_57_LOCAL_DB_RECONCILIATION.md`, `docs/TASK_57_MIGRATION_INVENTORY.md`, `docs/TASK_57_MIGRATION_STRUCTURE.md`, `docs/TASK_57_PRODUCTION_RECONCILIATION_PLAN.md`, `docs/TASK_57_TEST_RESULTS.md`
  101–109. `docs/TASK_58_BACKUP_PITR_AUDIT.md`, `docs/TASK_58_FINAL_REPORT.md`, `docs/TASK_58_MIGRATION_DEPLOYMENT_PLAN.md`, `docs/TASK_58_POSTGRES_COMPATIBILITY.md`, `docs/TASK_58_PRIVATE_DOWNLOAD_CACHE_CONTROL.md`, `docs/TASK_58_PRODUCTION_DB_ACCESS_AUDIT.md`, `docs/TASK_58_PRODUCTION_MIGRATION_HISTORY.md`, `docs/TASK_58_PRODUCTION_SCHEMA_DRIFT.md`, `docs/TASK_58_TEST_RESULTS.md`
  110–117. `docs/TASK_59_BACKUP_PITR_CHECKLIST.md`, `docs/TASK_59_CHECKSUM_MANIFEST.md`, `docs/TASK_59_FINAL_REPORT.md`, `docs/TASK_59_LOCAL_PREREQUISITES.md`, `docs/TASK_59_MIGRATION_DECISION_MATRIX.md`, `docs/TASK_59_OWNER_RUNBOOK.md`, `docs/TASK_59_SQL_EVIDENCE_AUDIT.md`, `docs/TASK_59_TEST_RESULTS.md`
  118–126. `docs/TASK_60_BACKEND_REGRESSION.md`, `docs/TASK_60_FINAL_REPORT.md`, `docs/TASK_60_FRONTEND_QA.md`, `docs/TASK_60_GIT_INTEGRITY.md`, `docs/TASK_60_INTEGRATION_COMPATIBILITY.md`, `docs/TASK_60_PRISMA_AUDIT.md`, `docs/TASK_60_RELEASE_MANIFEST.md`, `docs/TASK_60_SECRET_SCAN.md`, `docs/TASK_60_TEST_RESULTS.md`
  127–133. `docs/TASK_61_CATALOG_PUBLICATION_SAFETY.md`, `docs/TASK_61_FINAL_REPORT.md`, `docs/TASK_61_GUEST_ERROR_HANDLING.md`, `docs/TASK_61_REGISTRATION_UX.md`, `docs/TASK_61_TEST_DATA_INVENTORY.md`, `docs/TASK_61_TEST_DATA_ISOLATION.md`, `docs/TASK_61_TEST_RESULTS.md`
  134. `docs/release/TASK_62_RELEASE_COMMIT_PREPARATION.md` *(создан в TASK 62)*

---

## 4. Проверка 1-to-1 распределения

- `Group 1 (10) + Group 2 (15) + Group 3 (7) + Group 4 (7) + Group 5 (26) + Group 6 (133) = 198` baseline файлов.
- Дубликатов между группами: **0**.
- Неучтённых файлов из `git status --short -uall`: **0**.
- После создания настоящего отчёта (`docs/release/TASK_62_RELEASE_COMMIT_PREPARATION.md`): `198 + 1 = 199` файлов (`Group 6 = 134`).

---

## 5. Исключённые из релиза файлы

- **Из текущего `git status --short -uall`:** **0 файлов** (все 198 baseline + 1 отчёт TASK 62 проверены и не содержат секретов, дампов, временных логов или бинарных артефактов сборки).
- **Успешно исключены через `.gitignore` (находятся на диске, в Git НЕ попадают):**
  - `.env` — локальные переменные окружения и dev-секреты;
  - `prisma/backup_lekalo_zhiide_stage8_pre.dump` — локальный бинарный дамп БД (исключён правилом `*.dump`);
  - `dist/`, `frontend/.next/`, `node_modules/`, `frontend/node_modules/` — артефакты сборки и зависимости;
  - `*.log`, `.DS_Store`, `scratch/` — временные и системные файлы;
  - 18 локальных тестовых E2E-товаров в PostgreSQL `lekalo_zhiide` (живут только в локальной БД, в Git не попадают).

---

## 6. Рекомендуемый порядок будущих коммитов и Commit Messages

Рекомендуемая последовательность основана на графе зависимостей (схема БД → слой хранения/Purchase Guard → платежи/заказы → ядро API/инфра → фронтенд → тесты/документация):

| Порядок | Группа | Рекомендуемый Commit Message | Обоснование порядка | Проверки перед коммитом |
|---:|---|---|---|---|
| **1** | **Group 2** (`15` файлов) | `feat(prisma): reconcile 11 canonical migrations, Bundle ALL schema & production evidence pack` | Базовый слой схемы БД и миграций; от новых полей Prisma зависят все backend-группы | `npx prisma validate`, сверка 11 SHA-256 checksums |
| **2** | **Group 4** (`7` файлов) | `feat(storage): harden R2/S3 fail-closed driver, private Cache-Control, PDF validator & Purchase Guard` | Утилиты `pattern-availability`, `pdf-validator`, `product-readiness` и `storage.module` используются в Group 3 и Group 1 | `npx ts-node tests/task-50-upload-readiness.test.ts`, `tests/task-58-private-cache-control.test.ts` |
| **3** | **Group 3** (`7` файлов) | `feat(payments): implement Bundle ALL checkout and harden FreedomPay webhook & state machine` | Использует схему Group 2 и Purchase Guard Group 4; подготавливает API для Group 1 и Group 5 | `npx ts-node tests/bundle-all-e2e.test.ts`, `tests/task-54-freedompay-hardening.test.ts` |
| **4** | **Group 1** (`10` файлов) | `feat(backend): harden CORS, Fastify urlencoded parser, catalog E2E isolation & container runtime` | Связывает bootstrap, CORS, каталог, кабинет и Docker/Vercel конфиги с Group 2–4 | `npm run build`, `npm test`, `tests/task-53-infra-hardening.test.ts` |
| **5** | **Group 5** (`26` файлов) | `feat(frontend): polish storefront, Bundle ALL UI, admin files UX, guest 401 & mobile registration` | Потребляет обновлённые контракты Backend API (Group 1–4) | `cd frontend && npm run typecheck && npm run build` |
| **6** | **Group 6** (`134` файла) | `test,docs: add TASK 48-61 regression suites, test-data isolation guard & release audit docs` | Фиксирует всю регрессионную тестовую базу и релизную документацию поверх готового кода | Полный прогон `npm test` + всех `tests/task-*.test.ts` |

*(Коммиты в TASK 62 НЕ выполняются — список подготовлен для утверждения перед TASK 63.)*

---

## 7. Результаты регрессионных проверок (Stage 5, свежий прогон TASK 62)

| Проверка | Команда | Exit Code | Результат |
|---|---|---:|---|
| Prisma Validate | `npx prisma validate` | `0` | Schema valid |
| Prisma Status (read-only local `lekalo_zhiide`) | `npx prisma migrate status` | `1` *(ожидаемо)* | 11 migrations detected; локальная dev-БД исторически имеет 2 записи в `_prisma_migrations` (чистый deploy 11/11 доказан в TASK 57) |
| Backend Build | `npm run build` | `0` | Clean TypeScript build |
| Core Backend (`npm test`) | 12 core suites | `0` | **122 / 122 PASS** |
| Bundle ALL (TASK 48/49) | `tests/bundle-all-e2e.test.ts` | `0` | **11 / 11 PASS** |
| Purchase Guard (TASK 51) | `tests/task-51-purchase-guard.test.ts` | `0` | **8 / 8 PASS** |
| Infra Hardening (TASK 53) | `tests/task-53-infra-hardening.test.ts` | `0` | **12 / 12 PASS** |
| FreedomPay (TASK 54) | `tests/task-54-freedompay-hardening.test.ts` | `0` | **12 / 12 PASS** |
| Cache-Control (TASK 58) | `tests/task-58-private-cache-control.test.ts` | `0` | **2 / 2 PASS** |
| UX & Isolation (TASK 61) | `tests/task-61-ux-isolation-safety.test.ts` | `0` | **8 / 8 PASS** |
| Frontend Typecheck | `cd frontend && npm run typecheck` | `0` | 0 TS errors |
| Frontend Build | `cd frontend && npm run build` | `0` | 34/34 routes compiled |

**Итого Backend тесты (свежий прогон TASK 62):** **175 / 175 PASS** (`18/18` сьютов, `0` падений).

---

## 8. Обнаруженные риски и блокеры

1. **[WARNING — Git / `.gitignore`]** Файл `docs/production-evidence/01_production_readonly_audit.sql` (SQL-скрипт из пакета TASK 59) существует на диске, но скрыт правилом `*.sql` в `.gitignore` (в `git status` попали только файлы `02`–`05`). Перед коммитом Group 2 рекомендуется по согласованию добавить `!docs/production-evidence/*.sql` в `.gitignore` (или использовать `git add -f`), чтобы SQL-скрипт не потерялся при релизе.
2. **[BLOCKER — Production Deploy, внешние предпосылки TASK 60]**
   - Production PostgreSQL не верифицирован (ожидается выполнение `01_production_readonly_audit.sql` и подтверждение backup/PITR владельцем);
   - Production Cloudflare R2 бакеты (без `-dev`) и CDN URL не подтверждены;
   - Production credentials FreedomPay не настроены;
   - 17 реальных PDF для «Пальто оверсайз „Чолпон“» не загружены и не верифицированы (`0/17`);
   - Тестовый каталог Production не очищен.

---

## 9. Состояние Git после аудита TASK 62

- Ветка: `adilet/site-design` (без переключений).
- HEAD: `c5a97a2870f8aa505deb330aa8f8f3583e073ac2` (история Git не изменена).
- `git status --short`: `196` записей (`195` до + `1` новая директория `docs/release/`).
- `git status --short -uall`: `199` файлов (`52` modified, `147` untracked).
- Staged: `0`. Conflicts: `0`. Remote: не затронут. Production: не затронут.
