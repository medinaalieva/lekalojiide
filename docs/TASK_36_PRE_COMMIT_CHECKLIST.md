# TASK 36 — PRE-COMMIT CHECKLIST (LEKALO ZHIIDE)

- [x] **Ветка проверена:** `adilet/site-design` (`HEAD`: `a38b310`), `main` (`11856e2`) не изменился (`0` позади, `48` впереди).
- [x] **Точный учёт файлов:** 106 файлов распределены 1-к-1 по 6 группам без дублирования и потерь (`2 + 10 + 29 + 8 + 15 + 42 = 106`).
- [x] **Секреты:** 0 утечек в коде, тестах и документации; `.env*`, `dist/`, `.next/` защищены `.gitignore`.
- [x] **Миграции Prisma:** `prisma/schema.prisma` валидна (`npx prisma validate`), `stage_19_measurement_profiles.sql` обратно совместима.
- [x] **Сохранность Stages 19–35:** все модули, 7 генераторов, XPBD 3D, Tech Pack, Physical Validation Workflow, R2 и Resend сохранены полностью.
- [ ] **Получено явное разрешение владельца** на выполнение 6 коммитов и `git push origin adilet/site-design`.
- [ ] **После 6 коммитов:** `git status` показывает чистое дерево (`working tree clean`), `npm run build` и `frontend next build` проходят с exit 0.
- [ ] **Перед merge в `main`:** зелёный GitHub Actions CI, проверка Neon backup и production Env (во избежание fail-closed старта без `R2_*` и `RESEND_API_KEY`).
