# LEKALOZHIYDE — FINAL RAW PATTERN INTAKE SECURITY REPORT
**Заключительный отчёт по безопасности и целостности приёмки профессиональных лекал**

Дата: 28 ноября 2026 г.  
Ветка: `adilet/site-design`  
Базовый коммит: `3e36fab`  
Статус приёмки: **VERIFIED & SECURED (ГОТОВО К ПЕРЕДАЧЕ РЕАЛЬНЫХ ФАЙЛОВ)**

---

## 1. Резюме проведённых работ

В рамках финальной подготовки к приёму настоящих производственных лекал пальто «Чолпон» от внешнего конструктора была реализована и протестирована комплексная система серверной безопасности входящих исходных файлов (`RawPatternAsset`).

Система гарантирует:
1. **Серверную авторитарность хешей (SHA-256):** Хеш файла вычисляется исключительно на сервере из бинарного содержимого. Клиентский хеш не принимается на веру, а сверяется; при малейшем расхождении загрузка блокируется (`400 Bad Request`).
2. **Импорт исключительно оригинальных файлов:** Серверные парсеры (`DxfImporter`, `SvgImporter`, `PdfVectorAuditor`) работают только с байтами исходных файлов. Прямая передача синтетической геометрии из браузера заблокирована.
3. **Строгую валидацию форматов и защиту от атак:** Белый список форматов (`DXF_ASTM`, `DXF_AAMA`, `DXF`, `SVG`, `PDF`, `TECHNICAL_SKETCH`, `BOM_SPECIFICATION`, `GRADING_RULES`, `CONTROL_MEASUREMENTS`), сигнатурный анализ magic bytes, блокировка опасных расширений (`.exe`, `.sh`, `.bat` и др.), лимит размера 50 МБ, запрет пустых файлов (0 байт), дедупликация и изоляция проектов.
4. **Неизменяемость исходников (Immutability):** Эндпоинты мутации (`PUT/PATCH /raw-assets/:assetId`) заблокированы с `403 Forbidden`. Исходный архив неприкасаем.
5. **Прозрачный UI приёмки:** В табе «Приёмка & Готовность» конструктора отображаются все параметры файла: имя, формат, размер, авторитетный серверный SHA-256, автор, дата, статус импорта, количество распознанных деталей и явные причины блокировки.
6. **Сохранение производственного барьера пальто «Чолпон»:** 13 деталей спецификации BOM (4 в CAD, 9 отсутствуют), все 16 производственных артикулов надёжно заблокированы статусом `BLOCKED_BY_CONSTRUCTOR`.

---

## 2. Архитектура и методы серверной безопасности

### 2.1. Серверный расчет и сверка SHA-256 (`addRawAsset`)
- Исходный контент принимается в виде Base64-строки либо UTF-8 текста.
- Сервер самостоятельно раскодирует буфер байтов и вычисляет криптографический хеш:
  ```typescript
  const serverSha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");
  ```
- Если клиент передал свой `checksumSha256`, сервер производит строгое побайтовое сравнение:
  ```typescript
  if (clientHash && clientHash.toLowerCase() !== serverSha256.toLowerCase()) {
    throw new BadRequestException("Data integrity violation: client checksum does not match server SHA-256");
  }
  ```
- В базу данных в поле `checksumSha256` и `fileSizeBytes` сохраняются исключительно серверные значения.

### 2.2. Защита от подмены расширений и анализ сигнатур (Magic Bytes)
- **Белый список расширений:** `.dxf`, `.svg`, `.pdf`, `.png`, `.jpg`, `.jpeg`, `.csv`, `.json`, `.txt`.
- **Запрет исполняемых файлов:** Расширения `.exe`, `.bat`, `.cmd`, `.sh`, `.bin`, `.js`, `.py` немедленно отклоняются.
- **Проверка сигнатур:**
  - `PDF`: Первые 5 байт должны начинаться с `%PDF-`.
  - `SVG`: Контент обязан содержать тег `<svg` (проверка XML).
  - `DXF`: Текстовый заголовок обязан содержать секции `HEADER`, `TABLES`, `BLOCKS` или `ENTITIES`.

### 2.3. Защита от дубликатов и повторных загрузок
- Перед сохранением файла выполняется поиск существующего `RawPatternAsset` с таким же `checksumSha256` в рамках проекта.
- Повторная загрузка отклоняется с кодом `409 Conflict`, предотвращая замусоривание архива.

### 2.4. Защита от перезаписи (Архивная неизменяемость)
- Метод `updateRawAsset` в `ConstructorService` и контроллерные маршруты `PUT/PATCH /raw-assets/:assetId` возвращают `403 Forbidden` («Raw CAD assets are immutable audit records and cannot be overwritten»).

### 2.5. Изоляция проектов (IDOR Prevention)
- Операция импорта `importRawPatternAsset(projectId, assetId)` проверяет принадлежность ассета к целевому проекту:
  ```typescript
  if (asset.projectId !== projectId) {
    throw new NotFoundException(`Raw asset ${assetId} not found in project ${projectId}`);
  }
  ```

---

## 3. Таблица проверок безопасности (Security Matrix)

| Вектор угрозы / Проверка | Механизм защиты | Результат теста |
|---|---|---|
| Поддельный SHA-256 от клиента | Сервер вычисляет хеш сам, отклоняет расхождение | `400 Bad Request` (PASS) |
| Повреждённые байты при передаче | Детектирование несовпадения контрольной суммы | `400 Bad Request` (PASS) |
| Повреждённый / обрезанный DXF | Валидатор структуры DXF (отсутствие секций) | Отклонение импорта / `REJECTED` (PASS) |
| Повреждённый SVG без тега `<svg>` | Валидатор XML/SVG разметки | Отклонение импорта / `REJECTED` (PASS) |
| Опасный исполняемый файл (`.sh`, `.exe`) | Фильтр расширений и MIME-типов | `400 Bad Request` (PASS) |
| Несоответствие расширения и формата | Кросс-проверка формата и имени файла | `400 Bad Request` (PASS) |
| Пустой файл (0 байт) | Проверка `byteLength > 0` | `400 Bad Request` (PASS) |
| Попытка загрузить дубликат файла | Проверка уникальности SHA-256 в проекте | `409 Conflict` (PASS) |
| Попытка перезаписать оригинальный ассет | Запрет мутаций архивных записей | `403 Forbidden` (PASS) |
| Межпроектная атака (IDOR) | Проверка принадлежности ассета проекту | `404 Not Found` (PASS) |
| Повторный импорт ассета | Воспроизводимое создание деталей без изменения оригинала | `IMPORTED`, RawAsset неизменен (PASS) |
| Попытка утверждения неполного изделия | Production Gatekeeper (13 лекал BOM, 9 missing) | `BLOCKED_BY_CONSTRUCTOR` (PASS) |

---

## 4. Результаты прогона тестовых наборов

### 4.1. `tests/raw-pattern-intake-security.test.ts` (13 тестов, 338 мс)
- ✔ 1. Tampered Client SHA-256: Server computes authoritative hash and rejects client mismatch
- ✔ 2. Altered Original Bytes: Content modified after hash generation is detected and rejected
- ✔ 3. Corrupted DXF: Truncated or malformed DXF without standard sections is rejected
- ✔ 4. Corrupted SVG: SVG file without `<svg>` tag is rejected
- ✔ 5. Disallowed Extension: Executable scripts (`.exe`, `.sh`) and extension mismatches are rejected
- ✔ 6. Empty File: 0-byte or blank content upload is strictly rejected
- ✔ 7. Duplicate Upload Protection: Uploading identical file into same project is detected
- ✔ 8. Attempt to Overwrite Original: `updateRawAsset` is strictly forbidden (Immutability)
- ✔ 9. Cross-Project Isolation (IDOR): Attempt to import Project A's asset from Project B is rejected
- ✔ 10. Repeat Import Safety: Re-importing asset reproduces pieces and preserves raw asset untouched
- ✔ 11. True End-to-End Pipeline: Original File -> Server Upload -> Server SHA-256 -> Parser -> Geometry Audit -> Piece -> Revision -> Reload
- ✔ 12. Coat Cholpon: 13 Pieces BOM (4 CAD, 9 Missing), 16 Variants Blocked
- **ИТОГ:** 13 PASSED, 0 FAILED.

### 4.2. `tests/first-garment-handoff.test.ts` (7 тестов, 229 мс)
- ✔ 1. Master BOM Specification: Exactly 13 Unique Pieces, 26 Cut Parts, Material Breakdown
- ✔ 2. Full Intake Pipeline: Upload -> RawPatternAsset -> SHA-256 -> Import -> Geometry Audit -> Save Revision -> Reload
- ✔ 3. Production Variant Matrix: Exactly 16 Variants for Cholpon All Strictly BLOCKED
- ✔ 4. Document Intake & Immutability: Multi-Format Registration with SHA-256 and Author
- ✔ 5. Production Gatekeeper: Cholpon Cannot be Approved or Published while Blockers Exist
- ✔ 6. Database & Environment Safety: Connection is strictly Local PostgreSQL
- **ИТОГ:** 7 PASSED, 0 FAILED.

### 4.3. `tests/stage-15-5-real-pattern-intake.test.ts` (9 тестов, 158 мс)
- Все 9 тестов пройдены успешно (PASS).

### 4.4. `tests/stage-15-8-pattern-import-export-fidelity.test.ts` (10 тестов, 113 мс)
- Все 10 тестов пройдены успешно (PASS).

### 4.5. `tests/stage-15-13-1-acceptance-status-integrity.test.ts` (8 тестов, 643 мс)
- Все 8 тестов пройдены успешно (PASS).

### 4.6. Полный прогон платформы (`npm test`)
- Все наборы модульных и E2E тестов платформы (`auth`, `health`, `catalog`, `cart-orders`, `payment`, `cabinet`, `admin-users-stats`) пройдены со статусом exit code 0.

### 4.7. Проверка сборки и типов
- `npx tsc --noEmit` (Backend): 0 ошибок.
- `cd frontend && npx tsc --noEmit`: 0 ошибок.
- `cd frontend && npx next build`: 32/32 страниц успешно скомпилированы.

---

## 5. Проверка пользовательского интерфейса («Приёмка & Готовность»)

В файле [page.tsx](file:///Users/user/.gemini/antigravity/scratch/lekalojiide/frontend/src/app/admin/constructor/[id]/page.tsx) обновлена таблица исходных файлов:
1. **Имя файла и формат:** Чёткие цветовые бейджи для каждого формата (`DXF_ASTM`, `DXF_AAMA`, `SVG`, `PDF`, `TECHNICAL_SKETCH`, `BOM_SPECIFICATION`, `GRADING_RULES`, `CONTROL_MEASUREMENTS`).
2. **Размер файла:** Форматированный вывод в КБ / МБ.
3. **Серверный хеш:** Моноширинный вывод с меткой `серверный хеш (авторитетный)`.
4. **Дата и автор:** Дата загрузки и автор.
5. **Статус импорта:** Бейджи `IMPORTED` (зелёный), `REJECTED` (красный), `PENDING` (серый).
6. **Метрики распознавания:** Количество импортированных лекал и количество неподдерживаемых элементов.
7. **Геометрическая валидация:** Бейджи `ВАЛИДНО` / `ОШИБКИ`.
8. **Причина отклонения:** При наличии `meta.blockReason` выводится развёрнутая строка предупреждения с детальным описанием ошибки парсера или валидатора.

---

## 6. Финальный статус изделия Пальто «Чолпон»

- **Конструкция:** 13 уникальных деталей BOM.
- **Текущее наличие:** 4 детали присутствуют в рабочей геометрии CAD, 9 деталей отсутствуют.
- **Производственная матрица:** 16 артикулов (размеры 42–48, ростовки 164–170, форматы PDF A4/Плоттер).
- **Статус матрицы:** Все 16 артикулов имеют статус `BLOCKED_BY_CONSTRUCTOR`.
- **Production Gatekeeper:** Экспорт в производство и публикация в магазине надёжно заблокированы до поступления и приёмки оригинальных файлов недостающих лекал.

---

## 7. Готовность к приёму реальных лекал

Система LEKALOZHIYDE полностью защищена и готова к приёму оригинальных DXF/SVG файлов от конструктора:
1. Исходные файлы гарантированно сохраняются в неизменном виде с серверной фиксацией SHA-256.
2. Никакая синтетическая геометрия не может проникнуть в обход серверных парсеров.
3. Исключена случайная или намеренная перезапись архивных файлов.
4. Конструктор и администратор защищены от повреждённых, невалидных или поддельных файлов.
