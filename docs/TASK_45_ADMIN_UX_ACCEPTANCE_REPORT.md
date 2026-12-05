# TASK 45 — ADMIN UX ACCEPTANCE REPORT
## LEKALO ZHIIDE

**Рабочая ветка:** `adilet/site-design`  
**Дата:** 2026-12-04  
**Стенд:** `http://localhost:3001` (Next.js production build) + `http://127.0.0.1:4000` (NestJS backend)  
**Разрешения:** Desktop `1440×900`, Mobile `390×844`

---

## 1. Проверка админки `/admin/products` и `/admin/homepage`

### 1.1. Безопасность, RBAC и поведение без авторизации (Browser QA + API Smoke)
- **Неавторизованный доступ к `/admin/products` и `/admin/homepage` (Desktop `1440×900` и Mobile `390×844`):**
  - Отображается корректный экран защиты RBAC (`Доступ ограничен`, кнопки `На витрину` и `Войти как администратор`), `HTTP 200`, `0` ошибок в консоли, `0` горизонтального переполнения (`1434px <= 1440px` на Desktop, `384px <= 390px` на Mobile).
- **API RBAC Smoke Tests (`http://127.0.0.1:4000`):**
  - `GET /api/v1/admin/products` без токена → **HTTP 401** (PASS).
  - `GET /api/v1/admin/products` с токеном `CUSTOMER` → **HTTP 403** (PASS).
  - `GET /api/v1/admin/products` с токеном `ADMIN` → **HTTP 200** (PASS).
  - `GET /api/v1/admin/products?classification=TEST&page=1&limit=2` с токеном `ADMIN` → **HTTP 200**, `items: 2`, `pagination: { page: 1, limit: 2, totalItems: 3, totalPages: 2 }` (PASS).
  - `GET /api/v1/admin/homepage` с токеном `ADMIN` → **HTTP 200**, возвращает `heroValidation` с реальными предупреждениями без автоматического изменения конфигурации (PASS).

### 1.2. Аудит функциональности и UI `/admin/products` и `/admin/homepage`
- **Полный список и неактивные товары:** `AdminProductsPage` использует `/api/v1/admin/products` и `/api/v1/admin/categories`; возвращаются все товары независимо от `isActive`.
- **Фильтры и пагинация:** поиск (debounce 300ms), категория, публикация (`ALL`/`ACTIVE`/`INACTIVE`), Purchase Guard (`ALL`/`READY`/`BLOCKED`), классификация (`ALL`/`REAL`/`TEST`), серверная пагинация (`Назад`, `Стр. X / Y`, `Вперёд`).
- **KPI:** 6 карточек (`Всего в БД: 4`, `Опубликовано: 4`, `Черновики: 0`, `Guard: READY: 0`, `Guard: BLOCKED: 4`, `Тестовые (E2E): 3`).
- **Purchase Guard:** отображает `READY`/`BLOCKED`, счётчик доступных вариантов (`0/16`, `0/1`) и реальные серверные коды причин (`MISSING A4`, `MISSING PLOTTER`, `MISSING INSTRUCTIONS`, `TEST STUB`, `NO COVER`, `DEMO 3D`).
- **Просмотр связанных файлов:** кнопка «Связи» открывает модальное окно (`role="dialog"`, `aria-modal="true"`) с изображениями, `DigitalFile` (SKU, формат, кол-во версий) и 3D-моделями.
- **Hero Featured Validation (`/admin/homepage`):** панель отображает 4 проверки (`Товар в БД`, `Публикация`, `URL фото`, `Доступность фото`) и список предупреждений, не изменяя сохранённую конфигурацию.

---

## 2. Найденные и исправленные UX-дефекты (TASK 45)

1. **[frontend/src/app/admin/layout.tsx](file:///Users/user/.gemini/antigravity/scratch/lekalojiide/frontend/src/app/admin/layout.tsx#L79-L85):** кнопка «Войти как администратор» на экране `Доступ ограничен` вела на `/login?redirect=/admin`, теряя конкретный подраздел (например, `/admin/products` или `/admin/homepage`). **Исправлено:** теперь передаётся текущий маршрут `/login?redirect=${encodeURIComponent(pathname || "/admin")}`.
2. **[frontend/src/app/admin/products/page.tsx](file:///Users/user/.gemini/antigravity/scratch/lekalojiide/frontend/src/app/admin/products/page.tsx#L140-L150):** модальное окно просмотра связанных `DigitalFile` и изображений (`inspectProduct`) не закрывалось клавишей `Escape`. **Исправлено:** добавлен обработчик `Escape`.

---

## 3. Актуальное состояние всех 4 товаров в БД (read-only срез)

| Товар | ID | Категория | Цена (KGS) | Активен | Фото | PDF A4 (готовые) | PDF PLOTTER_900 (готовые) | Инструкции | 3D-файл | Причины блокировки Purchase Guard | Класс |
|---|---|---|---:|---|---:|---:|---:|---:|---|---|---|
| **Пальто оверсайз «Чолпон» (Лимитированная серия)** | `eea36d83-a7b8-4466-a855-699b7455aeae` | Жакеты и пальто | 550 (ALL: 1400) | `true` | 3 (+3 техрисунка) | 0 из 8 (3 пустые оболочки `versionsCount: 0`) | 0 из 8 | 0 | ⚠️ Демо-примитив `992 B` | `MISSING_A4`, `MISSING_PLOTTER`, `MISSING_INSTRUCTIONS`, `DEMO_3D` | **REAL** |
| **Stage 26 Skirt Model 1796119460461** | `d3529913-488a-4ac1-83d9-f7f680c3c376` | Stage26 Cat 1796119460461 | 890 | `true` | 0 | 0 из 1 | 0 | 0 | Нет | `MISSING_A4`, `MISSING_PLOTTER`, `MISSING_INSTRUCTIONS`, `MISSING_COVER` | **TEST** |
| **Платье FreedomPay Тест 1795779814222** | `8b95cf94-4b1c-41c1-9ff5-456ccfaf6964` | Категория FreedomPay 1795779814222 | 550 | `true` | 0 | 0 из 1 | 0 | 0 | Нет | `MISSING_A4`, `MISSING_PLOTTER`, `MISSING_INSTRUCTIONS`, `MISSING_COVER` | **TEST** |
| **Тестовое Пальто E2E 1795777147000** | `56090931-a30c-44d4-a4ef-4c7d18534268` | Тестовая Категория E2E 1795777147000 | 550 | `true` | 0 | 0 из 1 (1 тестовая заглушка) | 0 | 0 | Нет | `TEST_STUB_ONLY`, `MISSING_A4`, `MISSING_PLOTTER`, `MISSING_INSTRUCTIONS`, `MISSING_COVER` | **TEST** |

---

## 4. Матрица проверок (PASS / FAIL)

| Проверка | Статус | Детали |
|---|---|---|
| Backend build (`npm run build`) | **PASS** | `tsc -p tsconfig.build.json`, exit code `0` |
| Backend tests (`npm test`) | **PASS** | Все 12 наборов тестов пройдены, exit code `0` (backend-код в TASK 45 не менялся) |
| Frontend TypeScript (`npm run typecheck`) | **PASS** | `tsc --noEmit`, exit code `0` |
| Next.js Production Build (`npm run build`) | **PASS** | Собраны все `34/34` маршрута, exit code `0` |
| Desktop Browser QA (`1440×900`) | **PASS** | `/admin/products`, `/admin/homepage`, `/catalog/palto-oversayz-cholpon` — `0` ошибок консоли, `0` горизонтального скролла (`1434px <= 1440px`), 3/3 фото «Чолпон» `HTTP 200` |
| Mobile Browser QA (`390×844`) | **PASS** | `/admin/products`, `/admin/homepage`, `/catalog/palto-oversayz-cholpon` — `0` ошибок консоли, `0` горизонтального скролла (`384px <= 390px`) |
| Admin API & RBAC Smoke Tests | **PASS** | `401` без токена, `403` для `CUSTOMER`, `200` для `ADMIN` (`/admin/products`, пагинация, `/admin/homepage` `heroValidation`) |
