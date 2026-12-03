# STAGE 25 — Production Readiness Audit (LEKALOZHIYDE)

> **Дата аудита:** 2026-12-01  
> **Ветка:** `adilet/site-design`  
> **Вердикт:** **CODE READY / INFRASTRUCTURE BLOCKED ON LIVE CREDENTIALS** — программная часть, безопасность и тесты готовы, но коммерческий запуск **заблокирован** до предоставления боевых ключей (Freedom Pay, Resend, Cloudflare R2 Production, Neon Production migration approval) и физического отшива первого товара.

---

## 1. Полная матрица аудита компонентов (19 компонентов)

| # | Компонент | Текущее состояние | Выявленные проблемы | Необходимые действия |
|---|---|---|---|---|
| 1 | **Backend NestJS (Fastify)** | `READY` | Отсутствовали HTTP Security Headers (`X-Frame-Options`, `nosniff`, `HSTS`) — **исправлено в Stage 25**. | Развернуть на production-хостинге (Render/Railway/VPS) за HTTPS. |
| 2 | **Frontend Next.js 13.5** | `READY` | Необходимо проверять `next build` в CI и production env `NEXT_PUBLIC_SITE_URL` / `INTERNAL_API_URL`. | Задать production env в Vercel; не деплоить до готовности backend. |
| 3 | **PostgreSQL & Prisma** | `CODE READY / MIGRATION PENDING` | 8 SQL-миграций (вкл. `stage_19_measurement_profiles.sql`) применены локально, но **не применялись** к production Neon. | Сделать Neon snapshot/backup, применить миграции строго по `STAGE_25_DATABASE_MIGRATION_PLAN.md` после разрешения владельца. |
| 4 | **JWT, Refresh & RBAC** | `READY` | Argon2id, rotation + reuse detection, HttpOnly cookies, CSRF Origin check, `extractAuthUser`, `checkRolePermissions` — всё проверено (31/31 auth tests). | В production задать криптостойкий `JWT_SECRET` (≥ 64 байт) и `COOKIE_SECURE=true`. |
| 5 | **Cloudflare R2** | `CODE READY / CREDS NEEDED` | Добавлена проверка magic bytes (`%PDF-`, `glTF`, PNG/JPEG/WebP, DXF) + SHA-256 + 600s presigned GET URL + запрет публичного доступа к `patternBucket`. | Подключить боевые `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PATTERN_BUCKET`, `R2_IMAGES_BUCKET`, `R2_PUBLIC_IMAGES_URL`. |
| 6 | **Загрузка изображений и документов** | `READY` | Лимиты 10 МБ (img), 30 МБ (PDF), 50 МБ (GLB), запрет исполняемых расширений и подмены MIME/magic bytes. | Включить `STORAGE_DRIVER=r2` после настройки бакетов R2. |
| 7 | **PDF / DXF / GLB экспортеры** | `READY` | PDF A4 1:1 + квадрат 100×100 мм, ASTM DXF, мультиразмерный экспорт, glTF 2.0 `.glb` (аватар + ткань + heatmap). | Сохранять сгенерированные файлы в приватный R2 при публикации (Stage 25/26). |
| 8 | **Email и уведомления** | `CODE READY / CREDS NEEDED` | `AuthModule` был жёстко привязан к `ConsoleMailService` — **исправлено**: добавлен `ResendMailService` с ретраями (3 попытки) и `createMailService()`. | Задать `RESEND_API_KEY`, верифицировать SPF/DKIM/DMARC домена `MAIL_FROM`, задать `ADMIN_ALERT_EMAIL`. |
| 9 | **Freedom Pay (эквайринг)** | `CODE READY / CREDS NEEDED` | В `initiatePayment` без ключей возвращался sandbox URL — **исправлено**: в `NODE_ENV=production` + `FREEDOM_PAY_TEST_MODE=false` теперь жёсткий fail-closed (`FREEDOM_PAY_CREDENTIALS_MISSING`). | Получить боевые `FREEDOM_PAY_MERCHANT_ID`, `FREEDOM_PAY_SECRET_KEY`, настроить webhook URL в кабинете Freedom Pay. |
| 10 | **Корзина и Checkout** | `READY` | Серверный расчёт цен, защита от отрицательных сумм, E2E-тесты пройдены. | Провести боевую контрольную покупку в Stage 26. |
| 11 | **Заказы, платежи и идемпотентность** | `READY` | Атомарное создание `PurchaseEntitlement` при webhook, идемпотентность повторного callback, возвраты и отмены проверены. | Подключить регулярную сверку статусов с кабинетом Freedom Pay. |
| 12 | **Каталог и ProductVariant** | `READY` | Уникальность `(productId, sizeId, heightId, formatId)`, `DigitalFile` с версионированием, кабинет скачивания с rate limit (10/мин). | Наполнить каталог физически проверенными изделиями. |
| 13 | **Промокоды и скидки** | `READY` | `discountPrice`, `discountFrom`, `discountUntil`, `bundlePrice` валидируются на сервере. | Без критических замечаний. |
| 14 | **MeasurementProfile (Stage 19)** | `READY` | 7 категорий мерок, канонические мм, версионирование, строгий RBAC/IDOR (8/8 PASS). | Применить `stage_19_measurement_profiles.sql` на production. |
| 15 | **2D CAD, градация, 7 генераторов (Stages 20–22)** | `READY` | Все 11 CAD-инструментов, градация 40–54, 7 конструктивных генераторов (юбка, брюки, лиф, рукав, платье, жакет, пальто) — 100% PASS. | Без блокирующих проблем. |
| 16 | **XPBD 3D-физика (Stage 23)** | `READY` | Реальный XPBD-решатель (`isRealPhysics: true`), параметрический аватар, 6 тканей, Fit Diagnostics, 6/6 PASS. | Для высокой нагрузки HIGH-сеток в будущем вынести расчёт в отдельную worker-очередь. |
| 17 | **Tech Pack & Store Bridge (Stage 24)** | `READY` | 5-страничный PDF, BOM (9 категорий без выдумывания цен), CSV 40–54, защита от дублей `Product`, 4/4 PASS. | Без блокирующих проблем. |
| 18 | **Production Gatekeeper** | `READY` | Блокирует активную публикацию без `PHYSICALLY_VERIFIED`; 3D и автотесты не могут выдать статус физического отшива. | Сохранять строгую политику при коммерческом запуске. |
| 19 | **CI/CD, Vercel и домены** | `PARTIAL` | В `.github/workflows/ci.yml` добавлены `npm run build` и базовые тесты. Production Vercel env и DNS настраиваются владельцем. | Проверить HTTPS, кастомный домен, `CORS` origin и preview deployments перед запуском. |
