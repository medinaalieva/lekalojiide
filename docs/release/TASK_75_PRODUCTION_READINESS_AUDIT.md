# TASK 75 — Production & Commercial Launch Readiness Audit

**Проект:** LEKALO ZHIIDE  
**Дата аудита:** 2026-12-05  
**Ветка:** `adilet/site-design` | **HEAD:** `7fe74929c6f377826b48c3444cfab42261dc2960`  
**Учтённые предыдущие задачи:** TASK 69 (Final Acceptance Audit), TASK 70 (6 Local Commits), TASK 71 (Post-Commit Audit), TASK 72 (Master Launch Tracker), TASK 73 (Checkout Legal Consent & Legal Hygiene), TASK 74 (Global Brand Unification & Auth Refresh Fix).  
**Общий вердикт коммерческого запуска:** **NOT READY — BLOCKED** *(техническая платформа локально созрела и отполирована, но запуск заблокирован внешними инфраструктурными, платёжными, контентными и правовыми предпосылками)*.

---

## A. Infrastructure Readiness (`BLOCKED / NOT VERIFIED`)

| Компонент | Локальный код / готовность | Состояние Production | Статус |
|---|---|---|---|
| **PostgreSQL Production** | 11 канонических миграций, `npx prisma validate` PASS, `01_production_readonly_audit.sql` готов | DBA не предоставил вывод `CHECK_1..CHECK_10` и сверку 11 SHA-256 | **BLOCKED** |
| **PITR, Backup & Restore Drill** | Требования и чек-лист (`TASK_64_DBA_HANDOFF.md`) готовы | PITR window, timestamp бэкапа и staging restore drill не подтверждены | **BLOCKED** |
| **Cloudflare R2 / S3 Storage** | Fail-closed `STORAGE_DRIVER`, `private, no-store, max-age=0`, 12/12 проверок PASS (TASK 65) | Production-бакеты (без `-dev`) и Production API Token не подтверждены | **BLOCKED** |
| **CDN (`R2_PUBLIC_IMAGES_BASE_URL`)** | Код требует HTTPS Custom Domain в `NODE_ENV=production` | Custom Domain и CORS бакета не подтверждены | **NOT VERIFIED** |
| **Resend Email** | `ResendMailService` fail-closed при отсутствии `RESEND_API_KEY` | Боевой `RESEND_API_KEY` и верифицированный домен (`MAIL_FROM`) не подтверждены | **NOT VERIFIED** |
| **Environment Variables & Deployment** | `Dockerfile`, `docker-entrypoint.sh`, `vercel.json`, CORS hardening проверены; 6 коммитов в `adilet/site-design` | Боевые env на хостинге и Vercel не настроены; `push` / PR / deploy не выполнялись | **BLOCKED** |

---

## B. Payments Readiness (`BLOCKED` — реальные платежи не выполнялись)

| Компонент | Состояние | Статус |
|---|---|---|
| **FreedomPay** | Код готов 13/13 (`FreedomPayGateway`, `pg_sig`, XML Result URL, timeout 10s, запрет `MockPaymentGateway` в prod); боевые credentials не подключены | **CODE READY / PROD BLOCKED** |
| **Optima Bank API** | Архитектура `IPaymentGateway` изолирована и готова, контрактная сюита `task-66` (12/12) пройдена на моках; официальная документация API, sandbox и `OptimaBankGateway` отсутствуют | **BLOCKED (AWAITING BANK)** |
| **Карты КР и международные платежи (КЗ / РФ)** | Не подтверждены письменно ни по Optima Bank, ни по действующему тарифу FreedomPay; без официального письма банка поддержка стран не заявляется | **NOT VERIFIED** |
| **Webhook Verification, Idempotency, Failure Handling** | Подпись, сумма/валюта, идемпотентность (1 / 16 entitlements для Bundle ALL), защита от replay, terminal-state guard (`CANCELLED`/`REFUNDED`/`PARTIALLY_REFUNDED`), timeout 10s подтверждены локально (`52/52` тестов) | **PASS (CODE)** |
| **Refunds** | Модели `Refund`/`RefundItem` и отзыв прав доступа в БД реализованы; автоматический API-возврат зависит от выбранного банка | **PARTIAL / BANK-DEPENDENT** |

---

## C. Digital Products Readiness — «Пальто оверсайз Чолпон» (`BLOCKED`)

| Компонент | Состояние | Статус |
|---|---|---|
| **17 оригинальных PDF (8 A4 + 8 PLOTTER_900 + 1 инструкция)** | Найдено `0 / 17` настоящих PDF (локально и в БД); `17 / 17` отсутствуют | **BLOCKED** |
| **Целостность PDF, размеры, масштаб** | Серверный валидатор (`pdf-validator.ts`, отбраковка 1-стр. A4 в `PLOTTER_900`, `/Encrypt`, битых PDF) готов (7/7 PASS); реальные файлы не проверялись | **CODE READY / FILES MISSING** |
| **Реальная печать `100±1 мм`** | Протокол `TASK_67_CHOLPON_PRINT_QA_PROTOCOL.md` и серверная проверка допуска `99–101 мм` готовы; физическая печать и 16 фото с линейкой не выполнены | **NOT VERIFIED** |
| **Выдача купленного товара** | `PurchaseEntitlement` + R2 Presigned URL (`TTL 600s`, `private, no-store`) + IDOR 403 + rate limit 429 проверены в `cabinet-e2e` (16/16 PASS) | **PASS (CODE)** |
| **Удаление демонстрационных материалов** | Демо 3D-модель `e5ce8e80-28c9-4b01-b00d-8b7fb76caacd` (`[ДЕМО-ОБРАЗЕЦ]`, `isDemo: true`, `isPublished: true`) всё ещё опубликована на «Чолпон» | **FAIL** |

---

## D. Legal Readiness (`PARTIALLY IMPROVED IN TASK 73–74 / STILL BLOCKED ON OWNER & LAWYER`)

| Компонент | Прогресс TASK 73–74 | Что остаётся | Статус |
|---|---|---|---|
| **Реквизиты продавца (`/contacts`)** | Вынесены в `frontend/src/config/legal.ts` со статусом «Реквизиты уточняются до коммерческого запуска»; жёлтый плейсхолдер разработчика удалён | Владелец должен предоставить ИП/ОсОО, ИНН, ОКПО, юр. адрес, телефон и email поддержки | **BLOCKED (OWNER)** |
| **Terms / Privacy / Returns / Delivery** | Удалены заметки разработчика и сырые имена таблиц (`DownloadLog`, `PurchaseEntitlement`); бренд унифицирован на `LEKALO ZHIIDE` | Юрист должен утвердить финальные тексты и добавить раздел «Условия оплаты» в `/terms` | **BLOCKED (LAWYER)** |
| **Checkout Consent (`/checkout` + API)** | Реализован обязательный чекбокс со ссылками на `/terms`, `/privacy`, `/returns`, блокировка кнопки оплаты и серверная проверка `assertCheckoutLegalConsent()` (fail-closed в prod) | Согласовать финальную формулировку с юристом; в будущем (отдельной миграцией) добавить хранение `legalConsentAcceptedAt` в БД | **TECH PASS / LAWYER REVIEW** |

---

## E. Customer Experience Readiness (`PASS LOCALLY`)

- **Регистрация (`/register`):** Desktop `1440×900`, Mobile `390×844` и `360×800` — `0px` overflow, 46px/48px touch targets, мобильные клавиатуры, клиентская валидация (**PASS**).
- **Авторизация и выход (`/login`, `/cabinet`):** `login -> 200`, `auth/me -> 200`, `logout -> 200`; `POST /api/v1/auth/refresh` и `/logout` передают `{}` (устранён `400 Bad Request` в TASK 74, `0` циклов ретраев) (**PASS**).
- **Каталог (`/`, `/catalog`, `/catalog/palto-oversayz-cholpon`):** ровно `1` реальный товар («Чолпон»), `0/18` E2E-фикстур на витрине, единый бренд `LEKALO ZHIIDE`, честный баннер Purchase Guard (**PASS**).
- **Корзина, Checkout, Кабинет, Мобильная версия:** `0px` horizontal overflow, `0` console errors, `0` 5xx на всех проверенных маршрутах (`1440×900`, `390×844`, `360×800`).
- **Мелкий локальный нюанс (выявлен в TASK 74):** двойной суффикс `| LEKALO ZHIIDE | LEKALO ZHIIDE` в `<title>` страниц `/terms` и `/contacts` (рекомендуется исправить в локальном треке).
