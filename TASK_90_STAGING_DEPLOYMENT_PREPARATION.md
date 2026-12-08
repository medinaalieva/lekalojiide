# TASK 90 — STAGING DEPLOYMENT PREPARATION (LEKALO ZHIIDE)

**Проект:** LEKALO ZHIIDE (`https://github.com/medinaalieva/lekalojiide`)  
**Целевая ветка Staging:** `adilet/site-design`  
**Проверенный коммит:** `4354ef772dd87f9840569e025bccf2dd5e0f2336` *(текущий `origin/adilet/site-design`: `c5c054857a358bcc4be65d45f4768eb2b38120b5`; `origin/main` не тронут: `11856e2f6f5c09e1019bb8bea7bc68672e4a0e87`)*  
**Дата:** 2026-12-07  
**Режим:** только подготовка (без запуска deploy, без изменений Production, без реальных платежей; Optima Bank остаётся в fail-closed режиме)

---

## 1. Подтверждение коммита на GitHub и статуса Preview

- `GET /repos/medinaalieva/lekalojiide/commits/4354ef772dd87f9840569e025bccf2dd5e0f2336` → **`HTTP 200`** (коммит подтверждён на GitHub).
- Статус Vercel на коммите `4354ef77`: **`success`** (`Deployment has completed`, проект `medinaalievait-1908/lekalojiide`).
- **Критическое правило изоляции:** до начала тестирования Preview/Staging необходимо убедиться, что в Vercel для окружения **`Preview`** заданы **отдельные** `DATABASE_URL` и R2-бакеты (не Production!).

---

## 2. Конфигурация Staging для Backend и Frontend (без секретов)

### Backend (Vercel Container Service `backend` / `Dockerfile` + `docker-entrypoint.sh`)
| Группа | Переменные | Статус (по `.env` vs `.env.staging.example`) |
|---|---|---|
| Базовые и CORS | `NODE_ENV=production`, `PORT=4000`, `APP_URL`, `FRONTEND_URL`, `ALLOWED_ORIGINS` | `APP_URL`, `FRONTEND_URL` — **нужно задать под Staging URL** |
| База данных | `DATABASE_URL` (**отдельная Staging PostgreSQL**), `RUN_MIGRATIONS=false`, `RUN_SEED=false` | **Нужно создать отдельную Staging PostgreSQL** |
| Авторизация | `JWT_SECRET` (отдельный для Staging), `JWT_EXPIRES_IN`, `REFRESH_TOKEN_TTL_DAYS`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=lax` | `REFRESH_TOKEN_TTL_DAYS`, `COOKIE_SECURE`, `COOKIE_SAME_SITE` — **нужно задать** |
| Cloudflare R2 (fail-closed) | `STORAGE_DRIVER=r2`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT`, `R2_BUCKET_PATTERNS` (**приватный**), `R2_BUCKET_IMAGES` (**публичный**), `R2_PUBLIC_IMAGES_URL` | `R2_BUCKET_PATTERNS`, `R2_BUCKET_IMAGES` — **создать отдельные Staging-бакеты и задать** |
| Почта (Resend) | `RESEND_API_KEY`, `MAIL_FROM`, `ADMIN_ALERT_EMAIL` | **Отсутствуют** — нужны Staging-значения |
| Платежи | `PAYMENT_GATEWAY=freedompay`, `FREEDOM_PAY_TEST_MODE=true`, `FREEDOM_PAY_API_URL`, `FREEDOM_PAY_MERCHANT_ID`, `FREEDOM_PAY_SECRET_KEY` | `FREEDOM_PAY_MERCHANT_ID`, `FREEDOM_PAY_SECRET_KEY` — **нужны Sandbox-ключи** *(Optima Bank остаётся fail-closed до документации и Sandbox)* |

### Frontend (Vercel Next.js Service `frontend` / `vercel.json`)
- `INTERNAL_API_URL` — автоматически пробрасывается через `vercel.json` service binding на `backend`.
- `NEXT_PUBLIC_SITE_URL` — Staging HTTPS URL (**нужно задать**).
- `NEXT_PUBLIC_API_URL` — Staging API URL (или через rewrite `/api/v1/*`).

---

## 3. Подключение отдельной Staging PostgreSQL и R2

- **Staging PostgreSQL:** создать отдельную базу/проект (например, отдельный Neon-проект `lekalo-zhiide-staging`, без клонирования Production-данных).
- **Staging Cloudflare R2:** создать 2 отдельных бакета:
  1. `lekalo-patterns-staging` — **приватный** (`Public Access = OFF`, доступ только через presigned URL с `Cache-Control: private, no-store, max-age=0`).
  2. `lekalo-images-staging` — **публичный** (для обложек и фото карточек товаров).
  3. Выдать отдельный R2 API Token с правами **только** на эти 2 Staging-бакета.

---

## 4. Безопасная последовательность применения миграций (ТОЛЬКО Staging)

Выполняется **исключительно** после проверки, что `DATABASE_URL` указывает на новую пустую Staging БД (никогда на Production):

1. Проверить хост `DATABASE_URL` (убедиться, что это новый Staging host).
2. `npx prisma validate`
3. `npx prisma migrate deploy` *(применит все 11 канонических миграций от `0_init` до `20261204185800_task_57_reconcile_is_verified_default`)*
4. `npx prisma migrate status` *(должно быть `Database schema is up to date!`)*
5. `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code` *(exit code `0`)*
6. Выполнить контрольный дамп и восстановление (`pg_dump` → `pg_restore --exit-on-error` во временную БД Staging).

---

## 5. План сквозной проверки всего сайта на Staging (QA)

| Раздел | Что проверяем на Staging | Критерий PASS |
|---|---|---|
| **Health & Security** | `GET /health`, `GET /health/ready`, HTTP-заголовки | `200 OK`, PostgreSQL `connected`, присутствуют `CSP`, `HSTS`, `X-Frame-Options`, `nosniff`, корректный CORS |
| **Каталог** | `/`, `/catalog`, `/catalog/<slug>` | Нет тестовых/E2E товаров и `isDemo: true` моделей; корректные обложки и цены (`550 KGS` / `1400 KGS` Bundle ALL) |
| **Личный кабинет** | Регистрация, вход, refresh-сессия, `/cabinet`, `/cabinet/library` | Работает на desktop (`1440×900`) и mobile (`390×844`), без `401` у гостя и без переполнения экрана |
| **Корзина** | Добавление Single и Bundle ALL, изменение/удаление | Корректный расчёт итоговой суммы и прав доступа |
| **Оформление заказа** | `/checkout` | Без галочки согласия с офертой заказ блокируется (fail-closed); `mock` и `simulatePaymentResult` возвращают `403`; Optima Bank в fail-closed режиме; FreedomPay проверяется **только в Sandbox** (если получены Sandbox-ключи) |
| **3D-конструктор** | `/constructor` | Генерация параметрических лекал, градация, Tech Pack, 3D симуляция без ошибок консоли |
| **3D-вьюер моделей** | `GarmentModelViewer` на карточке товара | Загрузка модели, зум `+`/`−`, пресеты камеры, скролл на мобильном (`touch-action: pan-y`), корректная кнопка `Повторить` при ошибке |
| **Защищённое скачивание PDF** | Загрузка тестового PDF в админке → скачивание из `/cabinet/library` | Presigned URL с `Cache-Control: private, no-store, max-age=0`, прямой публичный доступ к бакету = `403`, чужой пользователь (IDOR) = `403`, после отзыва/возврата = `403` |
| **Email (Resend)** | Письмо после регистрации / тестовой Sandbox-покупки | Письмо доставлено с правильным брендингом `LEKALO ZHIIDE`, без ошибок в логах |

---

## 6. Что нужно сделать владелице (простыми словами)

Чтобы безопасно запустить тестовый сайт (Staging) и ничем не рискнуть на рабочем сайте:

1. **Создать отдельную тестовую базу данных (Staging PostgreSQL)** — чистую, отдельную от рабочего сайта (например, в Neon создать новый проект `lekalo-zhiide-staging`).
2. **Создать 2 отдельных тестовых хранилища в Cloudflare R2:**
   - закрытое (приватное) — для PDF-выкроек (`lekalo-patterns-staging`);
   - открытое (публичное) — для картинок товаров (`lekalo-images-staging`);
   - выпустить для них отдельный ключ доступа R2.
3. **Взять тестовый ключ почты Resend** (чтобы проверить отправку писем покупателям) и, если уже готовы, **тестовые (Sandbox) ключи FreedomPay**. *(По Optima Bank пока ничего делать не нужно — ждём их официальную документацию и Sandbox.)*
4. **В панели Vercel (аккаунт `medinaalievait-1908`, проект `lekalojiide`)** добавить эти настройки **строго только для окружения `Preview`** — настройки `Production` вообще не трогать!
5. **Дать подтверждение на запуск Staging:** после этого мы применим 11 миграций к новой тестовой базе, обновим Preview-деплой ветки `adilet/site-design` и проведём полную проверку всех разделов сайта.

---

## Статус готовности

- **Код и план Staging:** полностью готовы (`4354ef77` на GitHub, `origin/main` не затронут).
- **Ожидание:** создание отдельной Staging БД + Staging R2 + Preview env-переменных в Vercel `medinaalievait-1908/lekalojiide` и ваше отдельное разрешение на запуск Staging deploy.
