# TASK 50 — UPLOAD PIPELINE AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Целевой товар:** Пальто оверсайз «Чолпон» (`eea36d83-a7b8-4466-a855-699b7455aeae`)  
**Статус upload pipeline после локальных исправлений:** **`READY WITH WARNINGS`**

---

## 1. Проверенные компоненты

- Frontend: `frontend/src/app/admin/products/[id]/files/page.tsx` (`/admin/products/[id]/files`)
- Backend Controller: `src/modules/storage/storage-admin.controller.ts`
- Storage Services: `src/modules/storage/r2-storage.service.ts`, `src/modules/storage/s3-storage.service.ts`, `src/modules/storage/storage.module.ts`
- PDF Validator: `src/utils/pdf-validator.ts`
- Readiness & Purchase Guard: `src/utils/product-readiness.ts`, `src/utils/pattern-availability.ts`
- Prisma Models: `DigitalFile`, `FileVersion`, `ProductInstruction`

---

## 2. Матрица 12 проверок загрузки PDF

| # | Сценарий | Механизм в коде | Статус |
| --- | --- | --- | --- |
| 1 | Загрузка одного PDF | `POST /api/v1/admin/storage/upload-pattern` (Base64 или безопасный URL с SSRF-защитой) | **PASS** |
| 2 | Bulk upload нескольких PDF | `POST /api/v1/admin/storage/upload-patterns-bulk` (поэлементная обработка, изоляция ошибок) | **PASS** (исправлен регистр имени в TASK 50) |
| 3 | Лимиты количества и размера | До `50` файлов в партии, до `150 МБ` на партию, до `30 МБ` на 1 PDF (`MAX_PDF_SIZE_BYTES`, `MAX_BATCH_FILES`, `MAX_BATCH_TOTAL_BYTES`) | **PASS** |
| 4 | MIME type и реальное содержимое PDF | Проверка `application/pdf`, magic bytes `%PDF-`, блокировка HTML/XML/ZIP/MZ/ELF/shebang полиглотов (`validatePdfBuffer`) | **PASS** |
| 5 | Повреждённые и зашифрованные PDF | Проверка `%%EOF`, `startxref`, `xref`/`/XRef`, `/Catalog`, `/Pages`, `/Page`, строгий отказ при `/Encrypt` (`ENCRYPTED_PDF_REJECTED`) | **PASS** |
| 6 | Проверка формата A4 и PLOTTER_900 | `validatePatternFormatMatch` сверяет `MediaBox` со слотом (`A4` vs `PLOTTER_900`) | **PASS** (усилено в TASK 50: 1-стр. A4 теперь тоже отклоняется в `PLOTTER_900`) |
| 7 | Проверка MediaBox и физических размеров | Парсинг `/MediaBox [x1 y1 x2 y2]`, пересчёт `pt → mm` (`25.4 / 72`) | **PASS** (см. `TASK_50_PDF_VALIDATION_AUDIT.md` о границах программной проверки) |
| 8 | Создание `DigitalFile` и `FileVersion` | Создаётся/находится активный `DigitalFile (PATTERN)`, создаётся `FileVersion` с `sha256`, `fileSizeBytes`, `pdfPageCount`, `pdfVersion`, `isVerified: false`, обновляется `currentVersionId` | **PASS** |
| 9 | Сохранение предыдущих версий | При повторной загрузке `versionNumber` инкрементируется (`v1 → v2`), старые `FileVersion` сохраняются в истории | **PASS** |
| 10 | Отклонение невалидного файла | Невалидный файл отклоняется ДО записи в Storage и ДО создания записей в БД (`0` записей в `FileVersion` и `0` загрузок в R2) | **PASS** |
| 11 | Частичный сбой bulk upload | Ошибки валидации или сбой S3/R2 на одном файле изолированы в `results[i].status = "REJECTED"`; валидные файлы партии сохраняются корректно | **PASS** |
| 12 | Повторная загрузка того же файла | В bulk upload: при дубликате в партии → `DUPLICATE`; при наличии загруженной версии → `ALREADY_EXISTS` (требуется `allowOverwrite: true` с подтверждением). В single upload → создаётся новая версия `v(N+1)` | **PASS** |

---

## 3. Обнаруженные и исправленные локальные дефекты TASK 50

1. **Регистрозависимое сравнение имён в `uploadPatternsBulk` (Исправлено):**
   - *Проблема:* Single upload (`uploadPattern`) сравнивал каноническое имя регистронезависимо (`.toLowerCase()`), а `uploadPatternsBulk` — строго с учётом регистра (например, `...-a4.pdf` отклонялся).
   - *Риск:* Ложные отказы при пакетной загрузке 16 файлов конструктором.
   - *Исправление:* В `storage-admin.controller.ts` сравнение в `uploadPatternsBulk` приведено к `.toLowerCase()`. Добавлен регрессионный тест в `tests/task-50-upload-readiness.test.ts`.
2. **Расхождение `readiness.preparedVariants` и `completenessMatrix` с Purchase Guard (Исправлено):**
   - *Проблема:* `GET /api/v1/admin/storage/products/:productId` считал вариант «готовым» только по `fileSizeBytes >= 1024`, игнорируя `isVerified` и `isDemoOrStubFile`. После загрузки 16 неверифицированных PDF админка могла показывать `16/16 (100%)` при заблокированном Purchase Guard.
   - *Исправление:* `preparedVariants` и `completenessMatrix` теперь опираются на `checkSingleVariantFile(v).isAvailable`, сохраняя `hasFile` и добавляя `isVerified`, `isReady`, `reason`. Добавлен регрессионный тест.

---

## 4. Состояние админки `/admin/products/[id]/files` (Desktop `1440×900` и Mobile `390×844`)

Проверено в реальном браузере (read-only, без загрузки файлов и мутаций, `0` console errors, `0` JS errors):
- **Хорошо работает:**
  - Чётко видны статус `НЕТ ФАЙЛОВ (NO_FILES)`, `0 / 16` готовых вариантов, баннер Purchase Guard (`Покупка всех вариантов заблокирована на сервере`), предупреждение о неполноте комплекта ALL.
  - Отображаются все 16 вариантов (4 размера × 2 ростовки × 2 формата) с точными каноническими именами (`palto-oversayz-cholpon-...pdf`).
  - Доступны одиночная загрузка, массовая загрузка (`Bulk Upload`), вкладка `Инструкции (0)` и элементы контроля верификации.
  - Опасные действия (удаление PDF/фото/3D/чертежа, отзыв верификации, деактивация инструкции) защищены диалогом подтверждения `confirm()`.
- **Некритичные замечания (Warnings):**
  1. На `1440×900` верхняя панель вкладок товара (`PDF-выкройки`, `Фотографии`, `Инструкции`, `Чертежи`, `3D-модели`) слегка выходит за правую границу карточки; на `390×844` обрезается бейдж `"ОПУБЛИКОВАНА"` и широкие таблицы требуют горизонтального скролла внутри обёрток.
  2. Статичная подпись под KPI `"Всего вариантов в сетке: 16"` показывает `"Размеры 40–54 × Роста 158–176"` вместо фактических `42–48 × 164–176`.
  3. `CatalogService.toggleProductStatus` позволяет выставить `isActive: true` для товара без файлов (при этом реальная покупка всё равно надёжно блокируется Purchase Guard на уровне корзины и checkout).
  4. В DTO `UploadPatternSchema` / `BulkUploadItemSchema` поле `isVerified` имеет дефолт `false`, но формально допускает передачу `true` в теле запроса (рекомендуется в следующем релизе игнорировать `isVerified` при первичной загрузке и разрешать верификацию только через отдельный `PATCH .../verify`).
