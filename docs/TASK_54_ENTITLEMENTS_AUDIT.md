# TASK 54 — BUNDLE ALL & PURCHASE ENTITLEMENTS AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Статус:** **`PASS`**

---

## Проверка целостности прав доступа (реальная локальная PostgreSQL)

1. **Обычная покупка одного варианта (`550 KGS`):**
   - Проходит Purchase Guard (1 верифицированный PDF + валидная PDF-инструкция), после оплаты выдаёт ровно `1` `PurchaseEntitlement` (`bundle-all-e2e.test.ts` #9).
2. **Bundle ALL (`1400 KGS`, серверная цена):**
   - Проходит Purchase Guard (16/16 верифицированных PDF + валидная PDF-инструкция); попытка подменить цену с клиента игнорируется.
   - До подтверждения оплаты существует строго `0` `PurchaseEntitlement` (`STATE 1`).
   - После подтверждённого `SUCCEEDED` webhook FreedomPay атомарно создаётся ровно `16` `PurchaseEntitlement` (`STATE 4`).
   - При конкурентных/повторных callbacks количество прав остаётся ровно `16` (0 дублей).
3. **Защита от доступа без оплаты:**
   - При `FAILED`, `CANCELLED`, `REFUNDED`, `PARTIALLY_REFUNDED`, несовпадении суммы/валюты или невалидной подписи выдаётся `0` прав.
4. **Старые заказы (legacy `OrderItem` с `productVariantId != null, isFullBundle: false`):**
   - Корректно читаются и не затронуты (`bundle-all-e2e.test.ts` #10).
5. **Purchase Guard из TASK 51:**
   - Не ослаблен; `tests/task-51-purchase-guard.test.ts` пройден `8/8`.
