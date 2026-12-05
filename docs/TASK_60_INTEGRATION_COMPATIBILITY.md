# TASK 60 — Integration Compatibility Matrix (TASK 40–59)

**Проект:** LEKALO ZHIIDE  
**Дата аудита:** 2026-12-04  
**Ветка:** `adilet/site-design`

---

## 1. Проверка совместимости подсистем в едином проекте

| Интеграционная связка | Что проверялось | Результат | Комментарий |
|---|---|---|---|
| **TASK 48 (Bundle ALL) ↔ TASK 49 (Terminal-State Guard) ↔ TASK 54 (FreedomPay)** | Покупка комплекта `1400 KGS` через `FreedomPay` Result URL, идемпотентная выдача ровно 16 `PurchaseEntitlement`, игнорирование `SUCCEEDED` для `CANCELLED`/`REFUNDED`/`PARTIALLY_REFUNDED` | **COMPATIBLE (PASS)** | Подтверждено `tests/bundle-all-e2e.test.ts` (11/11) и `tests/task-54-freedompay-hardening.test.ts` (12/12). |
| **TASK 54 (URL-encoded parser) ↔ NestJS `FastifyAdapter` (TASK 53 `bodyLimit: 55 MB`)** | Совместная работа `application/json` (55 МБ) и `application/x-www-form-urlencoded` (1 МБ) при холодном старте `node dist/main.js` | **FIXED IN TASK 60 (PASS)** | TASK 60 выявил конфликт `FST_ERR_CTP_ALREADY_PRESENT` при старте `dist/main.js`; устранён переводом на `adapter.useBodyParser(...)` в `src/main.ts`. |
| **TASK 50 (Upload/PDF/R2) ↔ TASK 51 (Purchase Guard + Instruction Guard) ↔ TASK 57 (Prisma `isVerified @default(false)`)** | Загрузка файла всегда создаёт `isVerified=false`, `PLOTTER_900` отклоняет 1-стр. A4, Purchase Guard блокирует покупку при отсутствии `ProductInstruction` (`MISSING_INSTRUCTIONS`) или неверифицированных файлах (`PATTERN_FILE_NOT_READY`) | **COMPATIBLE (PASS)** | Подтверждено `tests/task-50-upload-readiness.test.ts` (7/7), `tests/task-51-purchase-guard.test.ts` (8/8), `tests/purchase-availability.test.ts` (10/10) и live Browser QA на `/catalog/palto-oversayz-cholpon` и `/admin/products/.../files`. |
| **TASK 53 (Chunked Bulk Upload ≤35 MB) ↔ Fastify `bodyLimit: 55 MB` ↔ Storage Admin (150 MB batch)** | Разбиение крупных партий PDF (до 150 МБ / 50 файлов) на фронтенде на чанки `<= 35 MB` под серверный лимит 55 МБ | **COMPATIBLE (PASS)** | Подтверждено `tests/task-53-infra-hardening.test.ts` (12/12) и `tests/storage-admin.test.ts` (28/28). |
| **TASK 53 (Storage fail-closed) ↔ TASK 56 (R2 Private/Public Buckets) ↔ TASK 58 (`ResponseCacheControl`)** | Запрет `STORAGE_DRIVER=vfs` и дефолтного `s3`, запрет `-dev` бакетов в prod, приватные presigned URLs с `ResponseCacheControl: "private, no-store, max-age=0"` | **COMPATIBLE (PASS)** | Подтверждено `tests/task-53-infra-hardening.test.ts` (12/12), `tests/task-27-r2-production-readiness.test.ts` (4/4), `tests/task-58-private-cache-control.test.ts` (2/2). |
| **TASK 40–45 (Storefront/Cabinet/Admin UI) ↔ TASK 48 (Bundle ALL UI) ↔ TASK 51 (Admin Files UX)** | Корректный рендер всех 10 ключевых маршрутов на `1440×900` и `390×844` без `ChunkLoadError`, `5xx` и горизонтального переполнения | **COMPATIBLE (PASS WITH WARNINGS)** | `0px` horizontal overflow на 10/10 маршрутах; отмечены 3 неблокирующих косметических/dev замечания (см. `TASK_60_FRONTEND_QA.md`). |
| **TASK 57 (11 Prisma Migrations) ↔ TASK 58–59 (Production Preflight & Evidence Pack)** | Единая каноническая цепочка 11 миграций, идентичные SHA-256 checksums, полная совместимость с `prisma/schema.prisma` | **COMPATIBLE LOCALLY / BLOCKED IN PROD** | Локально 100% согласовано; Production DB ждёт выполнения read-only evidence pack владельцем. |

---

## 2. Итог совместимости

Все 20 задач (TASK 40–59) работают согласованно как единая система; единственный межзадачный конфликт (`src/main.ts` urlencoded-парсер TASK 54 vs `FastifyAdapter` при реальном `bootstrap()`) был своевременно выявлен и устранён в TASK 60.
