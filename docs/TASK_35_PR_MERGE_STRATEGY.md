# TASK 35 — PR & MERGE STRATEGY (`adilet/site-design` → `main`)

## 1. Рекомендуемая стратегия слияния
- **Метод слияния:** **Standard Merge Commit (`Create a merge commit`)** в GitHub Pull Request — НЕ `Squash` и НЕ `Rebase/Force-Push`.
- **Почему:** сохраняет полную аудируемую хронологию 48 существующих коммитов (`c0203fa`..`a38b310`) + 6 новых логических коммитов (Stages 19–35), и позволяет выполнить чистый `git revert -m 1 <merge_sha>` одной командой при экстренном откате.

## 2. Пошаговый порядок переноса в `main` (после разрешения владельца)
1. **Предварительная синхронизация:** `git fetch origin` → проверить, что `origin/main` по-прежнему `11856e2` (`0` новых коммитов).
2. **Локальная фиксация в `adilet/site-design`:** создать 6 логических коммитов по `TASK_35_COMMIT_GROUPING_PLAN.md` с проверкой `git diff --cached` перед каждым коммитом (0 секретов).
3. **Публикация ветки:** `git push origin adilet/site-design` (строго без `--force`).
4. **Открытие Pull Request:** `adilet/site-design` → `main` на GitHub с приложением `TASK_34_GO_NO_GO_CHECKLIST.md`.
5. **Обязательные проверки PR:**
   - GitHub Actions CI (`.github/workflows/ci.yml`) — 100% зелёный.
   - Vercel Preview Deployment — проверка Desktop & Mobile без ошибок.
   - Code Review владельца (включая `prisma/schema.prisma`, `freedom-pay.gateway.ts`, `storage.module.ts`, `mail.service.ts`).
6. **Merge в `main`:** только после явного одобрения владельца и создания бэкапа Neon Production DB.
7. **Тегирование релиза:** после успешного merge создать аннотированный тег `v1.0.0-prelaunch` (по желанию владельца).
