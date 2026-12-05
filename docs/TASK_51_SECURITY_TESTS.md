# TASK 51 — SECURITY & REGRESSION TESTS REPORT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Новый тест-сьют:** `tests/task-51-purchase-guard.test.ts`

---

## 1. Проверка 8 обязательных сценариев безопасности (реальная локальная PostgreSQL)

Все 8 сценариев выполнены на реальной локальной PostgreSQL (`localhost:5432`) с изолированными синтетическими тестовыми данными (с полным удалением синтетических записей в `finally`; реальные данные «Чолпон» не изменялись):

| Сценарий | Ожидаемое поведение | Фактический результат | Статус |
| --- | --- | --- | --- |
| 1 & 7. Покупка ALL при 16/16 проверенных выкроек, но без инструкции | Блокировка (`MISSING_INSTRUCTIONS`) | `BadRequestError("MISSING_INSTRUCTIONS")` | **PASS** |
| 2. Покупка 1 варианта без инструкции | Блокировка (`MISSING_INSTRUCTIONS`) | `BadRequestError("MISSING_INSTRUCTIONS")` | **PASS** |
| 3. Инструкция есть, но отсутствует версия / `FileVersion` | Блокировка (`INSTRUCTION_NO_VERSION`) | `isAvailable: false`, `reason: "INSTRUCTION_NO_VERSION"` | **PASS** |
| 4. Инструкция есть, но файл demo/stub (`400 байт` / `demo`) | Блокировка ALL и одиночной покупки (`MISSING_INSTRUCTIONS`) | Обе попытки отклонены с `MISSING_INSTRUCTIONS` | **PASS** |
| 5. 15/16 вариантов готовы + валидная инструкция | Блокировка ALL (`PATTERN_FILE_NOT_READY`) | Отклонено с `PATTERN_FILE_NOT_READY` | **PASS** |
| 6. 16/16 загружены, 1 файл не верифицирован (`isVerified=false`) | Блокировка ALL и этого варианта (`PATTERN_FILE_NOT_READY`) | Обе попытки отклонены с `PATTERN_FILE_NOT_READY` | **PASS** |
| 8. Все 17 файлов валидны (16/16 проверены + валидная инструкция, изолированный тест) | Проходит Purchase Guard (ALL 1400 KGS + одиночный 550 KGS + checkout) | Корзина и checkout прошли успешно | **PASS** |
| Доп. Физическая проверка с квадратом `98×100 мм` (> ±1 мм) | Отказ (`SCALE_TOLERANCE_EXCEEDED`) | Отклонено с `SCALE_TOLERANCE_EXCEEDED` | **PASS** |

---

## 2. Прямые HTTP API-проверки на живом локальном сервере (`127.0.0.1:4000`, товар «Чолпон»)

- `POST /api/v1/cart/items` с `{ productId: "eea36d83-a7b8-4466-a855-699b7455aeae", isFullBundle: true, price: 1 }`:
  - **Результат:** `HTTP 400 Bad Request`, `code: "MISSING_INSTRUCTIONS"`, `message: "Отсутствует инструкция по пошиву (PDF). Покупка временно заблокирована."` → **PASS**.
- `POST /api/v1/cart/items` с `{ variantId: "6a400ade-75ce-4bd5-a738-7832b39bb161" }`:
  - **Результат:** `HTTP 400 Bad Request`, `code: "MISSING_INSTRUCTIONS"` → **PASS**.
- `GET /api/v1/admin/storage/products/eea36d83-a7b8-4466-a855-699b7455aeae`:
  - **Результат:** `HTTP 200`, `a4Summary: 0/8`, `plotterSummary: 0/8`, `instructionStatus.isAvailable: false`, `blockingReasons: [MISSING_INSTRUCTIONS, NO_DIGITAL_FILE]`, `isReadyForSale: false` → **PASS**.

---

## 3. Полная матрица запусков тестов (реальные vs моки)

| Тест / Команда | Реальная БД / Моки | Результат |
| --- | --- | --- |
| `npx prisma validate` | Локальная схема Prisma | **PASS** |
| Backend `npm run build` | Локальный workspace | **PASS** |
| `tests/task-51-purchase-guard.test.ts` | Реальная локальная PostgreSQL (сценарии 1,2,4,5,6,7,8) + `MockStorageService` (тест tolerance) | **PASS** (`8/8`) |
| `tests/bundle-all-e2e.test.ts` | Реальная локальная PostgreSQL + `MockStorageService` + mock payment | **PASS** (`11/11`) |
| `tests/purchase-availability.test.ts` | Реальная локальная PostgreSQL (HTTP `app.inject`) | **PASS** (`10/10`) |
| `tests/task-50-upload-readiness.test.ts` | Unit + `MockStorageService` + mock Prisma | **PASS** (`7/7`) |
| `tests/storage-admin.test.ts` | Unit + `MockStorageService` | **PASS** (`28/28`) |
| `npm test` (все 12 базовых backend-сьютов) | Реальная локальная PostgreSQL (`*-e2e`) + unit-моки | **PASS** (exit code `0`) |
| `cd frontend && npm run typecheck && npm run build` | Локальный workspace | **PASS** (`34/34` маршрута) |
| Desktop QA `1440×900` & Mobile QA `390×844` | Живой локальный браузер (`localhost:3001` + `localhost:4000`) | **PASS** (`0` ошибок, `0` overflow) |
| Production DB / FreedomPay Production / Cloudflare R2 Production | Production | **NOT TESTED** (запрещено правилами TASK 51) |
