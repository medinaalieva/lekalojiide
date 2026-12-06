# TASK 81 — Payment Security & Lifecycle Test Matrix (Scenarios A–M)

**Автоматический тестовый набор:** `tests/task-81-payment-matrix.test.ts` (mock/sandbox, `0` реальных транзакций, `0` утечек в БД).  
**Итоговый результат:** **13/13 сценариев (A–M) PASS**

---

| Код | Сценарий | Ожидаемое поведение | Фактический результат |
|---|---|---|---|
| **A** | Успешная оплата | Заказ → `PAID`, платёж → `SUCCEEDED`, выдано ровно `1` право | **PASS** |
| **B** | Отклонённая оплата (`FAILED`) | Платёж → `FAILED`, заказ остаётся `PENDING`, `0` прав | **PASS** |
| **C** | Отменённая оплата (`CANCELED`) | Платёж → `CANCELED`, заказ остаётся `PENDING`, `0` прав | **PASS** |
| **D** | Повторный webhook | Идемпотентная обработка, `0` дополнительных прав | **PASS** |
| **E** | Поддельная подпись webhook | `401 SIGNATURE_VERIFICATION_FAILED`, `0` прав | **PASS** |
| **F** | Неверная сумма (`1.00` vs `550.00`) | `400 PAYMENT_AMOUNT_MISMATCH`, `0` прав | **PASS** |
| **G** | Неверная валюта (`USD` vs `KGS`) | `400 PAYMENT_CURRENCY_MISMATCH`, `0` прав | **PASS** |
| **H** | Чужой / несуществующий Order ID | `403 FORBIDDEN` на чужой `initiatePayment`; `404 ORDER_NOT_FOUND` на неизвестный `orderId` | **PASS** |
| **I** | Повторная инициализация активного платежа | Идемпотентное переиспользование существующего `PENDING` платежа | **PASS** |
| **J** | Timeout банка при инициализации | Fail-closed (`ETIMEDOUT`), `0` прав | **PASS** |
| **K** | Одновременные callback (`Promise.all`) | Транзакционная защита, ровно `1` право без дублей | **PASS** |
| **L** | Попытка скачать неоплаченный товар | `0` прав в библиотеке, скачивание невозможно | **PASS** |
| **M** | Повторное скачивание после оплаты | Оба presigned URL валидны, `downloadCount = 2` | **PASS** |
| **Guard** | `simulatePaymentResult` в `NODE_ENV=production` | `403 PAYMENT_SIMULATION_FORBIDDEN` | **PASS** |
| **UX** | `/cabinet?orderSuccess=` проверка backend статуса | Не показывает «Оплачено» без `status === "PAID"` | **PASS** |
| **Config** | `.env.staging.example` | Только плейсхолдеры, `0` реальных секретов | **PASS** |
