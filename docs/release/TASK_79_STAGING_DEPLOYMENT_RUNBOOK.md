# TASK 79 — Staging & Clean Database Deployment Runbook (LEKALO ZHIIDE)

**Назначение:** безопасный пошаговый регламент проверки чистой Staging PostgreSQL, Cloudflare R2, Resend и платежей **до** любого касания Production.

> **ПРАВИЛО:** Никогда не выполнять эти команды против Production DB без отдельного окна релиза и подтверждённого бэкапа/PITR.

---

## 1. Проверка чистой Staging PostgreSQL и 11 миграций (DBA / DevOps)

1. Создать чистую Staging БД PostgreSQL 15/16 (пустая схема `public`, SSL включён).
2. Задать `DATABASE_URL` на Staging БД и выполнить:
   ```bash
   npx prisma validate
   npx prisma migrate deploy
   npx prisma migrate status
   ```
3. **Ожидаемый результат:**
   - Все `11` миграций (`0_init` → `20261204185800_task_57_reconcile_is_verified_default`) применены без ошибок.
   - `prisma migrate status` сообщает `Database schema is up to date!`.
4. Проверить отсутствие дрейфа схемы:
   ```bash
   npx prisma migrate diff \
     --from-schema-datasource prisma/schema.prisma \
     --to-schema-datamodel prisma/schema.prisma \
     --exit-code
   ```
   - Ожидаемый код возврата: `0` (нулевой diff, `file_versions.is_verified` имеет `DEFAULT false`).
5. Выполнить Restore Drill: сделать snapshot Staging БД → восстановить в отдельную временную БД → сверить количество таблиц и контрольную запись → зафиксировать фактические RTO/RPO.

---

## 2. Проверка Cloudflare R2 (DevOps)

1. Убедиться, что:
   - `R2_PATTERN_BUCKET` (совместимый алиас: `R2_BUCKET_PATTERNS`) **приватный** (Public Access = Disabled).
   - `R2_IMAGES_BUCKET` (совместимый алиас: `R2_BUCKET_IMAGES`) подключён к публичному CDN (`R2_PUBLIC_IMAGES_URL`, алиас `R2_PUBLIC_IMAGES_BASE_URL`).
   - CORS на `R2_PATTERN_BUCKET` разрешает только `GET`/`HEAD` с доверенного origin фронтенда (или прямую загрузку браузером).
2. Проверить fail-closed изоляцию:
   - Прямой `GET` на приватный объект без подписи → `403 Forbidden`.
   - `POST /api/v1/cabinet/files/:entitlementId/download-url` возвращает presigned URL с `X-Amz-Signature`, `X-Amz-Expires` в `[60..900]` и `response-cache-control=private, no-store, max-age=0`.
   - Заголовок ответа API содержит `Cache-Control: private, no-store, max-age=0`.

---

## 3. Проверка Resend Email (DevOps)

1. Подтвердить статус `Verified` для домена в Resend (SPF + DKIM + DMARC).
2. Задать `RESEND_API_KEY`, `MAIL_FROM="LEKALO ZHIIDE <no-reply@<verified-domain>>"`, `ADMIN_ALERT_EMAIL`.
3. Проверить в Staging отправку:
   - письма сброса пароля;
   - письма создания заказа;
   - письма подтверждения оплаты.
4. Убедиться, что в логах Backend отсутствуют `RESEND_API_KEY`, полные email покупателей и reset-токены.

---

## 4. Smoke-проверка Staging после деплоя (`NODE_ENV=production`)

1. `GET /api/v1/health/live` → `200 OK`, `GET /api/v1/health/ready` → `200 OK` (PostgreSQL ready).
2. Проверить HTTP Security Headers на Backend и Frontend (`HSTS`, `CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).
3. Проверить production-guards:
   - `isDemo: true` 3D-модели и тестовые товары не видны в `/api/v1/catalog/products`, `/api/v1/catalog/products/:slug`, `/api/v1/catalog/homepage`, но видны в Admin.
   - `mock` платёжный шлюз возвращает `403` в `NODE_ENV=production`.
   - Чекаут без `acceptedLegalTerms: true` возвращает `422 LEGAL_CONSENT_REQUIRED`.
4. Проверить 1 полный сквозной цикл на Staging с sandbox-шлюзом FreedomPay:
   - Регистрация/логин → корзина → чекаут с согласием → оплата → подписанный webhook → появление права в `/cabinet/library` → скачивание по presigned URL → возврат/отзыв → повторное скачивание возвращает `403`.
