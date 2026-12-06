# TASK 83 — External Blocker Tracker (LEKALO ZHIIDE)

**Проект:** LEKALO ZHIIDE  
**Дата актуализации:** 2026-12-06  
**Статус коммерческого запуска (Production):** **NO-GO**  
**Правило обновления:** статус переводится из `OPEN` в `CLOSED` **только** при наличии проверяемого артефакта/доказательства закрытия.

---

| ID | Блокер | Ответственный | Что нужно получить | Критерий закрытия | Статус |
|---|---|---|---|---|---|
| **B-06** | 17 оригинальных PDF «Пальто оверсайз Чолпон» и физическая проверка печати | Владелец товара / Конструктор | `8` PDF A4, `8` PDF PLOTTER_900, `1` PDF-инструкция, подтверждение описания/фото/цен (`550 / 1 400 KGS`) и прав на распространение | `npx ts-node scripts/intake-pattern-pdfs.ts` → `17/17 PASS` (`exit 0`), физический замер квадрата `100 ± 1 мм` с фотофиксацией | **OPEN** |
| **LEGAL-01** | Реальные реквизиты продавца | Владелец проекта | Официальное наименование (ИП/ОсОО), ИНН, юридический и фактический адрес, контактный телефон и email поддержки | Внесены в `frontend/src/config/legal.ts` и отображаются на `/contacts`, `/terms`, `/privacy` | **OPEN** |
| **LEGAL-02** | Письменное согласование юриста | Юрист | Письменное заключение/согласование `/terms`, `/privacy`, `/delivery`, `/returns`, `/contacts`, согласия на `/checkout` и условий возврата цифровых товаров + онлайн-чеков | Письменное подтверждение юриста получено; правки внесены и проверены | **OPEN** |
| **PAY-01** | FreedomPay Sandbox и подтверждение условий | Банк (FreedomPay) + Владелец | Договор/условия, Sandbox `Merchant ID` и `Secret Key`, актуальная API-документация, письменное подтверждение валют и стран (КР/КЗ/РФ), комиссий и возвратов | Sandbox-ключи переданы по защищённому каналу; пройден полный Sandbox-цикл на Staging (оплата + signed webhook + entitlement + скачивание + возврат) | **OPEN** |
| **PAY-02** | FreedomPay Production credentials и разрешение на использование | Банк (FreedomPay) + Владелец | Боевые `FREEDOM_PAY_MERCHANT_ID` и `FREEDOM_PAY_SECRET_KEY`, подтверждённый Production Result URL | Credentials внесены в Production Secret Manager; после отдельного GO пройдена 1 контролируемая реальная покупка | **OPEN** |
| **PAY-03** | Решение по Optima Bank как альтернативе | Банк (Optima Bank) + Владелец | Официальная API-документация, Sandbox, условия подключения, валюты/страны, комиссии — либо письменное решение владельца запускаться только через FreedomPay | Принято документированное решение (либо получены официальные документы Optima и реализован `OptimaBankGateway`, либо зафиксирован запуск на FreedomPay) | **OPEN** |
| **INFRA-01** | Staging PostgreSQL и 11 Prisma migrations | DBA | Изолированная чистая Staging PostgreSQL (`sslmode=require`) с применёнными 11 миграциями | `npx prisma migrate deploy`, `prisma migrate status` (up to date) и `prisma migrate diff --exit-code` (`0` drift) | **OPEN** |
| **INFRA-02** | PITR, бэкапы и Restore Drill | DBA | Включённый PITR, ежедневные снапшоты и проведённый учебный Restore Drill | Протокол Restore Drill PASS с зафиксированными RTO/RPO | **OPEN** |
| **INFRA-03** | Cloudflare R2 (приватные PDF + отдельный CDN для фото) | DevOps | Приватный бакет `pattern-files` (Public Access OFF) + отдельный публичный CDN бакет `product-images` + CORS | Прямой `GET` к PDF возвращает `403`, presigned URL работает с `Cache-Control: private, no-store, max-age=0`, фото грузятся с CDN | **OPEN** |
| **INFRA-04** | Resend и DNS-аутентификация | DevOps | Верифицированный домен в Resend (SPF, DKIM, DMARC), `RESEND_API_KEY`, `MAIL_FROM`, `ADMIN_ALERT_EMAIL` | Статус домена `Verified`, тестовое письмо заказа/оплаты доставлено во Inbox без утечки секретов и PII в логах | **OPEN** |
| **INFRA-05** | HTTPS, мониторинг и проверка доступности | DevOps | HTTPS-сертификаты для API/Frontend, `COOKIE_SECURE=true`, заполненные env по `.env.staging.example`, алерты 5xx/uptime | `/api/v1/health/ready` → `200 OK` по HTTPS, security headers активны, мониторинг ошибок и аптайма работает | **OPEN** |
