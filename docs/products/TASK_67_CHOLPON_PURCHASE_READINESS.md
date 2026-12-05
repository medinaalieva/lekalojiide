# TASK 67 — Cholpon Purchase Readiness & Upload Pipeline Audit

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**Ветка:** `adilet/site-design`  
**Статус TASK 67:** **PASS WITH WARNINGS**  
**Коммерческая готовность товара «Пальто оверсайз Чолпон»:** **NOT READY FOR SALE (BLOCKED)**

---

## 1. Статус Purchase Guard и Upload Pipeline (Этап 5)

| Компонент пайплайна | Статус | Подтверждение |
|---|---|---|
| Административная загрузка (single + bulk ≤50 файлов / 150 MB, чанки ≤35 MB) | **READY** | `storage-admin.controller.ts`, `frontend/src/app/admin/products/[id]/files/page.tsx` |
| File versioning (`v1 → v2` без перезаписи истории) | **READY** | `tests/storage-admin.test.ts` (28/28 PASS) |
| PDF validation (magic bytes, `%%EOF`, запрет `/Encrypt`, полиглотов, 1-стр. A4 в `PLOTTER_900`) | **READY** | `tests/task-50-upload-readiness.test.ts` (**7/7 PASS**, свежий прогон TASK 67) |
| SHA-256 checksum при загрузке | **READY** | Автоматический расчёт и запись в `FileVersion.checksumSha256` |
| R2 private storage + `Cache-Control: private, no-store, max-age=0` | **READY (код)** / **NOT VERIFIED (Prod R2)** | `r2-storage.service.ts` (`tests/task-58`, TASK 65) |
| Принудительный `isVerified = false` после новой загрузки | **READY** | `prisma/schema.prisma` (`@default(false)`) + `storage-admin.controller.ts` (`tests/task-51` 8/8 PASS) |
| Физическая верификация `100±1 мм` | **READY (код)** / **NOT VERIFIED (файлы)** | `SCALE_TOLERANCE_EXCEEDED` при отклонении > 1 мм (`tests/task-51` 8/8 PASS) |
| Purchase Guard (single + Bundle ALL + обязательная `ProductInstruction`) | **ACTIVE / BLOCKING** | Для «Чолпон» `availableVariantsCount = 0/16`, `bundleAvailability.isAvailable = false`, `blockingReasons = ["MISSING_INSTRUCTIONS", "NO_DIGITAL_FILE"]` |
| Запрет скачивания без `PurchaseEntitlement` | **READY** | `cabinet-e2e.test.ts` (16/16 PASS, IDOR 403, rate limit 429) |

---

## 2. Итоговые показатели готовности «Чолпон»

- Найдено настоящих PDF-файлов: **0 / 17**
- Отсутствует обязательных PDF-файлов: **17 / 17** (`8` A4, `8` PLOTTER_900, `1` инструкция)
- Готовых вариантов (`isVerified=true` & `isAvailable=true`): **0 / 16**
- Инструкция по пошиву (`ProductInstruction`): **ОТСУТСТВУЕТ (`0`)**
- Техническая проверка реальных PDF: **NOT RUN (0 файлов)**
- Физическая проверка масштаба `100±1 мм`: **NOT VERIFIED**
- Статус Purchase Guard: **BLOCKED** (прямой API и UI полностью блокируют покупку как одного размера, так и Bundle ALL)

---

## 3. План действий для конструктора и администратора (после закрытия Production R2 & DB)

### Действия конструктора
1. Подготовить 16 настоящих коммерческих PDF-выкроек (8 A4 + 8 PLOTTER_900) с контрольным квадратом `100×100 мм` и каноническими именами из `TASK_67_CHOLPON_FILE_INVENTORY.md`.
2. Подготовить 1 настоящую PDF-инструкцию по пошиву (`palto-oversayz-cholpon_instruction.pdf`).
3. Провести физическую печать и замеры по протоколу `TASK_67_CHOLPON_PRINT_QA_PROTOCOL.md` (масштаб 100%, без Fit to Page, допуск `100±1 мм`) и сохранить фотоподтверждения с линейкой.

### Действия администратора (только после утверждения Production DB & R2)
1. Снять с публикации / удалить демо 3D-модель `e5ce8e80-28c9-4b01-b00d-8b7fb76caacd` (`[ДЕМО-ОБРАЗЕЦ]`).
2. Загрузить 16 PDF-выкроек через `/admin/products/eea36d83-a7b8-4466-a855-699b7455aeae/files` (Bulk Upload) — убедиться, что все 16 прошли PDF-валидацию и получили `isVerified = false`.
3. Загрузить 1 PDF-инструкцию в блок инструкций товара.
4. По данным замеров конструктора подтвердить верификацию каждого из 16 файлов с вводом реальных значений ширины/высоты контрольного квадрата (`99–101 мм`).
5. Убедиться, что прогресс-бар в админке перешёл в **`16/16 вариантов проверены (100%)`**, статус **`READY`**, а Purchase Guard открыл покупку одиночного размера (`550 KGS`) и Bundle ALL (`1 400 KGS`).
