# TASK 72 — Payment Launch Pack (FreedomPay vs Optima Bank)

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**Основание:** `docs/payments/TASK_66_PAYMENT_GATEWAY_AUDIT.md`, `TASK_66_OPTIMA_BANK_INTEGRATION_SPEC.md`, `TASK_66_OPTIMA_BANK_QUESTIONNAIRE.md`.

> **Принцип достоверности:** Условия банков не выдумываются. Поддержка стран (Кыргызстан, Казахстан, Россия), валют, комиссий и протоколов Optima Bank помечена как `ТРЕБУЕТ ПИСЬМЕННОГО ПОДТВЕРЖДЕНИЯ БАНКА` до получения официальных документов.

---

## 1. Сравнение FreedomPay и Optima Bank по критериям запуска

| Критерий | FreedomPay (в проекте) | Optima Bank (целевой отдельный адаптер) |
|---|---|---|
| **Готовность кода в репозитории** | **ГОТОВ (13/13 проверок PASS, TASK 54/66)** — `FreedomPayGateway`, `pg_sig`, XML Result URL, terminal-state guard, timeout 10s | **НЕ РЕАЛИЗОВАН** — архитектура `IPaymentGateway` готова, но `OptimaBankGateway` нельзя писать до получения официальной API-документации |
| **Изоляция провайдеров** | Полностью независим (`POST /api/v1/webhooks/payments/freedompay`) | Будет полностью независим (`POST /api/v1/webhooks/payments/optima`) |
| **Hosted Checkout / PCI DSS** | Hosted Checkout (карты на сайте не вводятся) | Требуется подтверждение Hosted Checkout (SAQ A) в документации банка |
| **3-D Secure** | Поддерживается на стороне провайдера (подтвердить активацию в договоре) | `ТРЕБУЕТ ПОДТВЕРЖДЕНИЯ БАНКА` (EMV 3DS 2.x) |
| **Валюты (KGS / KZT / RUB)** | В коде выставляется `KGS`; мультивалютность уточняется по тарифу мерчанта | `ТРЕБУЕТ ПИСЬМЕННОГО ПОДТВЕРЖДЕНИЯ БАНКА` |
| **Карты КР / КЗ / РФ** | Уточняется в действующем договоре FreedomPay KG | `ТРЕБУЕТ ПИСЬМЕННОГО ПОДТВЕРЖДЕНИЯ БАНКА` (не заявлять без письма банка) |
| **Комиссии и сроки зачисления** | По коммерческому договору с FreedomPay | `ТРЕБУЕТ ПИСЬМЕННОГО ПОДТВЕРЖДЕНИЯ БАНКА` |
| **Sandbox** | Поддерживается (`FREEDOM_PAY_TEST_MODE=true`) | `ТРЕБУЕТ ПОДТВЕРЖДЕНИЯ БАНКА` (URL + тестовые карты) |
| **API initiation / status / refund** | `init_payment.php`, `get_status2.php` реализованы; возвраты уточнить по API/ЛК | `UNKNOWN — AWAITING OFFICIAL BANK DOCS` |
| **Webhook signature & IP allowlist** | `pg_sig` (MD5 по протоколу FreedomPay) реализован и проверен | `UNKNOWN — AWAITING OFFICIAL BANK DOCS` |

---

## 2. Merchant Onboarding Checklist (для выбранного провайдера)

1. Подписать договор интернет-эквайринга от юр. лица / ИП продавца.
2. Пройти модерацию сайта банком (требует закрытия `B-09`, `B-10`, `B-11`: реквизиты на `/contacts`, оферта с условиями оплаты, политика возврата, согласие на `/checkout`).
3. Получить официальную техническую документацию API (для Optima) и доступ в sandbox.
4. Зарегистрировать в ЛК провайдера боевые/тестовые URLs:
   - Callback/Webhook: `https://<prod-api-domain>/api/v1/webhooks/payments/<provider>`
   - Success URL: `https://<prod-frontend-domain>/checkout/success`
   - Failure URL: `https://<prod-frontend-domain>/checkout/failed`
5. Получить список исходящих IP-адресов банка для webhook allowlist (если предусмотрено банком).
6. Передать секреты напрямую DevOps в защищённый менеджер секретов хостинга (никогда не в чат и не в Git).

---

## 3. Технические требования к интеграции и безопасному тестированию (без реального списания)

- **Обязательные защитные инварианты (проверены в `tests/task-66-payment-gateway-contract.test.ts`):**
  - fail-closed старт при отсутствии credentials в `NODE_ENV=production`;
  - запрет `MockPaymentGateway` в `NODE_ENV=production`;
  - проверка криптографической подписи (`timingSafeEqual`), суммы и валюты (`KGS`);
  - идемпотентность (`idempotencyKey`, `PaymentWebhookEvent`, ровно 16 `PurchaseEntitlement` для Bundle ALL);
  - защита от replay и запрет перевода `CANCELLED`/`REFUNDED`/`PARTIALLY_REFUNDED` в `PAID`;
  - HTTP timeout `10s` и fail-closed обработка неизвестного статуса.
- **Процедура тестирования без реального списания:**
  1. **Этап локальных моков (уже пройден):** `tests/task-54-freedompay-hardening.test.ts` (12/12) + `tests/task-66-payment-gateway-contract.test.ts` (12/12).
  2. **Этап Sandbox (после получения sandbox от банка):** на тестовых картах банка (без реальных карт и списаний) прогнать сценарии: успешная оплата 1 размера (`550 KGS`), успешная оплата Bundle ALL (`1 400 KGS` → 16 прав), отказ (decline), отмена 3DS, дубль webhook, таймаут, возврат.

---

## 4. Короткий список: что запросить у Optima Bank прямо сейчас

1. Официальную техническую документацию API интернет-эквайринга (PDF / Swagger / примеры запросов).
2. Доступ к тестовой песочнице (sandbox URL, тестовые ключи, тестовые карты для success/decline/3DS).
3. Письменный ответ по географии и картам: принимаются ли карты **Кыргызстана, Казахстана и России** (Элкарт, Visa, Mastercard, Мир и др.), какие валюты (`KGS`/`KZT`/`RUB`) доступны.
4. Коммерческие условия: процент комиссии по типам карт, сроки зачисления (T+1/T+2), порядок возвратов (через API или ЛК).
5. Технические детали безопасности: способ аутентификации API, алгоритм подписи webhook, список IP-адресов банка, требования к сайту для прохождения модерации.
