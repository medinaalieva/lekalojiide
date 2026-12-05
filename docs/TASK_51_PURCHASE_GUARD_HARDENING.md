# TASK 51 — PURCHASE GUARD HARDENING

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Целевой товар:** Пальто оверсайз «Чолпон» (`eea36d83-a7b8-4466-a855-699b7455aeae`)  
**Статус Purchase Guard:** **`PASS`**

---

## 1. Реализованные серверные усиления Purchase Guard

### 1.1. Обязательная проверка инструкции по пошиву (`src/utils/pattern-availability.ts`)
- Введена функция `checkProductInstructionAvailability(product)` (подробно в `TASK_51_INSTRUCTION_VALIDATION.md`).
- Интегрирована в:
  - `checkPatternAvailability(variant, childVariants)` — блокирует одиночную покупку при отсутствии/невалидности инструкции с кодом `MISSING_INSTRUCTIONS`.
  - `assertPatternAvailable(variant, ...)` — выбрасывает `BadRequestError("MISSING_INSTRUCTIONS", ...)` вместо общего кода, когда причина — инструкция.
  - `checkFullBundleAvailability(product)` — блокирует комплект ALL при отсутствии/невалидности инструкции или при неготовности хотя бы 1 из 16 активных вариантов, возвращая `instructionStatus` и полный список `blockingReasons`.
- Подключена во все Prisma-запросы корзины, оформления заказа и каталога:
  - `src/modules/cart/cart.service.ts` (`getUserCart`, `addItem` bundle/single, `updateItem`, `formatCart`)
  - `src/modules/orders/orders.service.ts` (`checkout` bundle/single)
  - `src/modules/catalog/catalog.service.ts` (`getProductBySlug`, `getProductById`, `getProductVariants`, с санитизацией `instructions` в публичных ответах без утечки `s3Key`/`s3Bucket`)
  - `src/utils/product-readiness.ts` (`recalculateProductReadiness`: товар не переходит в `READY_FOR_PUBLICATION` / `PUBLISHED` без валидной инструкции).

### 1.2. Строгая серверная проверка всех 16 вариантов
Для каждого активного обычного варианта (`size.code !== "ALL"`) на сервере проверяются:
- активность товара и варианта (`isActive !== false`);
- наличие активного `DigitalFile (PATTERN)` и актуального `FileVersion` (`currentVersion`);
- `mimeType === "application/pdf"`, непустой `s3Key`;
- отсутствие признаков demo/stub (`>= 1024` байт, без ключевых слов заглушек);
- статус не `DRAFT`;
- обязательное ручное подтверждение физической проверки **`isVerified === true`**.

Для комплекта **ALL** требуется прохождение **100% (16 из 16)** активных вариантов **и** наличие валидной PDF-инструкции.

### 1.3. Запрет автоматической верификации и контроль допуска 1:1 (`src/modules/storage/storage-admin.controller.ts`)
- В `uploadPattern` и `uploadPatternsBulk` принудительно выставляется `isVerified: false` на каждую новую версию `FileVersion` (передать `isVerified: true` при загрузке больше невозможно).
- В `PATCH /api/v1/admin/storage/variants/:variantId/files/:versionId/verify` расширена схема `VerifyFileVersionSchema` (без миграции БД): поддерживаются опциональные поля `constructorName`, `testSquareWidthMm`, `testSquareHeightMm`, `actualSizeConfirmed`, `registrationMarksConfirmed`.
- При отклонении контрольного квадрата от `100 ± 1 мм` (вне `[99..101]`) сервер отклоняет верификацию с `BadRequestError("SCALE_TOLERANCE_EXCEEDED")`.
- Сведения о физической проверке и подпись конструктора сохраняются в `FileVersion.changelog` с датой проверки.
