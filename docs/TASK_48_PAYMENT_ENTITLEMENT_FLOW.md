# TASK 48 — PAYMENT & ENTITLEMENT FLOW
## Полный поток комплекта ALL: `Product → Cart → Order → Payment → Entitlements → Downloads`

---

## 1. Пошаговая архитектура потока

```mermaid
flowchart LR
  P["Product (hasBundleOption=true, bundlePrice=1400)"] --> PG1["Purchase Guard: checkFullBundleAvailability (16/16 READY)"]
  PG1 --> C["CartItem (isFullBundle=true, productId, variantId=NULL)"]
  C --> PG2["Checkout TX: Row Lock + Re-check 16/16 + Server Price 1400 KGS"]
  PG2 --> O["Order (PENDING) + OrderItem (isFullBundle=true, productId, variantId=NULL)"]
  O --> PAY["Payment Gateway / Callback (SUCCEEDED)"]
  PAY --> ENT["Atomic TX: 16x PurchaseEntitlement upsert (8 A4 + 8 PLOTTER_900)"]
  ENT --> CAB["Cabinet Library & Downloads (Presigned URLs 60-900s + IDOR 403)"]
```

---

## 2. Гарантии на каждом этапе

1. **Product (`GET /api/v1/catalog/products/:slug`):**
   - Возвращает `bundleAvailability` (`isAvailable`, `totalVariantsCount`, `availableVariantsCount`, `reason`, `message`), вычисленный по **всем 16 активным вариантам** товара.
2. **Cart (`POST /api/v1/cart/items` с `{ productId, isFullBundle: true }`):**
   - Проверяет `product.isActive`, `hasBundleOption`, `bundlePrice > 0` и `checkFullBundleAvailability` (блокирует, если хотя бы 1 из 16 вариантов не готов).
   - Цена всегда берётся с сервера (`1400 KGS`); дубль комплекта отклоняется с `409 VARIANT_ALREADY_IN_CART`.
3. **Order (`POST /api/v1/orders/checkout`):**
   - Под `SELECT ... FOR UPDATE` на корзине повторно проверяет 16/16 вариантов, фиксирует серверную цену `1400 KGS` в `OrderItem.priceAtPurchase`, сохраняет `productSnapshot` с меткой `Комплект ALL — все размеры и ростовки`, создаёт заказ в статусе `PENDING` и очищает корзину.
   - **До подтверждения оплаты выдаётся ровно `0` прав (`PurchaseEntitlement`).**
4. **Payment Confirmation (`PaymentsService.handleWebhook` / `simulatePaymentResult`):**
   - Внутри единой транзакции переводит `Payment → SUCCEEDED`, `Order → PAID`.
   - Для каждого `OrderItem` с `isFullBundle === true && productId`: выбирает все активные обычные варианты товара (`size.code != "ALL"`, для «Чолпон» — 16 шт.) и делает `upsert` по уникальному ключу `(userId, variantId)`.
   - Повторные callback/webhook полностью идемпотентны: дубли `PurchaseEntitlement` не создаются.
5. **Cabinet & Downloads (`/cabinet/library`, `/cabinet/downloads`):**
   - Покупатель видит все 16 файлов (8 A4 + 8 PLOTTER_900) с бейджем **«Комплект ALL — все размеры и ростовки»**, каждый файл скачивается отдельно по временной подписанной ссылке с проверкой владельца и rate-limit.
