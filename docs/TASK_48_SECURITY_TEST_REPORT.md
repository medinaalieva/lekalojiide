# TASK 48 — SECURITY & TEST REPORT
## Проверка безопасности и 12 обязательных тестов комплекта ALL

**Тестовый файл:** [tests/bundle-all-e2e.test.ts](file:///Users/user/.gemini/antigravity/scratch/lekalojiide/tests/bundle-all-e2e.test.ts)  
**Результат прогона:** **10/10 тестовых блоков (покрывающих все 12 требований) — PASS (`0` ошибок, `199 ms`)**.

---

## 1. Покрытие всех 12 обязательных сценариев

| # | Требуемый сценарий | Результат | Фактическое подтверждение |
|---:|---|---|---|
| 1 | Покупка полного комплекта ALL | **PASS** | `cartService.addItem({ productId, isFullBundle: true })` → `ordersService.checkout` → оплата |
| 2 | Корректная цена `1400 KGS` (без подмены клиентом) | **PASS** | `cart.totalAmount === 1400`, `order.totalAmount === 1400` строго из `product.bundlePrice` |
| 3 | Все 16 вариантов включены | **PASS** | `bundleVariantsCount === 16`, в библиотеке ровно 8 `A4` + 8 `PLOTTER_900` |
| 4 | Недоступность комплекта при заблокированном варианте | **PASS** | При `15/16` готовых вариантов добавление отклонено с `PATTERN_FILE_NOT_READY` |
| 5 | Выдача 16 прав после успешной оплаты | **PASS** | После `SUCCEEDED` создано ровно `16` активных `PurchaseEntitlement` |
| 6 | Нет прав до оплаты | **PASS** | При заказе в статусе `PENDING` в `/cabinet/library` ровно `0` прав |
| 7 | Повторный callback не создаёт дубли | **PASS** | Повторный вызов подтверждения оплаты оставил ровно `16` прав (идемпотентность `upsert`) |
| 8 | IDOR: пользователь не может скачать чужие файлы | **PASS** | `user2` видит `0` файлов в библиотеке; попытка `getDownloadUrl(user2, user1EntitlementId)` отклонена с `403 FORBIDDEN` |
| 9 | Отдельная покупка размера работает | **PASS** | Покупка одного варианта (`550 KGS`) выдаёт ровно `1` `PurchaseEntitlement` (`isFullBundle: false`) |
| 10 | Старые заказы корректно читаются | **PASS** | `ordersService.getUserOrders` корректно читает и legacy `OrderItem` (`variantId != null`), и bundle `OrderItem` (`variantId: null`) |
| 11 | Удаление комплекта из корзины | **PASS** | `cartService.removeItem` удаляет full-bundle позицию, `totalAmount` возвращается к `0` |
| 12 | Повторное добавление комплекта отклоняется | **PASS** | Повторный `addItem` того же комплекта возвращает `409 VARIANT_ALREADY_IN_CART` |

---

## 2. Матрица проверок безопасности

- **IDOR / Ownership:** подтверждено — `CabinetService.getDownloadUrl` блокирует доступ чужого пользователя (`403 FORBIDDEN`), `OrdersService` проверяет `order.userId === user.sub`, `CartService` изолирует корзину по `userId`.
- **Подмена цены:** невозможна — `AddToCartSchema` и `CheckoutDtoSchema` не принимают цену от клиента; цена комплекта всегда вычисляется сервером из `Product.bundlePrice`.
- **Обход Purchase Guard:** невозможен — проверка `checkFullBundleAvailability` выполняется дважды: при добавлении в корзину и повторно внутри транзакции `checkout` под row-lock корзины.
- **Повторные webhook/callback:** защищены транзакционной идемпотентностью и уникальным ключом `(userId, variantId)` в `purchase_entitlements`.
- **Production credentials / реальный FreedomPay webhook:** **NOT TESTED** (реальные платежи запрещены ограничениями TASK 48).
