# TASK 52 — PRODUCTION READINESS MATRIX

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Дата аудита:** 2026-12-04

---

## Сводная таблица готовности инфраструктуры

| Компонент | Что проверить | Результат | Что требуется |
| --- | --- | --- | --- |
| **Vercel** | Frontend (`next.config.js`, `vercel.json`, rewrites, env, bundle secrets) | **`CONFIGURED BUT UNVERIFIED`** | Убрать `"STORAGE_DRIVER": "vfs"` из `vercel.json`; задать `INTERNAL_API_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL` в Vercel Production/Preview; проверить реальный Preview/Production deploy и домены (секреты в bundle: `0`, проверено локально). |
| **Backend** | Hosting (`Dockerfile`, `main.ts`, CORS/CSRF, bodyLimit, health, shutdown) | **`BLOCKED`** | Исправить `Dockerfile`/`docker-entrypoint.sh` дефолт `STORAGE_DRIVER=s3` → `r2`; убрать `...DEV_ORIGINS` из `DEFAULT_ALLOWED_ORIGINS` в `NODE_ENV=production` (`http.config.ts`); согласовать `bodyLimit` (`55 МБ`) с лимитом bulk upload (`150 МБ`); подтвердить живой Production host, HTTPS и env. |
| **PostgreSQL** | Schema / migrations (`prisma migrate deploy`, `_prisma_migrations`, legacy `.sql`) | **`BLOCKED`** | Проверить `_prisma_migrations` в Production DB (read-only) и консолидировать/разрешить 7 плоских `.sql` файлов этапов 5–19, которые `prisma migrate deploy` не видит; сделать `pg_dump` и применить `20261204174200_task_48_full_bundle_all` в Production. |
| **Cloudflare R2** | Private storage (pattern bucket, images bucket, prod guard, presigned URLs) | **`CONFIGURED BUT UNVERIFIED`** | Код безопасности `VERIFIED LOCALLY`, но нужны отдельные production-бакеты без суффикса `-dev`, настроенный `R2_PUBLIC_IMAGES_URL`, CORS `R2_CORS_POLICY_PROD` и живая read-only `HeadObject` проверка из Production-сети. |
| **FreedomPay** | Payment gateway (credentials, production guard, status API, return/callback URLs) | **`BLOCKED`** | Устранить P0 fallback на `MockPaymentGateway` в `NODE_ENV=production` (`payments.module.ts`) и P0 hardcoded secret в `generateSignature` (`freedom-pay.gateway.ts`); реализовать реальный `fetchPaymentStatus`; получить и настроить боевые `MERCHANT_ID`, `SECRET_KEY`, `API_URL`, `APP_URL`, `FRONTEND_URL`. |
| **Webhooks** | Signature / idempotency / terminal states / form-urlencoded / XML response | **`BLOCKED`** | Логика транзакций, суммы/валюты, идемпотентности и terminal states `VERIFIED LOCALLY`, но для реального FreedomPay отсутствуют `@fastify/formbody` и XML-ответ (`generateWebhookResponse`) в `PaymentWebhooksController`, плюс нужно закрыть P0 fallback secret. |
| **Downloads** | Entitlement security (IDOR, TTL, revoked/expired, no `s3Key` leak, rate limit) | **`VERIFIED LOCALLY`** | Вся серверная логика и IDOR-защита подтверждены E2E-тестами на локальной PostgreSQL; после настройки Production R2 выполнить контрольную проверку реального presigned GET download в Production. |
| **Product «Чолпон»** | 17 реальных PDF (16 выкроек + 1 инструкция) + физическая проверка 1:1 | **`MISSING`** | Загрузить 8 A4 + 8 PLOTTER_900 + 1 инструкцию PDF, выполнить физическую проверку 1:1 (`100 ± 1 мм`), вручную верифицировать 16/16, скрыть demo 3D-модель и выполнить согласованную очистку 3 тестовых товаров. |
