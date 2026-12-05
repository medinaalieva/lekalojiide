# TASK 67 — Cholpon Product Digital Files Inventory

**Проект:** LEKALO ZHIIDE  
**Дата аудита:** 2026-12-05  
**Ветка:** `adilet/site-design`  
**Режим:** Строго READ-ONLY аудит (записи в БД не изменялись, фиктивные PDF не создавались, загрузка в R2 не выполнялась).

---

## 1. Карточка товара

| Параметр | Фактическое значение |
|---|---|
| **Product ID** | `eea36d83-a7b8-4466-a855-699b7455aeae` |
| **Slug** | `palto-oversayz-cholpon` |
| **Название** | Пальто оверсайз «Чолпон» (Лимитированная серия) |
| **Категория** | `zhakety-verkhnyaya-odezhda` (Жакеты и пальто) |
| **Цена (1 размер / Bundle ALL)** | `550 KGS` / `1 400 KGS` (`hasBundleOption: true`) |
| **Размерная сетка (16 вариантов)** | Размеры `42, 44, 46, 48` × ростовки `164-170, 170-176` × форматы `A4, PLOTTER_900` |
| **Обложка / фото (`ProductImage`)** | `3` изображения |
| **Инструкция (`ProductInstruction`)** | **0** *(отсутствует)* |
| **Демо 3D-модель (`ProductModel3D`)** | `1` (`e5ce8e80-28c9-4b01-b00d-8b7fb76caacd` — `[ДЕМО-ОБРАЗЕЦ]`, `isDemo: true`, `isPublished: true` — **подлежит снятию с публикации до старта продаж**) |
| **`readinessStatus`** | `NO_FILES` |
| **Найдено настоящих PDF (локально + БД)** | **0 / 17** (`0/8` A4, `0/8` PLOTTER_900, `0/1` Instruction) |
| **Отсутствует обязательных PDF** | **17 / 17** |

---

## 2. Матрица готовности комплекта (8 пар размер×ростовка = 16 вариантов + 1 инструкция)

| Variant (Размер / Ростовка) | A4 | PLOTTER_900 | Instruction | Verified |
|---|---|---|---|---|
| `42 / 164-170` | `MISSING` *(0 FileVersions; 3 пустых legacy shell DigitalFile)* | `MISSING` *(0 файлов)* | `MISSING` | `NOT VERIFIED` (`false`) |
| `42 / 170-176` | `MISSING` *(0 файлов)* | `MISSING` *(0 файлов)* | `MISSING` | `NOT VERIFIED` (`false`) |
| `44 / 164-170` | `MISSING` *(0 файлов)* | `MISSING` *(0 файлов)* | `MISSING` | `NOT VERIFIED` (`false`) |
| `44 / 170-176` | `MISSING` *(0 файлов)* | `MISSING` *(0 файлов)* | `MISSING` | `NOT VERIFIED` (`false`) |
| `46 / 164-170` | `MISSING` *(0 файлов)* | `MISSING` *(0 файлов)* | `MISSING` | `NOT VERIFIED` (`false`) |
| `46 / 170-176` | `MISSING` *(0 файлов)* | `MISSING` *(0 файлов)* | `MISSING` | `NOT VERIFIED` (`false`) |
| `48 / 164-170` | `MISSING` *(0 файлов)* | `MISSING` *(0 файлов)* | `MISSING` | `NOT VERIFIED` (`false`) |
| `48 / 170-176` | `MISSING` *(0 файлов)* | `MISSING` *(0 файлов)* | `MISSING` | `NOT VERIFIED` (`false`) |

---

## 3. Детальный реестр всех 16 `ProductVariant` и канонических имён файлов

| # | Variant ID | SKU | Каноническое имя PDF для Bulk Upload | `FileVersion` | `isVerified` | Purchase Guard |
|---:|---|---|---|---:|---|---|
| 1 | `6a400ade-75ce-4bd5-a738-7832b39bb161` | `CHOLPON-42-164-170-A4` | `palto-oversayz-cholpon_42_164-170_A4.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 2 | `73afa2b1-252f-4e4f-b6c4-cb99dae43a06` | `CHOLPON-42-164-170-PLOTTER_900` | `palto-oversayz-cholpon_42_164-170_PLOTTER_900.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 3 | `823a2401-88a4-4214-ba52-ceee1e80b4db` | `CHOLPON-42-170-176-A4` | `palto-oversayz-cholpon_42_170-176_A4.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 4 | `566d87c5-129a-4994-b715-af58fe0a8fd6` | `CHOLPON-42-170-176-PLOTTER_900` | `palto-oversayz-cholpon_42_170-176_PLOTTER_900.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 5 | `970de213-0c80-48ed-8cc3-e5baeb928504` | `CHOLPON-44-164-170-A4` | `palto-oversayz-cholpon_44_164-170_A4.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 6 | `ed390bb9-3ea5-4229-a894-412e19717407` | `CHOLPON-44-164-170-PLOTTER_900` | `palto-oversayz-cholpon_44_164-170_PLOTTER_900.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 7 | `da3a65c7-754d-485e-8751-965a6036e9d9` | `CHOLPON-44-170-176-A4` | `palto-oversayz-cholpon_44_170-176_A4.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 8 | `91bbc17b-2336-4617-b4e2-faf344f9e717` | `CHOLPON-44-170-176-PLOTTER_900` | `palto-oversayz-cholpon_44_170-176_PLOTTER_900.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 9 | `1e97b882-e789-4d30-93d4-6e8e49d4ea24` | `CHOLPON-46-164-170-A4` | `palto-oversayz-cholpon_46_164-170_A4.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 10 | `5cb5c37a-4e09-4aca-b444-30c5cda55a09` | `CHOLPON-46-164-170-PLOTTER_900` | `palto-oversayz-cholpon_46_164-170_PLOTTER_900.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 11 | `e7f0e1dd-af85-4b36-8a01-ed65d4e02cf0` | `CHOLPON-46-170-176-A4` | `palto-oversayz-cholpon_46_170-176_A4.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 12 | `765ce9a0-50d7-4cf3-a421-69192588a92f` | `CHOLPON-46-170-176-PLOTTER_900` | `palto-oversayz-cholpon_46_170-176_PLOTTER_900.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 13 | `c747f894-433e-4878-bd13-78c7be1972cf` | `CHOLPON-48-164-170-A4` | `palto-oversayz-cholpon_48_164-170_A4.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 14 | `474cf174-e1a6-4e46-a377-38fe48d9c34f` | `CHOLPON-48-164-170-PLOTTER_900` | `palto-oversayz-cholpon_48_164-170_PLOTTER_900.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 15 | `99488f60-a1e9-4f94-99aa-088b97e8eb29` | `CHOLPON-48-170-176-A4` | `palto-oversayz-cholpon_48_170-176_A4.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 16 | `9cd16c3d-b16a-4f22-9350-7f9df7462930` | `CHOLPON-48-170-176-PLOTTER_900` | `palto-oversayz-cholpon_48_170-176_PLOTTER_900.pdf` | 0 | `false` | `BLOCKED (MISSING_INSTRUCTIONS)` |
| 17 | `ProductInstruction` | `INSTRUCTION` | `palto-oversayz-cholpon_instruction.pdf` | 0 | `N/A` | **ОБЯЗАТЕЛЬНА** (`MISSING_INSTRUCTIONS`) |

---

## 4. Результаты технической проверки PDF (Этап 3)

- Сканирование репозитория на наличие реальных `*cholpon*.pdf`: **0 файлов**.
- Техническая проверка реальных PDF-выкроек (magic bytes `%PDF-`, целостность `%%EOF`, отсутствие `/Encrypt`, соответствие размеров страниц `A4` vs `PLOTTER_900`, наличие контрольного квадрата `100×100 мм`): **НЕ ПРОВОДИЛАСЬ (0 реальных PDF предоставлено)**. Автоматический серверный валидатор `src/utils/pdf-validator.ts` готов и подтверждён тестами (`tests/task-50-upload-readiness.test.ts`, 7/7 PASS).
