# TASK 32 — FINAL RELEASE CHECKLIST (LEKALO ZHIIDE)

## Этап A — Git и релиз кода (требуется разрешение владельца)
- [ ] Проверить `git status` на ветке `adilet/site-design` (убедиться, что нет `.env` и секретов).
- [ ] Сделать структурированный `git commit` и `git push origin adilet/site-design`.
- [ ] Дождаться зелёного прогона GitHub Actions (`.github/workflows/ci.yml`).
- [ ] Выполнить PR Review и merge `adilet/site-design` → `main`.

## Этап B — Внешние сервисы и переменные окружения (владелец)
- [ ] Настроить Cloudflare R2: приватный `R2_PATTERN_BUCKET` (Public OFF) + публичный `R2_IMAGES_BUCKET` + `R2_PUBLIC_IMAGES_URL` + `R2_CORS_POLICY_PROD`.
- [ ] Настроить Resend: домен Verified (SPF, DKIM, DMARC) + `RESEND_API_KEY`, `MAIL_FROM`, `ADMIN_ALERT_EMAIL`.
- [ ] Задать сильный `JWT_SECRET` (≥ 64 байт), `NODE_ENV=production`, `APP_URL`, `FRONTEND_URL` на хостинге Backend.
- [ ] Задать `NEXT_PUBLIC_SITE_URL` и `INTERNAL_API_URL` в Vercel.

## Этап C — Production Database (Neon PostgreSQL)
- [ ] Создать ветку-снимок `backup-pre-launch-YYYYMMDD` в Neon и локальный `pg_dump`.
- [ ] Проверить валидность бэкапа (`pg_restore --list`).
- [ ] Применить недостающие SQL-миграции (включая `manual_password_reset_tokens.sql` и `stage_19_measurement_profiles.sql`) в транзакции.

## Этап D — Деплой и Smoke Test
- [ ] Развернуть Backend (`npm ci && npx prisma generate && npm run build && node dist/main.js`).
- [ ] Проверить `GET https://<api>/health` (`ok`) и `GET https://<api>/health/ready` (`ready`, `database: connected`, `r2Configured: true`, `mailConfigured: true`).
- [ ] Развернуть Frontend в Vercel, проверить HTTPS, HSTS, Desktop + Mobile (`390×844`), 0 консольных ошибок.
- [ ] Проверить реальную отправку письма сброса пароля через Resend и загрузку тестового файла в R2.

## Этап E — Первый коммерческий товар и оплата
- [ ] Отшить физический макет Юбки 44 по `TASK_29_SKIRT_44_PHYSICAL_VALIDATION.md`.
- [ ] Загрузить 4 фото и замеры через `/admin/constructor/[id]` → получить `PHYSICALLY_VERIFIED` → `PRODUCTION_APPROVED`.
- [ ] Опубликовать товар в каталог через Store Bridge (с соблюдением Production Gatekeeper).
- [ ] Отдельным этапом подключить боевой эквайринг (Freedom Pay / Optima Bank) и выполнить контрольную покупку.
