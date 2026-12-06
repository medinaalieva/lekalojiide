# TASK 77 — Safe Release Plan & Exact Commit Manifest (LEKALO ZHIIDE)

**Проект:** LEKALO ZHIIDE  
**Рабочая ветка:** `adilet/site-design`  
**Текущий HEAD:** `7fe74929c6f377826b48c3444cfab42261dc2960`  
**Всего файлов в рабочей директории (TASK 71–77):** `54` файла (`24` tracked modified + `30` untracked).

> **ВАЖНО:** В рамках TASK 77 коммиты, push, PR и деплой **НЕ выполнялись**. Данный манифест подготовлен для последующего безопасного выполнения только после отдельного подтверждения владельца.

---

## 1. Точный Commit Manifest (6 атомарных коммитов, 54 файла)

### Commit 1 — `docs(release): add TASK 71-72 post-commit audit and launch execution plan` (11 файлов)
- `docs/release/TASK_71_COMMIT_FILE_INVENTORY.md`
- `docs/release/TASK_71_FINAL_HANDOFF.md`
- `docs/release/TASK_71_POST_COMMIT_INTEGRITY_AUDIT.md`
- `docs/legal/TASK_72_LEGAL_LAUNCH_PACK.md`
- `docs/payments/TASK_72_PAYMENT_LAUNCH_PACK.md`
- `docs/products/TASK_72_CHOLPON_LAUNCH_PACK.md`
- `docs/release/TASK_72_COMPLETION_REPORT.md`
- `docs/release/TASK_72_INFRASTRUCTURE_LAUNCH_PACK.md`
- `docs/release/TASK_72_LAUNCH_DEPENDENCY_MAP.md`
- `docs/release/TASK_72_MASTER_LAUNCH_TRACKER.md`
- `docs/release/TASK_72_OWNER_ACTION_SHEET.md`

### Commit 2 — `feat(legal,checkout): enforce checkout legal consent and clean legal pages (TASK 73)` (13 файлов)
- `src/modules/orders/orders.dto.ts`
- `src/modules/orders/orders.controller.ts`
- `src/modules/orders/orders.service.ts`
- `frontend/src/config/legal.ts`
- `frontend/src/app/checkout/page.tsx`
- `frontend/src/app/terms/page.tsx`
- `frontend/src/app/privacy/page.tsx`
- `frontend/src/app/delivery/page.tsx`
- `frontend/src/app/returns/page.tsx`
- `frontend/src/app/contacts/page.tsx`
- `tests/task-73-legal-checkout-hygiene.test.ts`
- `docs/legal/TASK_73_LEGAL_CONSENT_IMPLEMENTATION.md`
- `docs/release/TASK_73_COMPLETION_REPORT.md`

### Commit 3 — `fix(brand,auth): unify LEKALO ZHIIDE spelling and fix empty-body auth refresh (TASK 74)` (14 файлов)
- `frontend/src/lib/auth-context.tsx`
- `frontend/src/components/ui/Logo.tsx`
- `frontend/src/app/layout.tsx`
- `frontend/src/app/page.tsx`
- `frontend/src/app/catalog/page.tsx`
- `frontend/src/app/catalog/[slug]/page.tsx`
- `frontend/src/app/admin/layout.tsx`
- `frontend/src/app/admin/page.tsx`
- `frontend/src/app/admin/measurements/page.tsx`
- `frontend/src/app/admin/constructor/[id]/page.tsx`
- `frontend/src/app/payment/mock/[idempotencyKey]/page.tsx`
- `tests/task-74-brand-and-auth-refresh.test.ts`
- `docs/release/TASK_74_IMPLEMENTATION.md`
- `docs/release/TASK_74_COMPLETION_REPORT.md`

### Commit 4 — `docs(release): add TASK 75 commercial launch readiness audit and roadmap` (4 файла)
- `docs/release/TASK_75_PRODUCTION_READINESS_AUDIT.md`
- `docs/release/TASK_75_MASTER_BLOCKER_REGISTER.md`
- `docs/release/TASK_75_EXECUTION_ROADMAP.md`
- `docs/release/TASK_75_COMPLETION_REPORT.md`

### Commit 5 — `feat(security,delivery): add catalog demo guard, CSP/Cache-Control, Cholpon preflight and E2E (TASK 76)` (9 файлов)
- `src/modules/catalog/catalog.service.ts`
- `src/modules/cabinet/cabinet.controller.ts`
- `src/main.ts`
- `frontend/next.config.js`
- `scripts/preflight-cholpon-pdfs.ts`
- `tests/task-76-local-safety-and-preflight.test.ts`
- `tests/task-76-digital-delivery-e2e.test.ts`
- `docs/release/TASK_76_IMPLEMENTATION.md`
- `docs/release/TASK_76_COMPLETION_REPORT.md`

### Commit 6 — `docs(release): add TASK 77 final technical audit and safe release plan` (3 файла)
- `docs/release/TASK_77_FINAL_TECHNICAL_AUDIT.md`
- `docs/release/TASK_77_SAFE_RELEASE_PLAN.md`
- `docs/release/TASK_77_COMPLETION_REPORT.md`

**Контрольная сумма:** `11 + 13 + 14 + 4 + 9 + 3 = 54` файла (`0` дублей, `0` пропущенных файлов, `0` секретов).

---

## 2. Безопасный порядок релиза (после одобрения коммитов)

1. **Этап A — Локальные коммиты (Code Freeze):** выполнить 6 коммитов по манифесту выше в ветке `adilet/site-design`, проверить `git status` (clean) и прогнать финальную верификацию сборок/тестов.
2. **Этап B — Закрытие внешних блокеров (NO-GO → GO Gate):**
   - **B-01 / B-02:** Развернуть Production PostgreSQL с PITR и провести Backup/Restore Drill; применить все 11 миграций через `npx prisma migrate deploy`.
   - **B-03 / B-04:** Настроить Production Cloudflare R2 (приватный бакет выкроек + публичный CDN изображений) и Resend (SPF/DKIM/DMARC).
   - **B-05:** Внести реальные юридические реквизиты продавца в `frontend/src/config/legal.ts` (ИП/ОсОО, ИНН, адрес, контакты).
   - **B-06:** Передать 17 оригинальных PDF-выкроек «Пальто оверсайз Чолпон», прогнать `npx ts-node scripts/preflight-cholpon-pdfs.ts` до `17/17 PASS`, выполнить физическую проверку масштаба 10×10 см и загрузить в Production R2.
   - **B-07:** Подключить Production FreedomPay merchant/secret (либо получить официальную документацию и реализовать `OptimaBankGateway`), проверить live webhook signature и live refund.
3. **Этап C — Staging/Production Deploy & Smoke Check:** деплой Backend и Frontend, проверка `/api/v1/health/ready`, HTTP security headers, `NODE_ENV=production` guards (`mock` gateway = 403, `isDemo` 3D = скрыты), один контролируемый живой платёж + скачивание + возврат.
4. **Этап D — План отката (Rollback):** при любой критичной проблеме — немедленный откат Vercel/Backend релиза на предыдущий стабильный образ, временное отключение публичной витрины/покупок, восстановление БД из PITR-снимка без потери логов транзакций.
