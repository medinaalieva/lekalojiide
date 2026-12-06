# TASK 81 — FreedomPay Integration Status & Official Verification Checklist

**Модуль:** `src/modules/payments/gateways/freedom-pay.gateway.ts`, `src/modules/payments/payment-webhooks.controller.ts`  
**Текущий статус:** **CODE READY (LOCAL/MOCK PASS)** / **BLOCKED ON MERCHANT SANDBOX & PRODUCTION CREDENTIALS**

---

## 1. Проверка 16 параметров интеграции FreedomPay (PayBox API)

| # | Параметр / Требование | Текущая реализация в коде | Статус |
|---|---|---|---|
| 1 | Merchant ID (`pg_merchant_id`) | Читается из `FREEDOM_PAY_MERCHANT_ID`; fail-closed проверка в `validateStartupConfig` | **IMPLEMENTED (awaiting real ID)** |
| 2 | Secret Key | Читается из `FREEDOM_PAY_SECRET_KEY`; хардкод `test_secret_*` запрещён; никогда не логируется | **IMPLEMENTED (awaiting real key)** |
| 3 | Формирование подписи (`pg_sig`) | Алфавитная сортировка ключей, конкатенация `script_name;values;secret`, MD5 hex lowercase | **IMPLEMENTED — verify against merchant portal version** |
| 4 | Подпись webhook (`verifyWebhookSignature`) | Проверка `pg_sig` по секретному ключу с constant-time / строгой проверкой | **IMPLEMENTED & TESTED** |
| 5 | Result URL (`pg_result_url`) | `${APP_URL}/api/v1/payments/webhooks/freedompay`; возвращает подписанный XML (`pg_status=ok/rejected/error`) | **IMPLEMENTED & TESTED** |
| 6 | Success URL (`pg_success_url`) | `${FRONTEND_URL}/cabinet?orderSuccess=${orderNumber}` (статус подтверждается только через Backend) | **IMPLEMENTED & HARDENED** |
| 7 | Failure URL (`pg_failure_url`) | `${FRONTEND_URL}/checkout?orderFailed=${orderNumber}` (показывает баннер ошибки) | **IMPLEMENTED & HARDENED** |
| 8 | Сумма и валюта (`pg_amount`, `pg_currency`) | `amount.toFixed(2)`, `KGS`; серверная сверка в `handleWebhook` | **IMPLEMENTED & TESTED** |
| 9 | Order ID (`pg_order_id`) | Внутренний UUID заказа (`order.id`), описание `Оплата выкроек LEKALO ZHIIDE (Заказ ...)` | **IMPLEMENTED & TESTED** |
| 10 | Повторные callback | Идемпотентный `upsert`, `0` дублей прав | **TESTED PASS** |
| 11 | Поддельные callback | Отклоняются с `401 SIGNATURE_VERIFICATION_FAILED` + XML `pg_status=rejected` | **TESTED PASS** |
| 12 | Timeout | `AbortController` `10_000 ms`, fail-closed (`0` прав) | **TESTED PASS** |
| 13 | Повторная инициализация | Переиспользует активный `PENDING` платёж идемпотентно | **TESTED PASS** |
| 14 | Несовпадение суммы | Отклоняется (`PAYMENT_AMOUNT_MISMATCH`), `0` прав | **TESTED PASS** |
| 15 | Несовпадение валюты | Отклоняется (`PAYMENT_CURRENCY_MISMATCH`), `0` прав | **TESTED PASS** |
| 16 | Повторная оплата / терминальные статусы | `PAID` идемпотентен; `REFUNDED` и `CANCELLED` игнорируют запоздалые `PAID` callback | **TESTED PASS** |

---

## 2. Что необходимо подтвердить с FreedomPay перед включением Production

1. Получить официальную версию Merchant API документации, привязанную к договору мерчанта (подтвердить формат `init_payment.php`, имя скрипта в `pg_sig` для Result URL callback, формат `pg_result` и список IP-адресов webhook-серверов, если используется allowlist).
2. Получить отдельные **Sandbox** credentials (для Staging) и **Production** credentials (`FREEDOM_PAY_MERCHANT_ID`, `FREEDOM_PAY_SECRET_KEY`).
3. Письменно подтвердить поддерживаемые карты и регионы (Кыргызстан — ЭЛКАРТ/Visa/MC/QR; Казахстан — Visa/MC; Россия — МИР/альтернативные каналы), комиссии и регламент возвратов.
4. Провести контролируемый тестовый платёж + возврат в Staging Sandbox, затем 1 контролируемый live-платёж в Production.
