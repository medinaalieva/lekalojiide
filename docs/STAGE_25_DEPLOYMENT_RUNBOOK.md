# STAGE 25 — Production Deployment Runbook (LEKALOZHIYDE)

> **Внимание:** Этот документ является пошаговой инструкцией. Ни один из шагов не выполняется автоматически без явного разрешения владельца проекта.

## 1. Предварительные условия (Pre-Flight Checklist)
1. Код слит в целевую релизную ветку и зелёный CI (`.github/workflows/ci.yml`).
2. Получены и сохранены в секретах хостинга (НЕ в Git!) все обязательные переменные из `STAGE_25_ENVIRONMENT_VARIABLES.md`:
   - `DATABASE_URL` (production Neon PostgreSQL + SSL `sslmode=require`)
   - `JWT_SECRET` (≥ 64 случайных байта)
   - `STORAGE_DRIVER=r2` + боевые ключи Cloudflare R2 (`R2_*`)
   - `PAYMENT_GATEWAY_PROVIDER=FREEDOM_PAY`, `FREEDOM_PAY_TEST_MODE=false` + боевые `FREEDOM_PAY_MERCHANT_ID`, `FREEDOM_PAY_SECRET_KEY`
   - `RESEND_API_KEY`, `MAIL_FROM` (с настроенными SPF/DKIM/DMARC), `ADMIN_ALERT_EMAIL`
3. Создан свежий snapshot / branch backup production БД Neon.

## 2. Шаг 1 — Миграция базы данных (сначала, обратно совместимо)
Выполнить строго по `STAGE_25_DATABASE_MIGRATION_PLAN.md`:
1. Проверить подключение `SELECT version();`.
2. Применить недостающие SQL-миграции в транзакции.
3. Проверить наличие таблиц (`measurement_profiles`, `garment_projects`, `pattern_pieces`, `simulation_runs`, `products`, `product_variants`).

## 3. Шаг 2 — Сборка и деплой Backend (NestJS + Fastify)
1. `npm ci`
2. `npx prisma generate`
3. `npm run build`
4. Запуск: `node dist/main.js` (с `NODE_ENV=production`).
5. Проверка проб:
   - `GET https://<api-domain>/health` → `200 OK`, `status: "ok"`
   - `GET https://<api-domain>/health/ready` → `200 OK`, `database.status: "connected"`, `infrastructure.r2Configured: true`, `infrastructure.mailConfigured: true`, `infrastructure.paymentTestMode: false`.

## 4. Шаг 3 — Деплой Frontend (Vercel)
1. Задать переменные окружения в Vercel (`NEXT_PUBLIC_SITE_URL`, `INTERNAL_API_URL` / `NEXT_PUBLIC_API_URL`).
2. Запустить Preview Deployment и проверить рендер каталога, авторизацию, `/admin/constructor`, `/admin/measurements`, `/admin/products`.
3. Выполнить Promote to Production.
4. Проверить HTTPS-сертификат и заголовки безопасности (`Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`).

## 5. Шаг 4 — Пост-релизный Smoke Test
1. Регистрация тестового пользователя → проверка доставки приветственного письма через Resend.
2. Запрос сброса пароля → проверка доставки письма и валидности ссылки.
3. Проверка каталога и 3D-просмотрщика.
4. Контрольная покупка 1 реального физически проверенного товара через Freedom Pay (Stage 26) → проверка webhook, создания `PurchaseEntitlement` и скачивания PDF из приватного R2 по Presigned URL (TTL 600 с).
