# TASK 34 — ENVIRONMENT CONFIGURATION MATRIX (LEKALO ZHIIDE)

> **Правило безопасности:** Реальные значения секретов НИКОГДА не записываются в этот документ, в Git или в логи.

| Переменная | Назначение | Где настраивается | Обязательность | Способ безопасной проверки (без вывода значения) |
|---|---|---|---|---|
| `NODE_ENV` | Включает production-защиты (HSTS, fail-closed R2/Resend/Payments) | Backend Host Env | **Обязательно** (`production`) | `GET /health` → `environment: "production"` |
| `PORT` | HTTP-порт NestJS/Fastify | Backend Host Env | **Обязательно** (напр. `4000`) | `GET /health` → HTTP `200 OK` |
| `DATABASE_URL` | Строка подключения Neon PostgreSQL (`sslmode=require`) | Backend Host Secret | **Обязательно** | `GET /health/ready` → `database.status: "connected"` |
| `JWT_SECRET` | Секрет подписи JWT (≥ 64 байт) | Backend Host Secret | **Обязательно** | Старт backend без ошибки `JWT_SECRET` + успешный login |
| `APP_URL` | Публичный HTTPS URL Backend API (для webhook) | Backend Host Env | **Обязательно** | Проверка URL в конфиге хостинга (`https://...`) |
| `FRONTEND_URL` | Публичный HTTPS URL витрины (CORS, ссылки `/reset-password`, `/cabinet`) | Backend Host Env | **Обязательно** | Запрос сброса пароля → ссылка ведёт на `https://<frontend>/reset-password` |
| `STORAGE_DRIVER` | Драйвер хранилища (`r2`) | Backend Host Env | **Обязательно** (`r2`) | `GET /health/ready` → `infrastructure.storageDriver: "r2"` |
| `R2_ENDPOINT` | S3 endpoint Cloudflare R2 (`https://<id>.r2.cloudflarestorage.com`) | Backend Host Env | **Обязательно** | `GET /health/ready` → `infrastructure.r2Configured: true` |
| `R2_ACCESS_KEY_ID` | Access Key ID токена R2 | Backend Host Secret | **Обязательно** | Старт backend без `R2_CONFIG_INVALID` (в логах только `maskSecret`) |
| `R2_SECRET_ACCESS_KEY` | Secret Access Key токена R2 | Backend Host Secret | **Обязательно** | Тестовая загрузка изображения админом → `201 Created` |
| `R2_PATTERN_BUCKET` | Имя приватного prod-бакета выкроек (без `-dev`, Public OFF) | Backend Host Env | **Обязательно** | Прямой `GET` без подписи → `403`; Presigned URL → `200` |
| `R2_IMAGES_BUCKET` | Имя публичного prod-бакета изображений (без `-dev`) | Backend Host Env | **Обязательно** | Загрузка обложки товара → отображается на витрине |
| `R2_PUBLIC_IMAGES_URL` | Публичный HTTPS CDN URL бакета изображений | Backend Host Env | **Обязательно** | `curl -I https://<cdn>/...` → `200 OK` |
| `RESEND_API_KEY` | Боевой API-ключ Resend (`re_...`) | Backend Host Secret | **Обязательно** | `GET /health/ready` → `infrastructure.mailConfigured: true` |
| `MAIL_FROM` | Верифицированный отправитель (`LEKALOZHIYDE <no-reply@...>`) | Backend Host Env | **Обязательно** | Тестовое письмо сброса пароля доставлено с SPF/DKIM PASS |
| `ADMIN_ALERT_EMAIL` | Email администратора для критических оповещений | Backend Host Env | Рекомендуется | Проверка в настройках Env |
| `PAYMENT_GATEWAY_PROVIDER` | Провайдер оплаты (`FREEDOM_PAY` — при включении оплат) | Backend Host Env | **Отложено (блок D)** | `GET /health/ready` → `infrastructure.paymentProvider` |
| `FREEDOM_PAY_TEST_MODE` | `false` для боевых платежей | Backend Host Env | **Отложено (блок D)** | `GET /health/ready` → `infrastructure.paymentTestMode: false` |
| `FREEDOM_PAY_API_URL` | `https://api.freedompay.kg` | Backend Host Env | **Отложено (блок D)** | Проверка в Env хостинга |
| `FREEDOM_PAY_MERCHANT_ID` | Боевой Merchant ID Freedom Pay | Backend Host Secret | **Отложено (блок D)** | Инициализация платежа не падает с `FREEDOM_PAY_CREDENTIALS_MISSING` |
| `FREEDOM_PAY_SECRET_KEY` | Секрет подписи `pg_sig` Freedom Pay | Backend Host Secret | **Отложено (блок D)** | Валидация подписи боевого webhook |
| `NEXT_PUBLIC_SITE_URL` | Публичный HTTPS URL сайта (SEO, sitemap, metadata) | Vercel Env (Prod) | **Обязательно** | Проверка `/sitemap.xml` и `<link rel="canonical">` |
| `INTERNAL_API_URL` | URL Backend API для SSR/проксирования Next.js | Vercel Env (Prod) | **Обязательно** | SSR `/catalog` загружает реальные товары без 500 |
| `NEXT_PUBLIC_API_URL` | Публичный URL API (если клиент обращается напрямую) | Vercel Env (Опц.) | Опционально | Проверка сетевых запросов в DevTools (0 CORS-ошибок) |
