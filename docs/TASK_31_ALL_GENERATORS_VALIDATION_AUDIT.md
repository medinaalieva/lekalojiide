# TASK 31 — All Generators Validation Integration Audit (LEKALO ZHIIDE)

> **Дата аудита:** 2026-12-03 | **Ветка:** `adilet/site-design`  
> **Статус всех 7 генераторов:** **`ALGORITHMIC_VERIFIED`** *(ни один генератор не объявлен `PHYSICALLY_VERIFIED` без реального пошива).*

---

## 1. Результаты аудита по каждому из 7 генераторов

| # | Генератор | Регистрация (`Registry` & `PVService`) | Начальный статус | `PENDING` & `FAILED` + отклонения | Блокировка неполного `PHYSICALLY_VERIFIED` | Связь с `TechPackService` & `Gatekeeper` | История испытаний | Итог интеграции |
|---|---|---|---|---|---|---|---|---|
| 1 | **SKIRT** | `PASS` | `ALGORITHMIC_VERIFIED` | `PASS` | `PASS` | `PASS` | `PASS` | **`PASS`** |
| 2 | **TROUSERS** | `PASS` | `ALGORITHMIC_VERIFIED` | `PASS` | `PASS` | `PASS` | `PASS` | **`PASS`** |
| 3 | **BODICE** | `PASS` | `ALGORITHMIC_VERIFIED` | `PASS` | `PASS` | `PASS` | `PASS` | **`PASS`** |
| 4 | **SLEEVE** | `PASS` | `ALGORITHMIC_VERIFIED` | `PASS` | `PASS` | `PASS` | `PASS` | **`PASS`** |
| 5 | **DRESS** | `PASS` | `ALGORITHMIC_VERIFIED` | `PASS` | `PASS` | `PASS` | `PASS` | **`PASS`** |
| 6 | **JACKET** | `PASS` | `ALGORITHMIC_VERIFIED` | `PASS` | `PASS` | `PASS` | `PASS` | **`PASS`** |
| 7 | **COAT** | `PASS` | `ALGORITHMIC_VERIFIED` | `PASS` | `PASS` | `PASS` | `PASS` | **`PASS`** |

---

## 2. Найденная проблема и исправление
- **Проблема:** `PhysicalValidationService` и `SubmitPhysicalValidationSchema` принимали `generatorType` как произвольную строку без строгой проверки по реестру 7 генераторов (опечатка вида `"PANTS"` могла пройти валидацию).
- **Исправление:**
  - В `src/modules/constructor/validation/physical-validation.service.ts` добавлен явный список `SUPPORTED_VALIDATION_GENERATORS = ["SKIRT", "TROUSERS", "BODICE", "SLEEVE", "DRESS", "JACKET", "COAT"]` и строгая проверка `generatorType` в `submitValidation()`.
  - В `src/modules/constructor/constructor.dto.ts` поле `generatorType` в `SubmitPhysicalValidationSchema` переведено на строгий `z.enum(["SKIRT", "TROUSERS", "BODICE", "SLEEVE", "DRESS", "JACKET", "COAT"])`.

---

## 3. RBAC, сборки и результаты тестов
- **Backend Build:** `npm run build` (`tsc -p tsconfig.build.json`) — **exit 0 (`PASS`)**
- **Тестовый набор:** `tests/task-31-all-generators-validation-audit.test.ts` — **9/9 `PASS` (exit 0)**:
  - Проверка регистрации всех 7 генераторов в `GarmentGeneratorRegistry` и `PhysicalValidationService`.
  - Сквозной аудит каждого из 7 генераторов (`SKIRT`..`COAT`): начальный статус `ALGORITHMIC_VERIFIED`, отклонение невалидного `generatorType`, сохранение `size` и `patternVersion` в `PHYSICAL_TEST_PENDING`, расчёт отклонений/допусков, блокировка `PHYSICALLY_VERIFIED` без полных доказательств, сохранение `PHYSICAL_TEST_FAILED`, история испытаний, связь с `TechPackService` и блокировка `PRODUCTION_APPROVED` в Gatekeeper.
  - **RBAC HTTP проверка:** `GET /physical-validations` без токена → **401**, `GET` и `POST /physical-validations` от `CUSTOMER` → **403 Forbidden**.

---

## 4. Оставшиеся ограничения
- Программная интеграция Physical Validation Workflow со всеми 7 генераторами полностью готова (`PASS`), но **физический статус всех 7 генераторов остаётся `ALGORITHMIC_VERIFIED`** до реального отшива макетов (первый кандидат — `SKIRT`, размер 44).
- Все тестовые записи очищены после прогона; изменения оставлены в локальной ветке `adilet/site-design` без `commit`, `push`, `merge`, `deploy` и production-миграций.
