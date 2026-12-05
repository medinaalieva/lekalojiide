# TASK 60 — Backend Regression & Security Audit

**Проект:** LEKALO ZHIIDE  
**Дата аудита:** 2026-12-04  
**Ветка:** `adilet/site-design`

---

## 1. Обнаруженный и устранённый P0-дефект интеграции (`src/main.ts`)

Во время запуска свежесобранного `node dist/main.js` в TASK 60 был выявлен **критический P0-дефект старта приложения**, внесённый в TASK 54:

- **Симптом:** `FastifyError: Content type parser 'application/x-www-form-urlencoded' already present` (`code: FST_ERR_CTP_ALREADY_PRESENT`).
- **Причина:** В `src/main.ts` вызывался `fastifyInstance.addContentTypeParser("application/x-www-form-urlencoded", ...)` до `app.listen()`. При вызове `app.listen()` NestJS `FastifyAdapter.registerParserMiddleware()` повторно регистрировал `application/x-www-form-urlencoded` в `app.init()`, что приводило к немедленному падению процесса при старте. Unit-тесты TASK 54 не вызывали `bootstrap()`, поэтому дефект проявился только на интеграционном запуске TASK 60.
- **Минимальный хирургический фикс:** В `src/main.ts` регистрация безопасного `application/x-www-form-urlencoded` парсера (лимит 1 МБ + защита от prototype pollution) переведена на `adapter.useBodyParser(...)`, который выставляет `_isParserRegistered = true` в `FastifyAdapter`, предотвращая дублирующую регистрацию, при сохранении нативного Fastify JSON-парсера (55 МБ).
- **Проверка фикса:** `npm run build` (exit 0), `tests/task-54-freedompay-hardening.test.ts` (12/12 PASS, exit 0), успешный запуск `node dist/main.js` на порту `4000` и полное прохождение Browser QA на `http://localhost:3001` с живыми JSON API запросами (логин, каталог, админка, кабинет).

---

## 2. Матрица регрессионной проверки подсистем Backend

| Подсистема | Ключевые файлы | Проверка | Статус |
|---|---|---|---|
| **Auth / JWT / CSRF / RBAC** | `src/modules/auth/*`, `src/config/http.config.ts` | Argon2id, refresh rotation + reuse detection, CSRF Origin check, RBAC `CUSTOMER` vs `ADMIN` | **PASS** |
| **Production CORS** | `src/config/http.config.ts` | В `NODE_ENV=production` запрещены `localhost`, `127.0.0.1` и wildcard `*` | **PASS** |
| **Bundle ALL (16 вариантов, 1400 KGS)** | `cart.service.ts`, `orders.service.ts`, `payments.service.ts`, `cabinet.service.ts` | Без фиктивного `ProductVariant`, фиксированная цена `1400 KGS`, выдача ровно 16 `PurchaseEntitlement`, идемпотентность, IDOR-защита | **PASS** |
| **Purchase Guard & Instruction Guard** | `pattern-availability.ts`, `product-readiness.ts`, `cart.service.ts`, `orders.service.ts`, `catalog.service.ts` | Требуются валидная `ProductInstruction` (`MISSING_INSTRUCTIONS`) + все 16 верифицированных файлов (`PATTERN_FILE_NOT_READY`); прямой API не обходит проверки | **PASS** |
| **Upload / PDF Validator / 100±1 мм** | `pdf-validator.ts`, `storage-admin.controller.ts` | Отклонение 1-стр. A4 в слоте `PLOTTER_900`, шифрованных/битых PDF, полиглотов; `isVerified: false` при загрузке; допуск физпроверки `100±1 мм` | **PASS** |
| **Storage Fail-Closed & Cache-Control** | `storage.module.ts`, `r2-storage.service.ts`, `s3-storage.service.ts`, `Dockerfile`, `vercel.json` | Нет `vfs` в `vercel.json`, нет `STORAGE_DRIVER=s3` по умолчанию в Docker, fail-closed `STORAGE_DRIVER_INVALID`, приватный `ResponseCacheControl: "private, no-store, max-age=0"` | **PASS** |
| **FreedomPay Security & State Machine** | `freedom-pay.gateway.ts`, `payments.module.ts`, `payments.service.ts`, `payment-webhooks.controller.ts` | Удалён fallback secret, `validateStartupConfig`, запрет `MockPaymentGateway` в prod, fail-closed `fetchPaymentStatus` (10s timeout), подписанный XML-ответ, terminal-state guard (`CANCELLED`/`REFUNDED`/`PARTIALLY_REFUNDED` → `IGNORED`), сверка суммы и валюты | **PASS** |

---

## 3. Вердикт Backend Regression

**PASS** — все 216 автоматических backend-тестов (21/21 сьютов) и сборка `tsc` прошли с кодом возврата `0`, а выявленный P0-конфликт парсера Fastify в `src/main.ts` устранён и проверен на живом запуске.
