# TASK 54 — FREEDOMPAY CREDENTIALS HARDENING

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Изменённый файл:** `src/modules/payments/gateways/freedom-pay.gateway.ts`  
**Статус:** **`PASS WITH WARNINGS`** (hardcoded secret удалён и fail-closed подтверждён тестами; боевые Merchant credentials задаются только на Production-хостинге)

---

## 1. Устранённый дефект P0

В `freedom-pay.gateway.ts:78` ранее присутствовал захардкоженный fallback secret `"test_secret_key_lekalozhiide"`, позволявший подделать подпись `pg_sig` при незаданном `FREEDOM_PAY_SECRET_KEY`.

### Выполненные исправления
1. **Полностью удалён hardcoded fallback secret** из `generateSignature()` и `hasCredentials()`.
2. Любые пустые значения, плейсхолдеры (`replace-with-secret-key`, `TEST_MERCHANT`, `replace-with-merchant-id`) и секреты с префиксом `test_secret_` отклоняются fail-closed (`FREEDOM_PAY_SECRET_MISSING`).
3. Добавлен метод `validateStartupConfig(env)`:
   - В `NODE_ENV=production` требует `FREEDOM_PAY_MERCHANT_ID`, `FREEDOM_PAY_SECRET_KEY`, `FREEDOM_PAY_API_URL`, `APP_URL`, `FRONTEND_URL` (и запрещает `localhost`/`127.0.0.1` в URL).
   - Никогда не выводит значения секретов в логи, ошибки или API responses (в сообщении перечисляются только имена отсутствующих переменных).
4. `verifyWebhookSignature()` немедленно возвращает `false` при `!this.hasCredentials()`.
5. `initiatePayment()` в `NODE_ENV=production` требует `validateStartupConfig()`, имеет таймаут `10s` (`AbortController`) и в блоке `catch` выбрасывает ошибку `FREEDOM_PAY_GATEWAY_UNAVAILABLE` вместо фиктивного fallback URL.
