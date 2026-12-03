# STAGE 26 — Blockers & Required Owner Actions (LEKALOZHIYDE)

## 1. Блокеры коммерческого запуска (всё программное готово — остались внешние действия)

| # | Блокер | Тип | Кто закрывает | Конкретное действие |
|---|---|---|---|---|
| **B-1** | **Боевые ключи Freedom Pay** | `CREDENTIALS` | Владелец | Получить `FREEDOM_PAY_MERCHANT_ID`, `FREEDOM_PAY_SECRET_KEY`, `FREEDOM_PAY_API_URL=https://api.freedompay.kg`, прописать webhook URL `https://<api>/api/v1/payments/webhooks/freedompay`. |
| **B-2** | **Боевой Email (Resend + DNS)** | `CREDENTIALS` | Владелец | Создать ключ `RESEND_API_KEY`, настроить SPF/DKIM/DMARC на домене `MAIL_FROM`, задать `ADMIN_ALERT_EMAIL`. |
| **B-3** | **Production Cloudflare R2** | `CREDENTIALS` | Владелец | Создать приватный бакет `R2_PATTERN_BUCKET` и публичный `R2_IMAGES_BUCKET`, выдать API-ключи `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` и CDN URL. |
| **B-4** | **Миграция Production Neon DB** | `APPROVAL` | Владелец + Dev | Получить разрешение владельца → сделать Neon snapshot → применить `STAGE_25_DATABASE_MIGRATION_PLAN.md`. |
| **B-5** | **Физический отшив первого товара** | `PHYSICAL` | Конструктор / Технолог | Отшить макет юбки 44 по `STAGE_26_PHYSICAL_VALIDATION_PLAN.md` и зафиксировать протокол `PHYSICALLY_VERIFIED` → `PRODUCTION_APPROVED`. |
| **B-6** | **Git Commit, Push, Merge в `main` и Deploy** | `APPROVAL` | Владелец | Дать разрешение на сохранение ветки `adilet/site-design`, PR/merge в `main` и деплой Backend + Vercel. |
