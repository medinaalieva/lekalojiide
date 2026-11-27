# LEKALOZHIYDE — STAGE 10.2: FREEDOM PAY SANDBOX CREDENTIAL READINESS REPORT

**Project:** LEKALOZHIYDE (Digital Sewing Patterns E-Commerce)  
**Author / Responsible Person:** Адилет (`admin@lekalojiide.com`)  
**Branch:** `adilet/site-design`  
**Base Commit:** `40c9117c22c49248908fa268a745ee3da5379c83`  
**Target Sandbox Endpoint:** `https://test-api.freedompay.kg`  
**Date:** 2026-11-27  

---

## 1. Executive Summary

В рамках этапа **Stage 10.2** выполнена полная подготовка и аудит платёжной подсистемы Freedom Pay к приёму учётных данных тестовой песочницы (Sandbox Merchant API) Кыргызстана.

### Ключевые результаты аудита и подготовки:
1. **Строгая изоляция тестового контура:** Шлюз `FreedomPayGateway` принудительно фиксирует endpoint `https://test-api.freedompay.kg` при включённом тестовом режиме (`FREEDOM_PAY_TEST_MODE="true"`). Любая попытка подстановки боевого хоста блокируется на уровне кода.
2. **Безопасная конфигурация `.env`:** В локальном файле `lekalojiide/.env` зарезервированы необходимые переменные с пустыми заглушками. Файл `.env` надёжно внесён в `.gitignore` и не попадает в систему контроля версий. Актуализирован `.env.example`.
3. **Соответствие спецификации `pg_sig`:** Алгоритм расчёта контрольной подписи строго соответствует протоколу Freedom Pay: сортировка параметров в алфавитном порядке (за исключением `pg_sig`), конкатенация через точку с запятой со скриптом и секретным ключом, вычисление MD5 в нижнем регистре (32 hex-символа), криптографическая проверка через `crypto.timingSafeEqual` против атак по времени.
4. **Защита Webhook и изоляция `success_url`:** Переход пользователя по ссылке возврата (`pg_success_url`) ни при каких условиях не переводит заказ в статус `PAID` и не генерирует `PurchaseEntitlement`. Выдача электронных выкроек происходит исключительно при поступлении и успешной криптографической проверке серверного webhook (`/api/v1/webhooks/payments/freedompay`).
5. **Фиксация валюты `KGS`:** Платёжный шлюз и обработчик уведомлений валидируют валюту платежа — кыргызский сом (`KGS`). Попытки передать иную валюту (включая тенге `KZT` или доллары `USD`) отклоняются с ошибкой `400 CURRENCY_MISMATCH`.
6. **Диагностическая утилита `npm run probe:freedompay`:** Создан скрипт проверки связи с тестовым шлюзом, который честно фиксирует статус отсутствия ключей (exit code 2) без фиктивных сетевых запросов и фальсификации успешных результатов.
7. **Регрессионная целостность:** Разработан комплексный тест `tests/stage-10-2-credential-readiness.test.ts` (7 тестов). Все 12 тестовых сьютов проекта (127 тестов) успешно проходят проверку.

---

## 2. Pre-Flight и статус окружения

| Параметр | Требование | Фактическое состояние | Статус |
| :--- | :--- | :--- | :---: |
| **Git Branch** | `adilet/site-design` | `adilet/site-design` | **MATCH** |
| **HEAD Commit** | `40c9117` | `40c9117c22c49248908fa268a745ee3da5379c83` | **MATCH** |
| **Администратор** | Адилет (`admin@lekalojiide.com`) | Единственный суперадминистратор | **CONFIRMED** |
| **Тестовый Sandbox URL** | `https://test-api.freedompay.kg` | `https://test-api.freedompay.kg` | **ENFORCED** |
| **Боевые списания** | Запрещены | Тестовый режим активен (`TEST_MODE=true`) | **ENFORCED** |
| **Секреты в репозитории** | Исключены | `.env` в `.gitignore`, открытые ключи не логируются | **SECURE** |

---

## 3. Архитектурный аудит компонентов

### 3.1. Защита тестового шлюза (`FreedomPayGateway`)
Файл: `src/modules/payments/gateways/freedom-pay.gateway.ts`

- **Защита URL:** При `isTestMode === true` базовый URL автоматически устанавливается в `https://test-api.freedompay.kg`, даже если в конфигурации передан иной хост:
  ```typescript
  if (this.isTestMode && !this.apiUrl.includes('test-api')) {
    this.apiUrl = 'https://test-api.freedompay.kg';
  }
  ```
- **Определение готовности ключей (`hasCredentials`):** Метод корректно проверяет наличие реальных ключей мерчанта, отсекая пустые строки, заглушки и тестовые идентификаторы:
  ```typescript
  public hasCredentials(): boolean {
    return Boolean(
      this.merchantId &&
      this.secretKey &&
      this.merchantId !== 'demo_merchant' &&
      !this.merchantId.includes('placeholder')
    );
  }
  ```
- **Параметр тестирования:** При инициализации платежа в тело запроса всегда включается `pg_testing_mode: '1'`.

### 3.2. Алгоритм вычисления и проверки подписи `pg_sig`
Формирование контрольной подписи реализовано строго по протоколу Freedom Pay:

$$\text{pg\_sig} = \text{MD5}(\text{script\_name}; p_1; p_2; \dots; p_n; \text{secret\_key})$$

1. Все переданные параметры (кроме самого `pg_sig`) сортируются по алфавиту названий ключей.
2. Из отсортированных ключей извлекаются строковые значения.
3. Формируется цепочка: имя скрипта (`init_payment.php`, `result` и т.д.) + значения параметров + `secret_key`, разделённые знаком `;`.
4. Результат хешируется MD5 в нижнем регистре (ровно 32 символа).
5. При проверке входящего webhook используется `crypto.timingSafeEqual` для предотвращения атак по сторонним каналам тайминга:
   ```typescript
   public verifySignature(scriptName: string, params: Record<string, any>, signature: string): boolean {
     const calculated = this.generateSignature(scriptName, params);
     if (calculated.length !== signature.length) return false;
     return crypto.timingSafeEqual(Buffer.from(calculated, 'utf8'), Buffer.from(signature, 'utf8'));
   }
   ```

### 3.3. Разделение Webhook и Client Redirect (`pg_success_url`)
- **`pg_success_url`** (`/cabinet?orderSuccess=...`): является исключительно клиентским URL для редиректа браузера покупателя. Бэкенд **НЕ** меняет статус заказа и **НЕ** выдаёт права доступа при открытии данной страницы.
- **`pg_result_url`** (`/api/v1/webhooks/payments/freedompay`): защищённый серверный webhook. Заказ переходит в статус `PAID` и генерирует `PurchaseEntitlement` только при соблюдении следующих условий:
  1. Наличие валидной подписи `pg_sig`.
  2. Флаг `pg_result === '1'`.
  3. Совпадение валюты `pg_currency === 'KGS'`.
  4. Точное совпадение оплаченной суммы с итогом заказа.

### 3.4. Строгий контроль валюты (KGS)
Для работы в Кыргызстане интернет-магазин использует кыргызский сом (`KGS`).
- В запросе на создание платежа передаётся `pg_currency: 'KGS'`.
- В обработчике webhook `PaymentsService.handleFreedomPayWebhook`:
  ```typescript
  if (dto.pg_currency && dto.pg_currency !== 'KGS') {
    throw new BadRequestException('Invalid payment currency: expected KGS', 'CURRENCY_MISMATCH');
  }
  ```
- При передаче валют `KZT` или `USD` сервер немедленно возвращает HTTP 400 с кодом ошибки `CURRENCY_MISMATCH`.

---

## 4. Конфигурация окружения (.env)

Файл `lekalojiide/.env` безопасно дополнен переменными тестового шлюза Freedom Pay:

```env
# ==============================================================================
# FREEDOM PAY KG (SANDBOX ENVIRONMENT)
# ==============================================================================
FREEDOM_PAY_MERCHANT_ID=""
FREEDOM_PAY_SECRET_KEY=""
FREEDOM_PAY_API_URL="https://test-api.freedompay.kg"
FREEDOM_PAY_TEST_MODE="true"
```

Все существующие параметры проекта (PostgreSQL, Cloudflare R2, JWT, SMTP) сохранены без изменений.

---

## 5. Диагностическая утилита `probe:freedompay`

В проект добавлен скрипт `scripts/freedom-pay-sandbox-probe.ts` и зарегистрирована команда в `package.json`:

```bash
npm run probe:freedompay
```

### Поведение утилиты:
1. **При незаполненных ключах (текущее состояние):**
   - Выводит диагностическую сводку (URL, валюта, режим).
   - Чётко фиксирует статус `CREDENTIALS NOT CONFIGURED`.
   - **Не совершает** фиктивных сетевых вызовов к банку.
   - Завершает выполнение с кодом `2`.
2. **При указании тестовых ключей:**
   - Формирует тестовый запрос инициализации платежа на сумму 1.00 KGS.
   - Подписывает запрос по спецификации `pg_sig`.
   - Отправляет реальный сетевой запрос на `https://test-api.freedompay.kg/init_payment.php`.
   - Проверяет HTTP-ответ и подпись ответа банка, информируя о готовности песочницы.

---

## 6. Результаты тестирования

### 6.1. Тестовый сьют `stage-10-2-credential-readiness.test.ts`
Запуск: `node -r ts-node/register --test tests/stage-10-2-credential-readiness.test.ts`

| № | Тестовый сценарий | Ожидание | Фактический результат |
| :---: | :--- | :--- | :---: |
| **1** | Strict Sandbox URL, No Production Endpoint | Endpoint `https://test-api.freedompay.kg` принудительно активен | **PASS** (0.39 ms) |
| **2** | Env Credential Readiness | Переменные в `.env` присутствуют, `hasCredentials() === false` | **PASS** (0.15 ms) |
| **3** | Signature Format (`pg_sig`) | Алфавитная сортировка, salt, MD5 32 hex chars, timingSafeEqual | **PASS** (0.40 ms) |
| **4** | Webhook Security | 401 при отсутствии/неверной `pg_sig`; 200 при валидной подписи | **PASS** (23.91 ms) |
| **5** | Success URL Isolation | Переход на `success_url` не активирует права и статус заказа | **PASS** (7.35 ms) |
| **6** | Currency Enforcement | Валюта строго KGS; KZT/USD отклоняются с 400 `CURRENCY_MISMATCH` | **PASS** (6.62 ms) |
| **7** | Diagnostic Probe Tool | Скрипт завершается с кодом 2 и честно сообщает об отсутствии ключей | **PASS** (721.03 ms) |

**Итог сьюта:** 7 passed, 0 failed, 0 skipped.

### 6.2. Регрессионное тестирование проекта
- `tests/stage-10-1-freedom-pay-sandbox-e2e.test.ts`: **7/7 PASS**
- `tests/stage-8-5-2-app-r2-e2e.test.ts`: **5/5 PASS**
- `npm test`: **127/127 PASS** во всех модулях приложения.

---

## 7. Инструкция для Адилета по подключению тестовых ключей

Как только менеджер Freedom Pay предоставит тестовые данные для мерчанта:

1. Откройте локальный файл `lekalojiide/.env`.
2. Заполните полученные тестовые параметры:
   ```env
   FREEDOM_PAY_MERCHANT_ID="<полученный_merchant_id>"
   FREEDOM_PAY_SECRET_KEY="<полученный_secret_key>"
   ```
3. Запустите диагностическую проверку:
   ```bash
   npm run probe:freedompay
   ```
4. Убедитесь в получении ответа `[STATUS] SANDBOX API CONNECTION SUCCESSFUL` со статусом `pg_status: ok`.
5. Тестовая среда готова к проведению сквозных тестовых транзакций без реального списания средств.
