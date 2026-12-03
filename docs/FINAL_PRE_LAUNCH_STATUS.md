# LEKALOZHIYDE — FINAL PRE-LAUNCH STATUS (PAYMENTS EXCLUDED)

> **Дата:** 2026-12-03 | **Ветка:** `adilet/site-design`  
> **Исключение:** Онлайн-оплата (Optima Bank / Freedom Pay) **намеренно не трогалась** и остаётся единственным отложенным функциональным блоком.

## Матрица статусов всех подсистем

| Подсистема | Статус | Примечание |
|---|---|---|
| Магазин, каталог, карточки, галереи, фильтры | `PASS` | Проверено E2E + живой браузер (Desktop 1440×900 & Mobile 390×844, 0 консольных ошибок, 0 горизонтального переполнения). |
| Корзина и Checkout (без оплаты) | `PASS` | Purchase Guard (`PATTERN_FILE_NOT_READY`) и создание заказа (`PENDING`) проверены. |
| Авторизация, JWT/Refresh, RBAC, IDOR, Личный кабинет | `PASS` | 31/31 auth + 16/16 cabinet E2E + HTTP RBAC `403`. |
| Единая админка (`/admin/*`) | `PASS` | Управление товарами, заказами, мерками, конструктором, Tech Pack. |
| `MeasurementProfile` (Stage 19) | `PASS` | 8/8 PASS + Stage 26 HTTP E2E. |
| 2D CAD, градация 40–54, PDF/DXF 1:1 (Stages 20–21) | `PASS` | 6/6 + 5/5 PASS. |
| Все 7 генераторов (`SKIRT`, `TROUSERS`, `BODICE`, `SLEEVE`, `DRESS`, `JACKET`, `COAT`) | `PASS` *(алгоритм)* / `BLOCKED` *(отшив)* | Все 7 проверены сквозным E2E в Stage 26; ни один ещё не имеет `PHYSICALLY_VERIFIED`. |
| XPBD 3D-примерка и Fit Diagnostics (Stage 23) | `PASS` *(цифровая физика)* | `isRealPhysics: true`, `.glb` + Strain Heatmap, 6/6 PASS; не заменяет физический отшив. |
| Tech Pack PDF, BOM и Store Bridge (Stage 24) | `PASS` | 5-стр. PDF, BOM без выдумывания цен, CSV 40–54, защита от дублей `Product`, 4/4 PASS. |
| Production Gatekeeper | `PASS` | Блокирует активную публикацию без `PHYSICALLY_VERIFIED` (`HTTP 400`). |
| Cloudflare R2 (код + защита + retry) | `PARTIAL` *(код `PASS`, prod `BLOCKED`)* | Добавлены retry (3 попытки) и запрет mock-отката в `NODE_ENV=production`; нужны боевые ключи R2. |
| Resend Email (код + шаблоны + retry) | `PARTIAL` *(код `PASS`, prod `BLOCKED`)* | `createMailService()` fail-closed в `NODE_ENV=production` без ключа; нужны `RESEND_API_KEY` и SPF/DKIM/DMARC. |
| Production Database (Neon PostgreSQL) | `BLOCKED` | Локальные проверки и план готовы; применение к production ждёт разрешения владельца и бэкапа. |
| Физическая проверка Юбки 44 (+ 6 генераторов) | `BLOCKED` *(нет `PHYSICALLY_VERIFIED`)* | Комплект печати готов (`PHYSICAL_SKIRT_44_TEST_PACKAGE.md`); требуется реальный отшив. |
| Онлайн-оплата (Freedom Pay / Optima Bank) | `BLOCKED` *(намеренно исключена)* | Модуль платежей не изменялся; единственный отложенный функциональный блок. |
