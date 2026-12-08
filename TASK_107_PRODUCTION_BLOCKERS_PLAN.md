# TASK 107 — PRODUCTION BLOCKERS RECONCILIATION PLAN (LEKALO ZHIIDE)

**Дата:** 2026-12-08  
**Основание:** TASK 106 (`NO-GO` для `adilet/site-design` commit `217a99b`)  
**Политика оплаты:** **FreedomPay не подключается.** Онлайн-оплата — **только Optima Bank** после получения официальной API-документации и Sandbox.  
**Режим:** строго планирование (без изменений Production, БД, секретов, кода и платёжных настроек).

---

## 1. Какие из блокеров B1–B4 можно закрыть БЕЗ доступа к аккаунту владелицы

| Блокер | Можно закрыть без владелицы? | Фактический статус |
|---|---|---|
| **B1** — Тестовая БД Preview (`preview-db`) + проверка PITR + тест миграций | **НЕТ** *(инфра-часть за владелицей)* | Создание ветки в Neon и прописывание `DATABASE_URL`/`DIRECT_URL`/`JWT_SECRET` в Vercel `Preview` требуют прав владелицы. После этого тест миграций и проверку целостности выполнит Antigravity. |
| **B2** — Cloudflare R2 в Vercel `Production` | **Код готов; Vercel/R2 — НЕТ** | Код полностью унифицирован в TASK 94 (`7b8f2d2`). Подтверждение/ввод 7 R2-переменных (без `-dev`) в Vercel `Production` требует доступа владелицы. |
| **B3** — Онлайн-оплата (только **Optima Bank**, без FreedomPay) | **ДА — для режима витрины (после согласования)**; **НЕТ — для живой оплаты Optima** | Живая оплата Optima ждёт официальную API-документацию и Sandbox. Если нужно обновить витрину в Production раньше — Antigravity может самостоятельно реализовать в коде безопасный fail-closed режим витрины без оплаты (см. п. 4). |
| **B4** — Visual + Admin QA на Preview с БД | **НЕТ** *(ждёт B1)* | Выполняется Antigravity самостоятельно сразу после подключения `preview-db` к Vercel `Preview`. |

---

## 2. Безопасная последовательность работ для Preview

1. **Владелица:** создаёт в Neon ветку **`preview-db`** от `main` + фиксирует тариф и глубину PITR (Production не затрагивается).
2. **Владелица:** добавляет в Vercel (`medinaalievait-1908/lekalojiide` → Settings → Environment Variables) **ТОЛЬКО для `Preview`** (`DATABASE_URL`, `DIRECT_URL` от `preview-db` + `JWT_SECRET` ≥ 32 символов) и нажимает **Redeploy** для Preview `217a99b`.
3. **Antigravity:** проверяет `GET /health/ready` (`200 OK`, `database: connected`), прогоняет `prisma migrate status` и `prisma migrate deploy` (11 миграций, включая #8 `20261128120000_stages_6_to_15_homepage_and_cad_constructor`) **только на `preview-db`** и проверяет целостность таблиц/связей.
4. **Antigravity:** проводит полный Preview QA по Shareable Link — вход/выход `/admin`, защита `/admin`, главная, каталог, карточки, 3D-модели, мобильная версия, корзина/чекаут.

---

## 3. Состояние конфигурации Cloudflare R2 (без раскрытия секретов)

- **Код (`src/config/r2.config.ts`, `storage.module.ts`, TASK 94):** готов и протестирован (`7/7`). Канонические имена (`R2_PATTERN_BUCKET`, `R2_IMAGES_BUCKET`, `R2_PUBLIC_IMAGES_URL`) имеют приоритет над совместимыми алиасами (`R2_BUCKET_PATTERNS`, `R2_BUCKET_IMAGES`, `R2_PUBLIC_IMAGES_BASE_URL`).
- **Preview (`217a99b`):** R2 не подключён (`storageDriver: "mock"`, `r2Configured: false`) — благодаря фиксу `217a99b` Preview работает стабильно без R2-ключей.
- **Production (`medinaalievait-1908/lekalojiide`):** статус 7 обязательных переменных (`STORAGE_DRIVER=r2`, `R2_ENDPOINT`/`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PATTERN_BUCKET`, `R2_IMAGES_BUCKET`, `R2_PUBLIC_IMAGES_URL`) остаётся **`UNVERIFIED`**. Без них (или с бакетами `-dev`) Backend в реальном Production гарантированно упадёт на старте (`fail-closed`).

---

## 4. Поддерживает ли текущий код безопасный запуск витрины без онлайн-оплаты?

- **Ответ: НЕТ.**
- В текущем коде (`src/modules/payments/payments.module.ts` + `optima-bank.gateway.ts`):
  - если `PAYMENT_GATEWAY` не задан или `MOCK` → в Production контейнер **падает на старте** (`PAYMENT_GATEWAY_UNCONFIGURED_IN_PRODUCTION` / `PAYMENT_MOCK_FORBIDDEN_IN_PRODUCTION`);
  - если `PAYMENT_GATEWAY=OPTIMA_BANK` → `optimaGw.validateStartupConfig()` **безусловно роняет старт** с `OPTIMA_BANK_OFFICIAL_API_SPEC_PENDING` до получения официальной спецификации и Sandbox Optima Bank.
- **Как решить безопасно (НЕ отключая fail-closed защиту оплаты):**
  - Если владелица хочет обновить дизайн/каталог/3D/админку на Production **до** получения Optima API, можно в отдельной задаче добавить явный режим **`PAYMENT_GATEWAY=DISABLED` (режим витрины)**:
    - Backend запускается (работают каталог, авторизация, админка, 3D, R2);
    - `initiatePayment`, webhook-и и `simulatePayment` остаются **строго fail-closed** (возвращают `503 PAYMENTS_TEMPORARILY_UNAVAILABLE` — нулевой риск фиктивных оплат или бесплатной выдачи платных PDF);
    - на странице оформления заказа показывается честное сообщение «Онлайн-оплата Optima Bank в процессе подключения»;
    - добавляются отдельные тесты на запрет любых оплат в режиме `DISABLED` и сохранение fail-closed при пустом/mock `PAYMENT_GATEWAY`.
  - Если же Production не должен обновляться до запуска реальной оплаты Optima — режим `DISABLED` не нужен, и B3 ждёт официальную API-документацию + Sandbox Optima Bank.

---

## 5. Разделение действий: Владелица vs Antigravity

### Остаётся за владелицей (Мединой)
1. **Для Preview и проверки миграций (B1):** создать в Neon ветку `preview-db` от `main`, сообщить тариф/глубину PITR, прописать `DATABASE_URL`, `DIRECT_URL` (от `preview-db`) и `JWT_SECRET` **только для `Preview`** в Vercel, нажать **Redeploy**.
2. **Для Production R2 (B2):** проверить/добавить в Vercel `Production` 7 переменных R2 (без `-dev`) + `DIRECT_URL`.
3. **Решение по B3 (оплата):** выбрать вариант — **(а)** обновляем Production в режиме витрины (`PAYMENT_GATEWAY=DISABLED`) до получения Optima API, либо **(б)** ждём официальную API-документацию и Sandbox Optima Bank.

### Что Antigravity выполнит самостоятельно
- **Уже сейчас (без доступов, после выбора варианта по B3):** если выбран вариант **(а)** — реализовать и протестировать fail-closed режим витрины `PAYMENT_GATEWAY=DISABLED` (без ослабления защиты).
- **Сразу после п. 1 владелицы (B1 + B4):** проверить `/health/ready`, выполнить `prisma migrate status` и `prisma migrate deploy` на `preview-db`, проверить таблицы/связи и провести полный Visual + Admin QA на Preview.
- **После получения API-документации и Sandbox Optima Bank:** реализовать реальную интеграцию `OptimaBankGateway` и прогнать Sandbox E2E.

---

## 6. Короткий список только действительно необходимых действий (по порядку)

1. **[Владелица]** Создать ветку `preview-db` в Neon от `main`, сообщить тариф/PITR, подключить `DATABASE_URL` + `DIRECT_URL` + `JWT_SECRET` **только в Vercel `Preview`** и сделать **Redeploy**.
2. **[Владелица]** Принять решение по B3: запускать Production как витрину до Optima API (`PAYMENT_GATEWAY=DISABLED`) или ждать документацию/Sandbox Optima Bank.
3. **[Antigravity]** Прогнать 11 миграций на `preview-db` + выполнить полный Visual и Admin QA на Preview (и при выборе витрины — реализовать `PAYMENT_GATEWAY=DISABLED` с тестами).
4. **[Владелица]** Перед будущим Production-окном подтвердить 7 Production R2-переменных (без `-dev`) и `DIRECT_URL` в Vercel `Production`.
