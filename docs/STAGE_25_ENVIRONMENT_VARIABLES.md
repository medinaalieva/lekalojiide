# STAGE 25 — Production Environment Variables Reference (LEKALOZHIYDE)

> **Никакие реальные секреты, пароли и ключи не хранятся в репозитории и не публикуются в этом файле.**

## 1. Backend (NestJS + Fastify)

| Переменная | Обязательна | Назначение | Пример / Формат |
|---|---|---|---|
| `NODE_ENV` | Да | Режим запуска | `production` |
| `PORT` | Да | HTTP-порт сервера | `4000` |
| `DATABASE_URL` | Да | Production PostgreSQL (Neon, SSL) | `postgresql://user:pass@host/db?sslmode=require` |
| `JWT_SECRET` | Да | Подпись Access/Refresh JWT (≥ 64 байт) | `<random-64-byte-hex>` |
| `APP_URL` | Да | Публичный HTTPS URL бэкенда (для webhook) | `https://api.lekalozhiyde.kg` |
| `FRONTEND_URL` | Да | Публичный HTTPS URL витрины (CORS/редиректы) | `https://lekalojiide.vercel.app` |
| `STORAGE_DRIVER` | Да | Драйвер хранилища (`r2` в production) | `r2` |
| `R2_ENDPOINT` | Да (при `r2`) | S3-совместимый endpoint Cloudflare R2 | `https://<account_id>.r2.cloudflarestorage.com` |
| `R2_ACCESS_KEY_ID` | Да (при `r2`) | Access Key ID токена R2 | `<r2-access-key>` |
| `R2_SECRET_ACCESS_KEY` | Да (при `r2`) | Secret Access Key токена R2 | `<r2-secret-key>` |
| `R2_PATTERN_BUCKET` | Да (при `r2`) | Приватный бакет PDF/DXF лекал | `lekalojiide-pattern-files-prod` |
| `R2_IMAGES_BUCKET` | Да (при `r2`) | Публичный бакет изображений/3D | `lekalojiide-product-images-prod` |
| `R2_PUBLIC_IMAGES_URL` | Рекомендуется | Публичный CDN-домен для бакета изображений | `https://cdn.lekalozhiyde.kg` |
| `PAYMENT_GATEWAY_PROVIDER` | Да | Платёжный провайдер | `FREEDOM_PAY` |
| `FREEDOM_PAY_TEST_MODE` | Да | `false` для боевых платежей | `false` |
| `FREEDOM_PAY_API_URL` | Да | Боевой API Freedom Pay | `https://api.freedompay.kg` |
| `FREEDOM_PAY_MERCHANT_ID` | Да (live) | Боевой Merchant ID | `<merchant-id>` |
| `FREEDOM_PAY_SECRET_KEY` | Да (live) | Секретный ключ подписи `pg_sig` | `<secret-key>` |
| `RESEND_API_KEY` | Да (prod mail) | API-ключ Resend для отправки писем | `re_<token>` |
| `MAIL_FROM` | Да (prod mail) | Верифицированный адрес отправителя | `LEKALOZHIYDE <no-reply@lekalozhiyde.kg>` |
| `ADMIN_ALERT_EMAIL` | Рекомендуется | Почта для критических оповещений | `admin@lekalozhiyde.kg` |

## 2. Frontend (Next.js / Vercel)

| Переменная | Обязательна | Назначение | Пример |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Да | Публичный URL сайта (SEO, sitemap, metadata) | `https://lekalojiide.vercel.app` |
| `INTERNAL_API_URL` | Да | URL бэкенда для SSR/проксирования API | `https://api.lekalozhiyde.kg` |
| `NEXT_PUBLIC_API_URL` | Опционально | Публичный URL API (если не через rewrite) | `https://api.lekalozhiyde.kg` |
