# TASK 50 — PURCHASE GUARD AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Целевой товар:** Пальто оверсайз «Чолпон» (`eea36d83-a7b8-4466-a855-699b7455aeae`)  
**Статус Purchase Guard:** **PASS** (с 1 некритичным предупреждением по проверке инструкции)

---

## 1. Аудит серверных проверок (`src/utils/pattern-availability.ts`)

Проверена реальная серверная логика `checkSingleVariantFile`, `checkPatternAvailability` и `checkFullBundleAvailability`:

| Требование Purchase Guard | Реализация в коде | Проверка | Статус |
| --- | --- | --- | --- |
| Все 16 вариантов имеют валидные файлы | `checkFullBundleAvailability` итерирует все активные обычные варианты (`size.code !== "ALL"`) и требует `100%` `isAvailable === true` | `tests/bundle-all-e2e.test.ts` (15/16 → BLOCKED) | **PASS** |
| Формат соответствует варианту | Проверяется при загрузке (`validatePatternFormatMatch` + каноническое имя SKU) и привязка `DigitalFile` к конкретному `variantId` | `tests/task-50-upload-readiness.test.ts`, `tests/storage-admin.test.ts` | **PASS** |
| Запрет demo / stub файлов | `isDemoOrStubFile`: отклоняет `< 1024 байт` и маркеры `demo`, `stub`, `dummy`, `fake`, `заглушка`, `демо`, `фиктивн`, `образец` в имени, `s3Key`, `changelog` | `tests/purchase-availability.test.ts` | **PASS** |
| Запрет неактивных `DigitalFile` | `df.isActive !== false` (неактивные `DigitalFile`, в т.ч. 3 пустых у Чолпон 42/164-170/A4, полностью игнорируются → `NO_DIGITAL_FILE`) | `tests/purchase-availability.test.ts` (#6) | **PASS** |
| Запрет старых / неподходящих версий | Используется `currentVersion` (или `currentVersionId`); проверяется `mimeType === "application/pdf"`, непустой `s3Key`, статус не `DRAFT` | `src/utils/pattern-availability.ts` | **PASS** |
| Обязательность `isVerified === true` | `if ((currentVersion as any).isVerified === false)` → `UNVERIFIED_PATTERN_FILE` | `tests/task-50-upload-readiness.test.ts`, `tests/bundle-all-e2e.test.ts` | **PASS** |
| Блокировка ALL при отсутствии 1 из 16 файлов | `checkFullBundleAvailability` возвращает `isAvailable: false` при первом же неудовлетворённом варианте | `tests/bundle-all-e2e.test.ts` (#4: 15/16 → BLOCKED) | **PASS** |
| Проверка доступности инструкции по пошиву | `CabinetService.getInstructionDownloadUrl` проверяет `isActive` и `PurchaseEntitlement`; однако `checkFullBundleAvailability` / `checkSingleVariantFile` **не** блокируют покупку при отсутствии `ProductInstruction` | Анализ кода (`pattern-availability.ts`, `cabinet.service.ts`) | **WARNING** |

---

## 2. Прямые API-проверки (без обхода через UI)

Выполнено на реальной локальной PostgreSQL и живом локальном API:
1. **Добавление одиночного варианта без файла (`tests/purchase-availability.test.ts` + live DB):**
   - `POST /api/v1/cart/items` → **`HTTP 400 Bad Request`**, код `PATTERN_FILE_NOT_READY`.
   - Попытка передать клиентские флаги обхода в теле запроса отклоняется (`tests/purchase-availability.test.ts` #10).
2. **Добавление полного комплекта ALL для «Чолпон» (`eea36d83-a7b8-4466-a855-699b7455aeae`) с подменой цены (`price: 1`):**
   - `POST http://127.0.0.1:4000/api/v1/cart/items` → **`HTTP 400 Bad Request`**, `PATTERN_FILE_NOT_READY` («Выкройка пока готовится конструктором»).
3. **Повторная проверка на этапе Checkout (`OrdersService.createOrderFromCart`):**
   - Если файл был деактивирован после добавления в корзину, checkout блокируется с `PATTERN_FILE_NOT_READY`, заказ не создаётся, корзина сохраняется атомарно (`tests/purchase-availability.test.ts` #5–#8).

---

## 3. Предупреждение по инструкции (17-й файл)

- На текущий момент `Purchase Guard` проверяет **16 вариантов выкроек**, но **не требует** наличия активной `ProductInstruction` для разблокировки покупки.
- Для «Пальто оверсайз „Чолпон“» сейчас `instructions.length === 0`.
- **Рекомендация:** администратор обязан загрузить 17-й файл (PDF-инструкцию по пошиву) во вкладке `Инструкции` **до** открытия коммерческих продаж, и в будущей итерации рассмотреть добавление флага наличия инструкции в `recalculateProductReadiness`.
