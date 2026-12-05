# TASK 39 — GITHUB CI AUDIT (LEKALO ZHIIDE)

> **Файл workflow:** `.github/workflows/ci.yml` (`LEKALOZHIYDE Production CI/CD Pipeline`)  
> **Статус CI для новых 6 коммитов (`1879c36`..`c5a97a2`):** **`NOT RUN`** *(коммиты находятся только локально и ещё не отправлены на GitHub; старые запуски CI не считаются проверкой новых коммитов).*

## 1. Аудит `.github/workflows/ci.yml`
- **Триггеры:** `push` в `adilet/site-design` и `main`, `pull_request` в `main`.
- **Job:** `audit-and-test` (`ubuntu-latest`, Node.js 20 LTS + сервис `postgres:15-alpine`).
- **Шаги проверки:**
  1. `npm ci` (root/backend)
  2. `npx prisma validate`
  3. `npx prisma generate`
  4. `npx tsc --noEmit && npm run build` (backend)
  5. `npx ts-node tests/payment.test.ts && npx ts-node tests/stage-22-trousers.test.ts && npx ts-node tests/stage-22-bodice-sleeve.test.ts`
  6. `cd frontend && npm ci && npx tsc --noEmit && npm run build` (с `NEXT_PUBLIC_SITE_URL="https://lekalojiide.vercel.app"`, `INTERNAL_API_URL="http://127.0.0.1:4000"`).

## 2. Branch Protection & GitHub Actions History
- **GitHub CLI (`gh`) в локальной среде:** отсутствует (`command not found`).
- **Required Checks / Branch Protection для `main`:** **`UNKNOWN`** (проверяется владельцем в GitHub → `Settings → Branches → Branch protection rules`).
- **Существующие GitHub Actions runs:** **`UNKNOWN`** локально без `gh` (проверяется в GitHub → `Actions` после `git push origin adilet/site-design`).
- **Вывод:** после разрешения на `git push origin adilet/site-design` workflow `ci.yml` запустится автоматически и подтвердит все 6 новых коммитов в облаке GitHub.
