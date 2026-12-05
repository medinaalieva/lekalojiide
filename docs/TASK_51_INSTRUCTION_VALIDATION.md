# TASK 51 — INSTRUCTION VALIDATION AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Модель БД:** `ProductInstruction` (`prisma/schema.prisma`, таблица `product_instructions`)

---

## 1. Аудит модели `ProductInstruction`

В схеме Prisma (`prisma/schema.prisma`, строки 146–162) `ProductInstruction` хранит версии инструкции на уровне товара (`productId → Product`):
- `id`, `productId`, `title`, `s3Bucket`, `s3Key`, `fileName`, `fileSizeBytes`, `checksumSha256`, `version` (`Int @default(1)`), `isActive` (`Boolean @default(true)`), `createdAt`, `updatedAt`.
- При загрузке новой версии через `POST /api/v1/admin/storage/upload-instruction` предыдущие записи деактивируются (`isActive: false`), а новая запись получает `version = prev + 1` и `isActive = true`.

---

## 2. Реализованные серверные проверки (`checkProductInstructionAvailability`)

| # | Проверяемое условие | Код отказа | Поведение Purchase Guard |
| --- | --- | --- | --- |
| 1 | Запись `ProductInstruction` отсутствует | `MISSING_INSTRUCTIONS` | Блокирует одиночную покупку и ALL (`HTTP 400 MISSING_INSTRUCTIONS`) |
| 2 | Запись принадлежит другому товару / неактивна / удалена | `INSTRUCTION_INACTIVE` → `MISSING_INSTRUCTIONS` | Блокирует покупку |
| 3 | Отсутствует версия (`version < 1`, либо `fileVersion === null`, либо пустой массив `versions`) | `INSTRUCTION_NO_VERSION` → `MISSING_INSTRUCTIONS` | Блокирует покупку |
| 4 | Отсутствует `s3Key` или `s3Bucket` | `INSTRUCTION_INVALID_STORAGE_KEY` → `MISSING_INSTRUCTIONS` | Блокирует покупку |
| 5 | Неверный MIME (`!== application/pdf`) или расширение (не `.pdf`) | `INSTRUCTION_INVALID_MIME` → `MISSING_INSTRUCTIONS` | Блокирует покупку |
| 6 | Файл пустой (`< 1024 байт`) или содержит demo/stub маркеры (`demo`, `stub`, `dummy`, `fake`, `заглушка`, `демо`, `образец`) | `INSTRUCTION_DEMO_OR_STUB` → `MISSING_INSTRUCTIONS` | Блокирует покупку |
| 7 | Файл валидный PDF >= 1 КБ, активный, с `version >= 1`, `s3Bucket`, `s3Key`, не demo | `isAvailable: true` | Инструкция допускает прохождение Purchase Guard (при готовности 16/16 выкроек) |

---

## 3. Текущее состояние инструкции «Пальто оверсайз „Чолпон“»

- `Product ID`: `eea36d83-a7b8-4466-a855-699b7455aeae`
- Количество загруженных инструкций: **`0`** (`instructionStatus.isAvailable = false`, `reason = "MISSING_INSTRUCTIONS"`).
- Прямой API-запрос на добавление в корзину (как ALL, так и одиночного варианта) немедленно отклоняется сервером с `HTTP 400`, `code: "MISSING_INSTRUCTIONS"`.
- В публичном API каталога (`catalog.service.ts`) ответы `instructions` санитизируются и **не раскрывают** `s3Key` / `s3Bucket`.
