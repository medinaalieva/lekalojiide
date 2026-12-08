# TASK 87 — STAGING READINESS & RELEASE EXECUTION REPORT (LEKALO ZHIIDE)

**Проект:** LEKALO ZHIIDE (`/Users/user/.gemini/antigravity/scratch/lekalojiide`)  
**Ветка:** `adilet/site-design` (`HEAD`: `4354ef772dd87f9840569e025bccf2dd5e0f2336`)  
**Дата:** 2026-12-07  
**Режим:** строго read-only (Production, БД, данные, миграции и платежи не изменялись; секреты не раскрывались)  
**Итоговый статус Staging:** **CODE READY / INFRASTRUCTURE BLOCKED (требуется развёртывание удалённой Staging-инфраструктуры и заполнение 13 недостающих env-переменных)**

---

## 1. Доступность Staging-инфраструктуры

| Компонент | Фактическая проверка | Статус |
|---|---|---|
| `https://staging.lekalozhiide.kg` | `ENOTFOUND` (DNS не настроен, сервер не развёрнут) | **НЕ ГОТОВ** |
| `https://api-staging.lekalozhiide.kg/health` | `ENOTFOUND` | **НЕ ГОТОВ** |
| Vercel Preview (`lekalojiide`) | Проект находится в Vercel-аккаунте `medinaalieva` (нет доступа из локального CLI `adiletbaktybekov`; 29 коммитов `adilet/site-design` ещё не запушены) | **ОЖИДАЕТ PUSH + НАСТРОЙКУ ENV** |
| Локальный PostgreSQL (`127.0.0.1:5432/lekalo_zhiide`) | `pg_isready` → принимает подключения | **ДОСТУПЕН (локально)** |
| Утилиты бэкапа (`pg_dump` / `pg_restore`) | `PostgreSQL 16.15` (основной) + `PostgreSQL 18.7` (keg-only) установлены | **ГОТОВЫ** |
| Docker CLI локально | `docker: command not found` | **ОТСУТСТВУЕТ** |

---

## 2. Аудит переменных окружения (без раскрытия секретов)

Сравнение локального `.env` с шаблоном `.env.staging.example` (**29 обязательных переменных**):

- **Присутствуют локально (16 / 29):**  
  `NODE_ENV`, `PORT`, `NEXT_PUBLIC_API_URL`, `ALLOWED_ORIGINS`, `DATABASE_URL` (`localhost:5432/lekalo_zhiide`), `JWT_SECRET`, `JWT_EXPIRES_IN`, `STORAGE_DRIVER`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT`, `R2_PUBLIC_IMAGES_URL`, `PAYMENT_GATEWAY`, `FREEDOM_PAY_TEST_MODE`, `FREEDOM_PAY_API_URL`.
- **Отсутствуют / не заполнены для Staging (13 / 29):**  
  - **Домены / URL (3):** `APP_URL`, `FRONTEND_URL`, `NEXT_PUBLIC_SITE_URL`
  - **Auth / Cookie (3):** `REFRESH_TOKEN_TTL_DAYS`, `COOKIE_SECURE`, `COOKIE_SAME_SITE`
  - **Cloudflare R2 Buckets (2):** `R2_BUCKET_PATTERNS`, `R2_BUCKET_IMAGES` *(критично: `STORAGE_DRIVER=r2` fail-closed)*
  - **Почта Resend (3):** `RESEND_API_KEY`, `MAIL_FROM`, `ADMIN_ALERT_EMAIL`
  - **FreedomPay Sandbox (2):** `FREEDOM_PAY_MERCHANT_ID`, `FREEDOM_PAY_SECRET_KEY`

---

## 3. PostgreSQL, резервное копирование и восстановление на Staging

- **Локальная БД:** `localhost:5432/lekalo_zhiide` доступна; `pg_dump` и `pg_restore` (16.15 и 18.7) установлены и готовы для создания `custom`-дампов (`--format=custom --no-owner --no-acl --compress=9`) и проверочного восстановления (`pg_restore --exit-on-error`).
- **Удалённая Staging PostgreSQL:** ещё не создана (внешний блокер `INFRA-01`).
- **Порядок Restore Drill на новой Staging БД (после создания DBA/DevOps):**
  1. Применить 11 миграций (`prisma migrate deploy`).
  2. Снять дамп `pg_dump --format=custom --no-owner --no-acl --compress=9 -f staging-drill.dump`.
  3. Восстановить во временную БД `pg_restore --no-owner --no-acl --exit-on-error -d lekalo_staging_restore_check staging-drill.dump`.
  4. Проверить количество таблиц, индексов, FK и `prisma migrate status`.

---

## 4. Порядок применения 11 канонических миграций Prisma

`npx prisma validate` → **PASS** (`The schema at prisma/schema.prisma is valid`).  
Деструктивных операций (`DROP TABLE`, `DROP COLUMN`, `TRUNCATE`) нет. Строгий порядок применения (`npx prisma migrate deploy`):

1. `0_init`
2. `20261126100100_manual_password_reset_tokens`
3. `20261126100200_stage_5_24_heights_and_formats`
4. `20261126100300_stage_5_26_discount_from`
5. `20261126220500_stage_7_cad_and_3d_models`
6. `20261126235400_stage_7_1_cad_studio_annotations`
7. `20261127004000_stage_8_production_ready_files`
8. `20261128120000_stages_6_to_15_homepage_and_cad_constructor` *(на чистой Staging БД выполняется без конфликтов)*
9. `20261201141500_stage_19_measurement_profiles`
10. `20261204174200_task_48_full_bundle_all`
11. `20261204185800_task_57_reconcile_is_verified_default`

После применения обязательна проверка:
```bash
npx prisma migrate status
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code
```

---

## 5. Проверка коммитов (21 безопасный + 8 с внешними зависимостями)

- **21 коммит, готовый для Staging (`git merge-tree` — 0 конфликтов):**  
  `3956efa`, `b421d3b`, `add15d0`, `c5a97a2`, `1a6b828`, `7fe7492`, `abc48d1`, `e1b167b`, `ad3694f`, `aa00d18`, `4f5f9d1`, `49c5aa0`, `b4252f9`, `562fa48`, `d73b17e`, `c7c4b15`, `0e79bbc`, `98f6bd4`, `972d27e`, `135a05c`, `4354ef7`.  
  Все прошли локальный build и регрессионные тесты в TASK 84.
- **8 коммитов с внешними зависимостями (требуют Staging env / данных):**
  - `1879c36`, `e01ff09` → требуют чистой Staging PostgreSQL и применения 11 миграций.
  - `5aa50ed`, `d9408b8`, `69b9d08` → fail-closed `STORAGE_DRIVER=r2`, `R2_BUCKET_PATTERNS`, `R2_BUCKET_IMAGES`, `RESEND_API_KEY`, `ALLOWED_ORIGINS`.
  - `624e9bf` → FreedomPay Sandbox (`FREEDOM_PAY_MERCHANT_ID`, `FREEDOM_PAY_SECRET_KEY`, `FREEDOM_PAY_TEST_MODE=true`).
  - `a9de960` → юридические реквизиты продавца (`LEGAL-01`) и согласование юриста (`LEGAL-02`) для коммерческого релиза.
  - `45d55cb` → 17 оригинальных PDF «Пальто оверсайз Чолпон» (`B-06`) для приёмки доставки.

---

## 6. Проверка исключения тестовых товаров и DEMO-данных

- **Backend guard (`src/modules/catalog/catalog.service.ts`):**
  - В `NODE_ENV=production` публичный каталог и прямые URL карточек товаров фильтруют `isDemo: true` 3D-модели (строка 63), `E2E_FIXTURE_SLUG_PREFIXES` и `isTestOrE2EProduct(product)` (строки 68–81, 567–573, 937–943).
- **Frontend guard (`GarmentModelViewer.tsx`, строка 71):** маркирует `isDemoModel`.
- **Что нужно убрать вручную до коммерческого запуска:**
  1. Статический sample-файл `frontend/public/models/palto-cholpon-sample.glb` (992 байта) — заменить реальной `.glb` моделью или удалить перед Production Launch.
  2. Тестовый товар `sgsgesg` в действующей Production БД — деактивировать/удалить вручную через админ-панель.

---

## 7. План Staging Deployment и последующего QA (выполняется ТОЛЬКО после снятия блокеров и вашего разрешения)

1. **Подготовка инфраструктуры (DevOps / DBA):**
   - Создать чистую Staging PostgreSQL + Staging R2 бакеты (`patterns` приватный, `images` публичный) + Staging Resend + HTTPS домен (или Vercel Preview в аккаунте `medinaalieva`).
   - Заполнить все 29 env-переменных по `.env.staging.example` с FreedomPay **Sandbox** (`FREEDOM_PAY_TEST_MODE=true`).
2. **Публикация кода в Staging (после вашего разрешения):**
   - `git push origin adilet/site-design` (без слияния в `main` и без затрагивания Production).
   - Применить 11 миграций на Staging БД (`prisma migrate deploy` + `migrate status` + `migrate diff --exit-code`) и провести Restore Drill.
   - Развернуть Staging Backend и Frontend.
3. **Staging QA-чеклист:**
   - `GET /health` и `GET /health/ready` → `200 OK`, PostgreSQL `connected`.
   - Проверка security headers (`CSP`, `HSTS`, `X-Frame-Options`, `nosniff`) и CORS.
   - Проверка каталога: `isDemo` 3D и тестовые товары скрыты.
   - Проверка `mock`-платежей и `simulatePaymentResult` → `403 Forbidden`.
   - Сквозной Sandbox-тест FreedomPay: регистрация → карточка → корзина → чекаут с согласием → оплата в Sandbox → signed Result URL webhook → `/cabinet/library` → presigned PDF download (`Cache-Control: private, no-store, max-age=0`) → email → возврат/отзыв → повторное скачивание `403`.

---

## 8. Итог: что реально готово, а что блокирует Staging

- **Реально готово:**
  - Код ветки `adilet/site-design` (`4354ef77`), 0 конфликтов с `origin/main`, валидная схема Prisma (`npx prisma validate` PASS), 11 неразрушающих миграций, catalog demo/test guards, fail-closed storage/payments/auth, локальные `pg_dump`/`pg_restore`.
- **Блокирует запуск Staging прямо сейчас:**
  1. Отсутствует развёрнутая удалённая Staging-инфраструктура (`staging.lekalozhiide.kg` → `ENOTFOUND`; нет отдельной Staging PostgreSQL и Staging R2 бакетов).
  2. Не заполнены 13 обязательных Staging env-переменных (включая `R2_BUCKET_PATTERNS`, `R2_BUCKET_IMAGES`, `RESEND_API_KEY`, `FREEDOM_PAY_MERCHANT_ID`, `FREEDOM_PAY_SECRET_KEY`, Staging URLs).
  3. Отсутствует доступ к Vercel-аккаунту `medinaalieva` из локального CLI (для настройки Preview/Staging env) и нет вашего отдельного разрешения на `git push origin adilet/site-design`.
