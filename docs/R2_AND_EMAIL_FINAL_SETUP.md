# Cloudflare R2 & Resend Email — Final Production Setup Guide

> Никакие секреты не хранятся в репозитории. В `NODE_ENV=production` оба сервиса работают в режиме **fail-closed** (никакого тихого отката на mock или фиктивной отправки писем).

## 1. Cloudflare R2 (Хранилище файлов)
1. Создать **два отдельных бакета** в Cloudflare R2:
   - Приватный: `lekalojiide-pattern-files-prod` (**Public Access = OFF**, доступ только через Presigned GET URL с TTL 600 с).
   - Публичный: `lekalojiide-product-images-prod` (**Public Access = ON** через кастомный домен `https://cdn.lekalozhiyde.kg`).
2. Создать API Token (Object Read & Write только на эти 2 бакета).
3. Внести в Production `.env` бэкенда:
   - `STORAGE_DRIVER=r2`
   - `R2_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com`
   - `R2_ACCESS_KEY_ID=<token_access_key>`
   - `R2_SECRET_ACCESS_KEY=<token_secret_key>`
   - `R2_PATTERN_BUCKET=lekalojiide-pattern-files-prod`
   - `R2_IMAGES_BUCKET=lekalojiide-product-images-prod`
   - `R2_PUBLIC_IMAGES_URL=https://cdn.lekalozhiyde.kg`
4. Реализованные защиты в `R2StorageService`: запрет исполняемых расширений, проверка **magic bytes** (`%PDF-`, `glTF`, PNG/JPEG/WebP, DXF), лимиты 10/30/50 МБ, SHA-256 метаданные, 3 попытки с exponential backoff на 5xx/429, запрет `getPublicUrl()` для приватного бакета.

## 2. Resend Email (Транзакционная почта)
1. Создать аккаунт в Resend, добавить домен (например `lekalozhiyde.kg`) и прописать DNS-записи:
   - **SPF (TXT):** `v=spf1 include:amazonses.com ~all` (точное значение из панели Resend)
   - **DKIM (CNAME / TXT):** 3 DKIM-ключа из панели Resend
   - **DMARC (TXT на `_dmarc`):** `v=DMARC1; p=quarantine; rua=mailto:admin@lekalozhiyde.kg`
2. Дождаться статуса **Verified** в Resend.
3. Внести в Production `.env` бэкенда:
   - `RESEND_API_KEY=re_<live_key>`
   - `MAIL_FROM="LEKALOZHIYDE <no-reply@lekalozhiyde.kg>"`
   - `ADMIN_ALERT_EMAIL=admin@lekalozhiyde.kg`
4. Проверить через `GET /health/ready` → `infrastructure.mailProvider: "RESEND"`, `infrastructure.mailConfigured: true`.
