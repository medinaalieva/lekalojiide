# TASK 30 — Physical Validation Workflow Report (LEKALO ZHIIDE)

> **Дата:** 2026-12-03 | **Ветка:** `adilet/site-design`  
> **Статус генератора SKIRT (размер 44):** **`ALGORITHMIC_VERIFIED`** *(реальный физический отшив ещё не проведён; тестовые записи очищены после прогона).*

---

## 1. Реализованные изменения
1. **Сервис процесса физической валидации** (`src/modules/constructor/validation/physical-validation.service.ts`):
   - Структура `PhysicalValidationRecord` с полями: `generatorType`, `size`, `patternVersion`, `testDate`, `tester`, `fabric`, `measurements` (расчётное vs фактическое + отклонение + допуск + `passed`), `tolerances`, `result` (`PENDING`/`PASS`/`FAIL`), `status`, `comments`, `evidencePhotos` (`SCALE_SQUARE`, `FRONT`, `SIDE`, `BACK`, `DETAIL`, `OTHER`), `pdfPatternReference` (`fileName`, `sha256`, `url`).
   - Статусы: `ALGORITHMIC_VERIFIED` → `PHYSICAL_TEST_PENDING` → `PHYSICAL_TEST_FAILED` / `PHYSICALLY_VERIFIED`.
   - **Жёсткая защита от поддельного или неполного утверждения (`validateEvidenceForPhysicallyVerified`):**
     - Блокирует служебные/автоматические имена тестировщика (`auto`, `bot`, `system`, `test`, `ai`, `agent`, `ci`, `script`).
     - Требует реальную ткань макета, заключение технолога (≥ 10 символов) и валидную 64-hex `SHA-256` контрольную сумму PDF-выкройки.
     - Требует минимум 4 физических промера (обязательно с замером контрольного квадрата `100×100 мм`), и **каждый промер** должен укладываться в допуск `|actualMm - expectedMm| <= toleranceMm`.
     - Требует 4 обязательные фотографии (`SCALE_SQUARE`, `FRONT`, `SIDE`, `BACK`) с безопасными URL (`https://`, `/uploads/`, `/images/`, `/models/`; блокирует `javascript:`, `data:`).
   - При валидном переходе в `PHYSICALLY_VERIFIED` синхронизирует протокол с `TechPackService` и `Production Gatekeeper` через `ConstructorAuditLog` (без изменения production БД).
2. **RBAC-защищённый HTTP API** (`src/modules/constructor/constructor.controller.ts`, `constructor.dto.ts`):
   - `GET /api/v1/constructor/projects/:id/physical-validations` — история испытаний и текущий статус (под `this.checkAccess(req)`).
   - `POST /api/v1/constructor/projects/:id/physical-validations` — регистрация испытания с Zod-валидацией (`SubmitPhysicalValidationSchema`) и антифрод-проверками.
3. **Административный интерфейс просмотра** (`frontend/src/components/constructor/TechPackAndPublishPanel.tsx`):
   - В существующей вкладке **«Tech Pack → Статусы и Отшив»** добавлен блок **«Протоколы физических испытаний»** с отображением статуса (`ALGORITHMIC_VERIFIED` / `PHYSICAL_TEST_PENDING` / `PHYSICAL_TEST_FAILED` / `PHYSICALLY_VERIFIED`), технолога, ткани, количества фото и выводов.

---

## 2. Результаты тестов и сборок
- Backend `npm run build` (`tsc -p tsconfig.build.json`) — **exit 0 (`PASS`)**
- Frontend `npx tsc --noEmit` — **exit 0 (`PASS`)**
- `tests/task-30-physical-validation-workflow.test.ts` — **3/3 `PASS` (exit 0)**:
  1. Начальный статус `ALGORITHMIC_VERIFIED` и переход в `PHYSICAL_TEST_PENDING`.
  2. Блокировка `PHYSICALLY_VERIFIED` при `tester="auto"`, неполных фото (без `BACK`), XSS URL (`javascript:alert(1)`) и превышении допуска квадрата (`102.0 мм` vs `100 ± 0.5 мм`).
  3. Запись `PHYSICAL_TEST_FAILED` при нарушении допуска, успешный переход в `PHYSICALLY_VERIFIED` при полном комплекте доказательств и синхронизация с `TechPackService`.

---

## 3. Найденные проблемы и оставшиеся действия владельца
- **Программных проблем не осталось:** все проверки доказательств, допусков, URL-безопасности и RBAC работают.
- **Оставшиеся действия владельца / технолога:**
  1. Распечатать `task29_skirt_44_tiled_a4.pdf` в масштабе 1:1 и провести реальный отшив макета юбки размера 44 по `TASK_29_SKIRT_44_PHYSICAL_VALIDATION.md`.
  2. Сделать 4 обязательных фото (`SCALE_SQUARE`, `FRONT`, `SIDE`, `BACK`) и снять контрольные замеры.
  3. Загрузить фото через админку и внести реальный протокол через `/admin/constructor/[id]` → **«Tech Pack → Статусы и Отшив»** для перевода `SKIRT` (44) в `PHYSICALLY_VERIFIED`.
