# LEKALOZHIYDE — FINAL PRE-LAUNCH BLOCKERS

Все программные проблемы (вне платежей) устранены. Остались только внешние блокеры, зависящие от владельца/технолога:

| # | Блокер | Категория | Что нужно сделать |
|---|---|---|---|
| **1** | **Боевые реквизиты Cloudflare R2** | Реквизиты | Создать приватный `R2_PATTERN_BUCKET` и публичный `R2_IMAGES_BUCKET`, задать `STORAGE_DRIVER=r2`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_IMAGES_URL`. |
| **2** | **Боевой Resend + DNS (SPF/DKIM/DMARC)** | Реквизиты | Создать `RESEND_API_KEY`, верифицировать домен в Resend, прописать DNS-записи и задать `MAIL_FROM`, `ADMIN_ALERT_EMAIL`. |
| **3** | **Физический отшив Юбки 44** | Физический тест | Распечатать `skirt_full_tiled_a4.pdf` 1:1, проверить квадрат 100×100 мм, сшить макет, загрузить протокол `PHYSICALLY_VERIFIED` → `PRODUCTION_APPROVED`. |
| **4** | **Миграция Neon Production DB** | Разрешение владельца | Сделать Neon snapshot/backup → получить разрешение → применить миграции по `PRODUCTION_DATABASE_FINAL_RUNBOOK.md`. |
| **5** | **Git Commit, Push, Merge (`main`) и Deploy** | Разрешение владельца | Одобрить сохранение `adilet/site-design`, merge в `main` и публикацию Backend + Vercel. |
| **6** | **Онлайн-оплата (намеренно отложена)** | Отложенный блок | Подключение боевого эквайринга (Freedom Pay / Optima Bank) выделено в отдельный этап после всех остальных проверок. |
