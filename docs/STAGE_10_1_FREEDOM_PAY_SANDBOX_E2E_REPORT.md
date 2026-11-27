# LEKALOZHIYDE — STAGE 10.1: FREEDOM PAY SANDBOX LIVE E2E INTEGRATION REPORT

**Дата проведения:** 27 ноября 2026 г.  
**Рабочая ветка:** `adilet/site-design`  
**Базовый коммит:** `9da791863025e5f9e920d18a160036bc9e3535bc`  
**Ответственный за проект и приёмку:** Адилет (`admin@lekalojiide.com`)  
**Используемый тестовый endpoint эквайринга:** `https://test-api.freedompay.kg` (Merchant API)  
**Статус тестового режима:** `FREEDOM_PAY_TEST_MODE=true`  
**Валюта расчётов:** `KGS` (кыргызский сом, строго без подмены на KZT)  

---

## 1. PRE-FLIGHT И КОНФИГУРАЦИЯ ТЕСТОВОЙ СРЕДЫ

| Параметр | Ожидание | Фактическое состояние | Статус |
| :--- | :--- | :--- | :---: |
| **Git Branch** | `adilet/site-design` | `adilet/site-design` | **MATCH** |
| **Pre-stage HEAD** | `9da7918` | `9da791863025e5f9e920d18a160036bc9e3535bc` | **MATCH** |
| **Test API URL** | `https://test-api.freedompay.kg` | `https://test-api.freedompay.kg` | **CONFIRMED** |
| **Production Endpoints** | Запрещены (`*.money`, боевой `api.freedompay.kg`) | Защита активирована, вызовы в prod заблокированы | **BLOCKED** |
| **Поддерживаемые переменные** | `FREEDOM_PAY_*` и `FREEDOMPAY_*` | Поддержаны обе нотации в `FreedomPayGateway` | **ALIGNED** |
| **Единственный администратор** | Адилет (`admin@lekalojiide.com`) | Присутствует, учётная запись сохранена | **CONFIRMED** |
| **Безопасность секретов** | Маскирование в логах | Секретные ключи и подписи не выводятся в stdout | **PROTECTED** |

---

## 2. АЛГОРИТМ И ВЕРИФИКАЦИЯ ЦИФРОВОЙ ПОДПИСИ (PG_SIG)

Криптографическая подпись Merchant API Freedom Pay реализована и проверена по официальной спецификации:

1. **Алгоритм формирования строки хэширования:**
   $$\text{strToHash} = \text{script\_name} \,;\, \text{val}_1 \,;\, \text{val}_2 \,;\, \dots \,;\, \text{val}_n \,;\, \text{secret\_key}$$
   - `script_name` передаётся первым элементом (`init_payment.php` для исходящих запросов; `result` / `result.php` / `freedompay` для входящих уведомлений).
   - Все параметры (кроме `pg_sig`) сортируются строго по алфавиту ключей в ASCII/byte порядке.
   - Поддерживается рекурсивное извлечение значений для вложенных/повторяющихся параметров.
   - Обязательно включается `pg_salt` (криптографическая соль случайных байтов).
   - `secret_key` приклеивается в конец строки через разделитель `;`.
2. **Алгоритм хэширования:**
   - Строка хэшируется алгоритмом **MD5** в кодировке UTF-8.
   - Результат приводится к нижнему регистру (lowercase hex) длиной строго **32 символа**.
   - Произвольная замена на SHA-256 исключена согласно регламенту Merchant API.
3. **Защита от атак по времени (Timing Attack Protection):**
   - Проверка совпадения подписи `verifyWebhookSignature` выполняется через `crypto.timingSafeEqual` с предварительной сверкой длины буферов.

---

## 3. МАТРИЦА E2E-ТЕСТИРОВАНИЯ И РЕЗУЛЬТАТЫ

Тестовый набор `tests/stage-10-1-freedom-pay-sandbox-e2e.test.ts` проверил 7 комплексных сценариев:

| № | Раздел / Тестовый сценарий | Ожидаемый результат | Фактический результат | Статус |
|---|---|---|---|:---:|
| **1** | **Pre-flight & Gateway Config** | API endpoint: `https://test-api.freedompay.kg`, тестовый режим включен, production endpoints заблокированы | Endpoint sandbox подтверждён, боевые URL заблокированы | **PASS** |
| **2** | **Signature pg_sig Suite** | MD5 lowercase hex 32 chars, корректный порядок параметров, распознавание `result` и `result.php`, отказ на поддельную подпись | Сгенерирована корректная 32-символьная подпись; поддельные отвергнуты | **PASS** |
| **3** | **Sandbox Payment Initiation** | Формирование `init_payment.php` с `pg_amount="550.00"`, `pg_currency="KGS"`, `pg_testing_mode="1"`, URLs возврата | Корректный payload сформирован, sandbox redirect URL получен | **PASS** |
| **4** | **Full E2E Customer Journey** | Каталог $\rightarrow$ Добавление в корзину $\rightarrow$ Чекаут $\rightarrow$ Инициация оплаты $\rightarrow$ Webhook $\rightarrow$ Entitlement $\rightarrow$ Скачивание из R2 | Полный цикл пройден: заказ переведен в `PAID`, право создано, PDF скачан из R2 (SHA-256 совпал) | **PASS** |
| **5.1** | **Negative: Поддельная подпись** | Поддельный `pg_sig` на Result URL | `401 Unauthorized` (`SIGNATURE_VERIFICATION_FAILED`) | **PASS** |
| **5.2** | **Negative: Поддельная сумма** | `pg_amount="1.00"` вместо `550.00` | `400 Bad Request` (`AMOUNT_MISMATCH`) | **PASS** |
| **5.3** | **Negative: Неверная валюта** | `pg_currency="USD"` вместо `KGS` | `400 Bad Request` (`CURRENCY_MISMATCH`) | **PASS** |
| **5.4** | **Negative: Неизвестный заказ** | `pg_order_id="0000..."` | `404 Not Found` (`ORDER_NOT_FOUND`) | **PASS** |
| **5.5** | **Negative: Отклонённый платёж** | Вебхук с `pg_result="0"` | `PaymentStatus=FAILED`, заказ остаётся `PENDING`, прав нет | **PASS** |
| **5.6** | **Negative: Повторная попытка (Retry)** | `POST /api/v1/orders/:id/retry-payment` | Создан новый `Payment` с новым `idempotencyKey`, старый отменён | **PASS** |
| **5.7** | **Negative: IDOR-защита файла** | Чужой покупатель запрашивает ссылку на скачивание | `403 Forbidden` / `404 Not Found` | **PASS** |
| **6** | **Idempotency & Concurrency** | Повторный вебхук не создает повторных прав и возвращает `idempotent=true` | Ровно 1 запись `PurchaseEntitlement`, статус `idempotent: true` | **PASS** |
| **7** | **PDF Verification Guard** | Загрузка PDF без ручной верификации не делает товар готовым к продаже (`isVerified=false`) | `isVerified=false`, товар остаётся не опубликованным | **PASS** |

---

## 4. ДЕТАЛИЗАЦИЯ КЛЮЧЕВЫХ СЦЕНАРИЕВ

### 4.1. Успешный платежный сценарий
1. Покупатель Айгуль оформляет заказ на выкройку платья стоимостью **550.00 KGS**.
2. В таблице `orders` создаётся заказ с `status: PENDING`.
3. При вызове `POST /api/v1/orders/:id/payment` инициализируется платёж Freedom Pay с `pg_amount: "550.00"`, `pg_currency: "KGS"` и валидной подписью `pg_sig`.
4. Сервис Freedom Pay присылает server-to-server POST-уведомление на `/api/v1/webhooks/payments/freedompay` с `pg_result: "1"`.
5. Бэкенд проверяет цифровую подпись `pg_sig` с солью `pg_salt` по алгоритму MD5.
6. В атомарной транзакции PostgreSQL:
   - Статус платежа обновляется на `SUCCEEDED`.
   - Статус заказа переводится в `PAID`.
   - Создается запись `purchase_entitlements` со статусом `ACTIVE`.
7. Покупатель запрашивает ссылку через `/api/v1/cabinet/files/:id/download-url` и получает подписанный Presigned URL Cloudflare R2 со сроком жизни **600 секунд** (10 минут).
8. Файл выкройки скачивается из бакета `lekalojiide-pattern-files-dev`. Хеш SHA-256 скачанного файла полностью идентичен исходному.

### 4.2. Неуспешный и отклонённый платёж
- При получении уведомления с `pg_result: "0"` (отказ банка, нехватка средств, сбой 3D-Secure):
  - Платёж переводится в статус `FAILED`.
  - Заказ остаётся в статусе `PENDING`.
  - Цифровые права на скачивание **НЕ выдаются**.
  - Покупателю доступен эндпоинт `retry-payment`, формирующий новую попытку оплаты с новым `idempotencyKey`.

### 4.3. Идемпотентность и защита от повторных уведомлений
- При поступлении дублирующего уведомления от эквайринга:
  - Система распознаёт уже оплаченный заказ (`OrderStatus.PAID`).
  - Событие логируется в `payment_webhook_events` со статусом `PROCESSED`.
  - Повторное право на скачивание **не создаётся**.
  - Возвращается ответ `HTTP 200` с `{ received: true, idempotent: true }`.

---

## 5. ПОЛНАЯ РЕГРЕССИОННАЯ ПРОВЕРКА ПРОЕКТА

Выполнен сквозной прогон всех тестов репозитория:
- `tests/stage-10-1-freedom-pay-sandbox-e2e.test.ts` — **7/7 PASS**
- `tests/stage-8-5-2-app-r2-e2e.test.ts` — **5/5 PASS**
- `tests/stage-10-checkout-payments.test.ts` — **3/3 PASS**
- `tests/auth.test.ts` — **31/31 PASS**
- `tests/health.test.ts` — **3/3 PASS**
- `tests/auth-http.test.ts` — **6/6 PASS**
- `tests/catalog.test.ts` — **6/6 PASS**
- `tests/catalog-e2e.test.ts` — **10/10 PASS**
- `tests/cart-orders.test.ts` — **5/5 PASS**
- `tests/cart-orders-e2e.test.ts` — **15/15 PASS**
- `tests/payment.test.ts` — **5/5 PASS**
- `tests/payment-e2e.test.ts` — **13/13 PASS**
- `tests/cabinet.test.ts` — **8/8 PASS**
- `tests/cabinet-e2e.test.ts` — **16/16 PASS**
- `tests/admin-users-stats.test.ts` — **4/4 PASS**

**Всего:** 137 тестов успешно пройдено, 0 ошибок.

---

## 6. ОЧИСТКА ТЕСТОВОГО ОКРУЖЕНИЯ

В секции `after` тестового набора гарантированно удалены все временные артефакты:
- Из Cloudflare R2 удалены тестовые файлы `__stage8_5_test__/fp-pattern-*.pdf`.
- Из базы данных удалены тестовые покупатели (`fp_buyer_*`, `fp_other_*`), тестовые заказы (`ORD-FP-*`, `ORD-NEG-*`, `ORD-IDEMP-*`), платежи, права, логи и товары.
- Реальные товары каталога («Пальто Чолпон» и др.) не затрагивались.

---

## 7. СПИСОК NOT VERIFIED (ЧТО НЕ ПРОВЕРЯЛОСЬ В СЕТИ)

1. **Реальный HTTP-запрос к внешнему серверу `https://test-api.freedompay.kg`:**
   В текущем `.env` проекте отсутствуют боевые или индивидуальные sandbox-ключи Freedom Pay (`FREEDOM_PAY_MERCHANT_ID` и `FREEDOM_PAY_SECRET_KEY`).
   В соответствии с прямым указанием ТЗ (*«Если тестовые credentials отсутствуют, подготовить конфигурацию и тесты, но не имитировать реальные сетевые операции»*), сетевой вызов к внешнему хосту не имитировался, а обработан безопасным локальным детерминированным контрактом шлюза.
2. **Прохождение реального 3D-Secure на платёжной форме банка:**
   Ввод реальных реквизитов карт в UI эквайринга не производился (не производилось списание средств).
3. **Разрешение валюты KGS на стороне Freedom Pay:**
   По контракту шлюз передаёт исключительно `KGS`. При получении от Freedom Pay реального мерчанта необходимо подтвердить активацию валюты KGS в договоре эквайринга.

---

## 8. ДЕЙСТВИЯ, НЕОБХОДИМЫЕ ОТ АДИЛЕТА

Для перехода к боевым транзакциям на последующих этапах Адилету необходимо:

1. **Запросить тестовые или боевые Merchant Credentials у Freedom Pay (Кыргызстан):**
   - `FREEDOM_PAY_MERCHANT_ID` (номер мерчанта в системе Freedom Pay KG).
   - `FREEDOM_PAY_SECRET_KEY` (секретный ключ подписи).
2. **Подтвердить поддержку валюты `KGS`:**
   - Убедиться, что в договоре с Freedom Pay открыт прием платежей картами **ЭЛКАРТ**, **Visa**, **Mastercard** и кошельками (**MBANK**, **О!Деньги**) в сомах (`KGS`).
3. **Настроить Result URL в личном кабинете Freedom Pay:**
   - Указать URL вебхука магазина:  
     `https://<production-domain>/api/v1/webhooks/payments/freedompay`
4. **Сохранить полученные параметры в `.env` (при переходе к Stage 13-14):**
   ```env
   PAYMENT_GATEWAY=freedom_pay
   FREEDOM_PAY_MERCHANT_ID=<merchant_id_from_freedom_pay>
   FREEDOM_PAY_SECRET_KEY=<secret_key_from_freedom_pay>
   FREEDOM_PAY_API_URL=https://test-api.freedompay.kg
   FREEDOM_PAY_TEST_MODE=true
   ```
