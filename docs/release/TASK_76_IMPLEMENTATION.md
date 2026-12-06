# TASK 76 — Implementation Report: Local Production Safety & Digital Delivery Hardening

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Базовый HEAD:** `7fe74929c6f377826b48c3444cfab42261dc2960`  
**Режим:** Локальная реализация (без `git commit/push/PR/deploy`, без изменений Production DB/R2/Vercel/env, без реальных платежей).

---

## 1. LOCAL-1 — Production Catalog Safety & Metadata Title Fix

### 1.1. Production-guard для `isDemo: true` 3D-моделей
- **Файл:** `src/modules/catalog/catalog.service.ts`
- **Что изменено:**
  - Добавлена экспортируемая чистая функция `buildPublicModels3dWhere(isPublic: boolean, env = process.env)`:
    - Для административных запросов (`isPublic === false`) возвращает `{}` — административная часть продолжает видеть демо-материалы даже при `NODE_ENV=production`.
    - Для публичного каталога при `NODE_ENV=production` возвращает `{ isPublished: true, isDemo: false }` — исключает попадание демо 3D-моделей на публичную витрину.
    - Для dev/test окружений возвращает `{ isPublished: true }`.
  - Подключена в `CatalogService.getProductBySlug` для выборки `models3d`.

### 1.2. Устранение двойного суффикса `| LEKALO ZHIIDE | LEKALO ZHIIDE`
- **Причина:** `frontend/src/app/layout.tsx` задаёт `title.template: "%s | LEKALO ZHIIDE"`, при этом 5 юридических страниц и страница товара дополнительно дописывали `| ${LEGAL_CONFIG.brandName}` или `— ${LEGAL_CONFIG.brandName}`.
- **Изменённые файлы:**
  - `frontend/src/app/terms/page.tsx`
  - `frontend/src/app/privacy/page.tsx`
  - `frontend/src/app/delivery/page.tsx`
  - `frontend/src/app/returns/page.tsx`
  - `frontend/src/app/contacts/page.tsx`
  - `frontend/src/app/catalog/[slug]/page.tsx`
- **Результат:** на всех страницах отображается единичный корректный суффикс `| LEKALO ZHIIDE`.

---

## 2. LOCAL-2 — Cholpon 17 Canonical PDF Preflight

- **Новый скрипт:** `scripts/preflight-cholpon-pdfs.ts`
- **Канонический манифест (17 файлов):**
  - `8` файлов `A4`: `palto-oversayz-cholpon_{42,44,46,48}_{164-170,170-176}_A4.pdf`
  - `8` файлов `PLOTTER_900`: `palto-oversayz-cholpon_{42,44,46,48}_{164-170,170-176}_PLOTTER_900.pdf`
  - `1` файл инструкции: `palto-oversayz-cholpon_instruction.pdf`
- **Проверки для каждого файла (только чтение, без генерации и подмены файлов):**
  - Существование регулярного файла;
  - Размер `> 0` и `<= 30 MB` (`MAX_PDF_SIZE_BYTES`);
  - Сигнатура и структура PDF (`%PDF-`, `%%EOF`, `startxref`, `/Catalog`, `/Pages`, `/Page`) через `validatePdfBuffer`;
  - Отсутствие шифрования (`/Encrypt`);
  - Строгое соответствие геометрии `MediaBox` слоту (`A4` vs `PLOTTER_900`) через `validatePatternFormatMatch` и `detectedFormat`;
  - Расчёт SHA-256 контрольной суммы;
  - Итоговый отчёт `PASS`/`FAIL` и ненулевой код возврата (`exit 1`) при любых ошибках или отсутствии файлов.
- **Фактический запуск на локальной директории (`assets/cholpon-pdfs`):**
  - `Found: 0/17`, `Valid: 0/17`, `Failed: 17`, `Status: FAIL`, `PREFLIGHT_EXIT_CODE=1`.
  - Честно зафиксирован внешний блокер **B-06** (оригинальные 17 PDF-выкроек «Чолпон» ещё не переданы).

---

## 3. LOCAL-3 — Digital Delivery E2E & Defense-in-Depth Hardening

### 3.1. Защитные доработки Backend
- **`src/modules/orders/orders.service.ts`:** добавлен вызов `assertCheckoutLegalConsent(dto)` непосредственно в `OrdersService.checkout(...)` (defense-in-depth на уровне сервиса в дополнение к HTTP-контроллеру).
- **`src/modules/cabinet/cabinet.controller.ts`:** добавлен `@Header("Cache-Control", "private, no-store, max-age=0")` на эндпоинты `GET /cabinet/library`, `POST /cabinet/files/:entitlementId/download-url`, `GET /cabinet/instructions/:instructionId/download-url` (в дополнение к `ResponseCacheControl: "private, no-store, max-age=0"` в `R2StorageService`/`S3StorageService`).

### 3.2. Автоматические тестовые наборы
- **`tests/task-76-local-safety-and-preflight.test.ts` (11/11 PASS):**
  - `buildPublicModels3dWhere` для public/prod, public/dev, admin/prod;
  - отсутствие дублированного `| LEKALO ZHIIDE` во всех 6 страницах;
  - `runCholponPdfPreflight`: 17 канонических файлов, пустая директория (`0/17`, `passed=false`), 17 валидных временных PDF в `os.tmpdir()` с проверкой SHA-256, отклонение `/Encrypt`, обрезанного PDF без `%%EOF` и A4 в слоте `PLOTTER_900`;
  - аудит HTTP Security Headers на Backend, Frontend и `Cache-Control` в `CabinetController`.
- **`tests/task-76-digital-delivery-e2e.test.ts` (8/8 PASS, 0 leaked DB rows):**
  - Отклонение `acceptedLegalTerms: false` (`LEGAL_CONSENT_REQUIRED`);
  - Single Purchase (`550 KGS`) → отклонённая подпись (`401`) → валидный подписанный вебхук → `Order.PAID` + `1` `PurchaseEntitlement` + идемпотентность дубликата вебхука;
  - Presigned Download + повторные скачивания (`downloadCount = 2`) + отсутствие утечек приватного бакета/ключа/секретов + IDOR-блокировка второго пользователя (`403`) для выкроек и инструкций;
  - Проверка `R2StorageService` на наличие `response-cache-control=private, no-store, max-age=0` и отсутствие секретного ключа в URL;
  - Истёкшая ссылка (`EXPIRED`) и истёкшее право (`403 ENTITLEMENT_EXPIRED`);
  - Отзыв права (`REVOKED`) + `Order.REFUNDED` → `403 ENTITLEMENT_REVOKED` + игнорирование запоздалого `PAID` вебхука (`ignored: true, reason: "ORDER_REFUNDED"`);
  - Bundle ALL (`1400 KGS`) → `acceptedLegalTerms: true` → ровно `16` `PurchaseEntitlement` (`8` A4 + `8` PLOTTER_900) + идемпотентность дубликата вебхука.

---

## 4. Security Headers Audit

- **`src/main.ts` (Backend Fastify API):**
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - `X-XSS-Protection: 0`
  - `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` *(добавлено в TASK 76)*
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` (в `NODE_ENV=production`)
- **`frontend/next.config.js` (Frontend Next.js):**
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
  - `X-Frame-Options: SAMEORIGIN`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - `Content-Security-Policy: frame-ancestors 'self'; object-src 'none'; base-uri 'self'` *(добавлено в TASK 76; не ломает редиректы оплаты и 3D `model-viewer`)*
