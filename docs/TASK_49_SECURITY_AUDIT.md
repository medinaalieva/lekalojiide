# TASK 49 — SECURITY & PURCHASE GUARD AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Объект аудита:** Защита от подмены цены, обхода Purchase Guard, IDOR, дубликатов корзины и невалидных состояний заказа  
**Статус:** **PASS** (локальный API и БД; production FreedomPay/R2 — **NOT TESTED**)

---

## 1. Проверка защиты от подмены цены (Price Spoofing)

- **Точка входа:** `POST /api/v1/cart/items` и `OrdersService.createOrderFromCart`.
- **Результат аудита кода и тестов:**
  - Клиентские поля `price`, `unitPrice`, `bundlePrice`, `totalAmount` игнорируются сервером.
  - Сервер всегда читает `product.bundlePrice` (`1400 KGS` для «Пальто оверсайз „Чолпон“`) напрямую из таблицы `products` в PostgreSQL.
  - При создании заказа `OrderItem.priceSnapshot` и `Order.totalAmount` пересчитываются исключительно на сервере.
  - Подтверждено тестом в `tests/bundle-all-e2e.test.ts` (попытка передать `price: 1` в payload → итоговая цена заказа остаётся `1400 KGS`).

---

## 2. Проверка Purchase Guard (прямой обход API)

### 2.1. Прямая проверка на живом локальном API (реальная PostgreSQL)
Выполнен прямой HTTP-запрос на локальный backend (`http://127.0.0.1:4000/api/v1/cart/items`) с попыткой добавить «Пальто оверсайз „Чолпон“» (`eea36d83-a7b8-4466-a855-699b7455aeae`) как комплект ALL и с подменой цены (`price: 1`):
- **Запрос:** `POST /api/v1/cart/items` с `{ productId: "eea36d83-a7b8-4466-a855-699b7455aeae", isFullBundle: true, price: 1 }`
- **Фактический ответ сервера:**
  - HTTP статус: **`400 Bad Request`**
  - Код ошибки: **`PATTERN_FILE_NOT_READY`**
  - Сообщение: **`"Выкройка пока готовится конструктором"`**
- **Вывод:** Purchase Guard полностью блокирует покупку реального товара «Чолпон» до загрузки и верификации всех реальных файлов. Обход через прямой API невозможен.

### 2.2. Проверка граничных условий Purchase Guard (`checkFullBundleAvailability`)
Подтверждено аудитом `pattern-availability.ts` и тестами `tests/bundle-all-e2e.test.ts`:
- `15 из 16` готовых вариантов → **BLOCKED** (`PATTERN_FILE_NOT_READY`).
- Наличие `DEMO_OR_TEST_STUB` хотя бы у 1 варианта → **BLOCKED**.
- Наличие `isVerified: false` хотя бы у 1 файла → **BLOCKED**.
- Отсутствие `fileKey` / неактивный файл / неподходящий формат → **BLOCKED**.
- Только при `16/16` готовых, активных, верифицированных, не-stub файлах (и при наличии `hasBundleOption = true`, `bundlePrice > 0`) покупка ALL разрешается.

---

## 3. Проверка корзины, дубликатов и изоляции (Cart & IDOR)

1. **Дубликаты комплекта ALL в корзине:**
   - На уровне БД защищено частичным уникальным индексом `cart_items_cart_product_full_bundle_key (cart_id, product_id) WHERE is_full_bundle = true`.
   - На уровне сервиса `CartService` повторное добавление того же комплекта ALL не создаёт вторую строку и не задваивает цену (`1400 KGS` остаётся `1400 KGS`).
2. **Удаление позиции из корзины:**
   - Удаление `CartItem` проверяет принадлежность корзины текущему пользователю (`cart.userId === userId`).
3. **IDOR (доступ к чужим заказам, библиотеке и файлам):**
   - `OrdersService` и `CabinetService` проверяют `userId`.
   - Попытка чужого пользователя скачать файл или получить права по чужой покупке возвращает **`403 Forbidden`** (подтверждено в `tests/bundle-all-e2e.test.ts` и `cabinet-e2e`).
4. **Терминальные состояния заказа (исправлено в TASK 49):**
   - Повторный или запоздалый `SUCCEEDED` webhook для `CANCELLED`, `REFUNDED` или `PARTIALLY_REFUNDED` заказа теперь отклоняется с `WebhookStatus.IGNORED` без выдачи `PurchaseEntitlement`.

---

## 4. Секреты и конфиденциальные данные

- В рамках TASK 49 секреты, ключи R2, пароли БД и содержимое `.env` не изменялись, не логировались и не выводились в отчёты.
- Production-окружение не затрагивалось.
