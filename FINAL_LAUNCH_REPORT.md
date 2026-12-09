# FINAL LAUNCH REPORT — LEKALO ZHIIDE (WITHOUT BANK / NON-PAYMENT COMPLETION)

**Дата:** 2026-12-09  
**Репозиторий:** https://github.com/medinaalieva/lekalojiide  
**Рабочая ветка:** `adilet/site-design`  
**Production-ветка (не изменялась):** `main` (`11856e2f6f5c09e1019bb8bea7bc68672e4a0e87`)  
**PR #1:** не объединён  
**Оплата / Банк / Checkout:** полностью исключены из работы по прямому запрету владелицы (ни один платёжный файл, API, тест, переменная или настройка не изменялись).

---

## 1. НЕПЛАТЁЖНАЯ ГОТОВНОСТЬ МАГАЗИНА — ЗАВЕРШЕНА

Вся неплатёжная техническая часть интернет-магазина **LEKALO ZHIIDE** доведена до рабочего, безопасного и проверенного состояния в ветке `adilet/site-design` и на Vercel Preview (`preview-db → neondb`):

- **Витрина и каталог:** главная `/`, каталог `/catalog`, поиск, сортировка, фильтры и алиасы категорий (`plate`, `yubki`, `bryuki`, `bluzki-i-rubashki`, `zhakety-i-zhilety`), карточки `/catalog/[slug]` с реальной галереей из Supabase Storage (`HTTP 200`), честный `404` на несуществующий slug, 0 демо-товаров и 0 `localhost` fallback, адаптивность `390×844` без горизонтального переполнения.
- **Авторизация и личный кабинет:** регистрация, вход, выход, ротация refresh-токенов через `HttpOnly` cookie, восстановление пароля через Resend (атомарный одноразовый токен, откат при сбое почты `503`), личный кабинет (`/cabinet`, `/cabinet/library`, `/cabinet/downloads`, `/cabinet/measurements`) с изоляцией данных между аккаунтами.
- **Гостевая и пользовательская корзина:** подтверждено live на Preview — добавление в гостевую корзину → автоматический перенос (merge) при входе/регистрации Покупателя A с сохранением после перезагрузки → полная изоляция (у Покупателя B `0` позиций).
- **Админ-панель и загрузка медиа:** CRUD категорий и словарей (размеры/роста/форматы), создание/редактирование товаров, загрузка фото в публичный бакет `product-images` (`HTTP 201`), загрузка PDF-выкроек и инструкций в приватный бакет `pattern-files` (`HTTP 201`), верификация масштаба (`isVerified: true`), тестовое скачивание по подписанной ссылке (`HTTP 200`).
- **Безопасность:**
  - `27/27` админских и конструкторских HTTP-маршрутов на реальном Fastify-сервере возвращают `401` без токена и `403` с `CUSTOMER` JWT + `403` при чужом `Origin` (CSRF).
  - Полная изоляция IDOR (Покупатель B получает `403`/`404` на заказы, PDF, инструкции, мерки, корзину и сессии Покупателя A).
  - Приватные ответы отдают `Cache-Control: private, no-store, max-age=0`; внутренние `500` ошибки Prisma/SQL маскируются в `NODE_ENV=production`.
- **База Preview:** Neon `preview-db → neondb`, все `11/11` миграций Prisma (43 таблицы, 0 destructive SQL), страховочная ветка `backup-preview-pre-migrate-20261209`.

---

## 2. ИНФРАСТРУКТУРА СОБСТВЕННОГО ДОМЕНА — ПОДГОТОВЛЕНА В КОДЕ

Чтобы подключение собственного боевого домена (например, `lekalojiide.com` или `lekalozhiide.kg`) прошло без единой ошибки CORS, CSRF, SEO или дублирующихся слэшей, выполнены точечные неплатёжные улучшения:

1. **Автоматический CORS/CSRF для собственного домена (`src/config/http.config.ts`):**
   - `getAllowedOrigins()` теперь автоматически подхватывает домены из `FRONTEND_URL`, `NEXT_PUBLIC_SITE_URL` и `VERCEL_PROJECT_PRODUCTION_URL`.
   - Для любого собственного HTTPS-домена автоматически разрешается парная связка `apex ↔ www` (`https://<домен>` и `https://www.<домен>`), сохраняя строгий запрет `*` и `localhost`/`127.0.0.1` в `NODE_ENV=production`.
2. **Единый канонический URL фронтенда и OpenGraph (`frontend/src/lib/site-url.ts`):**
   - Подключён в `frontend/src/app/layout.tsx` (`metadataBase`, `openGraph.url`), `frontend/src/app/robots.ts` (`sitemap`), `frontend/src/app/sitemap.ts` и `frontend/src/app/catalog/[slug]/page.tsx` (включая `alternates.canonical` и `openGraph.images` с обложкой товара).
   - Нормализует протокол `https://`, удаляет завершающие `/` (устраняя риск `//sitemap.xml`) и блокирует `localhost` в production/Vercel.
   - Добавлен брендированный React Error Boundary (`frontend/src/app/error.tsx`) на русском языке без утечки stack trace — при любом клиентском сбое пользователь видит аккуратный экран с кнопками «Повторить попытку» и «На главную» (в паре с `not-found.tsx`).
3. **Заголовки безопасности (`frontend/next.config.js`):** доменно-независимые (`HSTS`, `frame-ancestors 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`) — дополнительных правок при смене домена не требуют.
4. **Фактический статус в Vercel (read-only):** сейчас подключён только `lekalojiide.vercel.app`. После покупки/выбора домена владелице достаточно добавить его в Vercel (`Settings → Domains`), прописать DNS у регистратора (`A` / `CNAME` по инструкции Vercel) и задать `NEXT_PUBLIC_SITE_URL=https://<домен>` и `FRONTEND_URL=https://<домен>`.

---

## 3. НАСТРОЙКА RESEND (В ПРЕДЕЛАХ ДОСТУПНОГО DNS И ДОМЕНА)

- **Что уже работает на Preview:** `RESEND_API_KEY` подключён в scope `Preview (adilet/site-design)`, реальная отправка письма `PASSWORD_RESET` подтверждена (`Delivered`, ссылка на Preview без `localhost`).
- **Что улучшено в коде:**
  - В `src/modules/auth/mail.service.ts` устранена устаревшая опечатка резервного домена `lekalozhiyde.kg` → `lekalojiide.com` (единообразно с `LEGAL_CONFIG.support.email = admin@lekalojiide.com`; явные `MAIL_FROM` и `ADMIN_ALERT_EMAIL` сохраняют высший приоритет).
  - Добавлен безопасный безсекретный индикатор `mailCustomDomainConfigured: boolean` в `GET /health/ready` (`src/modules/health/health.service.ts`): показывает `false`, пока используется песочный отправитель `onboarding@resend.dev`, и автоматически станет `true` сразу после переключения `MAIL_FROM` на подтверждённый собственный домен.
- **Фактический внешний блокер (`MAIL-01`):** в Resend (`https://resend.com/domains`) сейчас `No domains yet`. До добавления и подтверждения собственного домена письма уходят только от `onboarding@resend.dev` и доставляются исключительно на email владельца аккаунта.
- **Точные DNS-записи для подтверждения домена в Resend** *(точные значения DKIM и регионального MX копируются из Resend Dashboard → `Domains` → `<домен>` → `Records`; в Cloudflare обязательно режим **DNS Only / серое облако**)*:

| Тип | Имя (Host) | Значение (Value) | Приоритет | Назначение |
|---|---|---|---|---|
| **MX** | `send` | `feedback-smtp.<region>.amazonses.com` | `10` | Обработка bounce / feedback |
| **TXT** | `send` | `v=spf1 include:amazonses.com ~all` | — | SPF-авторизация отправки |
| **TXT** | `resend._domainkey` | `p=MIGfMA0GCSqGSIb3...` *(из Resend Dashboard)* | — | DKIM-подпись писем |
| **TXT** *(рек.)* | `_dmarc` | `v=DMARC1; p=none; rua=mailto:dmarc@<домен>` | — | DMARC-политика домена |

После статуса `Verified` в Resend обновить `MAIL_FROM` на `LEKALO ZHIIDE <no-reply@<домен>>`.

---

## 4. ЗАГРУЗКА И ЗАЩИТА КОММЕРЧЕСКИХ PDF

- **Технический конвейер и защита — ПОДТВЕРЖДЕНЫ LIVE:**
  - Приватный бакет Supabase Storage `pattern-files`: прямой неавторизованный доступ → **`HTTP 400`**; валидный Presigned GET (`60s`) → **`HTTP 200`**; истёкший Presigned GET (`1s` TTL, проверка через `2.2s`) → **`HTTP 400`**.
  - Валидатор ISO 32000-1 проверяет структуру PDF, формат (`A4` / `PLOTTER_900`), отсутствие шифрования, контрольный квадрат `10×10 см` и минимальный размер `>= 1024 Б` (`MIN_PRODUCTION_PATTERN_SIZE_BYTES`).
  - Purchase Guard автоматически блокирует покупку, если у товара отсутствует активная PDF-инструкция или верифицированная (`isVerified: true`) PDF-выкройка.
  - Заголовки выдачи ссылок и библиотеки: `Cache-Control: private, no-store, max-age=0`; чужие права доступа возвращают `HTTP 403`.
- **Фактический статус коммерческих файлов у опубликованных товаров (`preview-db → neondb`, read-only):**
  - `plat-e-midi-aida-s-zapakhom` («Платье миди «Аида» с запахом»): `10` вариантов, **`0`** с загруженными коммерческими PDF и инструкцией (`readinessStatus: "NO_FILES"`, `hasInstruction: false`).
  - `sgsgesg`: `0` вариантов, **`0`** файлов (`readinessStatus: "NO_FILES"` — ожидает решения владелицы: скрыть или заменить).
  - Фиктивные коммерческие выкройки не создавались.

---

## 5. ПРОВЕРКА ЮРИДИЧЕСКИХ СТРАНИЦ И ОТСУТСТВУЮЩИЕ РЕКВИЗИТЫ

Проверены все 5 юридических и информационных страниц (`frontend/src/app/`):
- `/terms` (`terms/page.tsx`) — Пользовательское соглашение (КР, корректный бренд `LEKALO ZHIIDE`, рабочие перекрёстные ссылки).
- `/privacy` (`privacy/page.tsx`) — Политика конфиденциальности (Закон КР «Об информации персонального характера», мобильный перенос заголовка `break-words`).
- `/returns` (`returns/page.tsx`) — Правила возврата цифровых товаров.
- `/delivery` (`delivery/page.tsx`) — Цифровая доставка, стандарты печати A4 и плоттер 900 мм, правило калибровки `10×10 см`.
- `/contacts` (`contacts/page.tsx`) — Контакты службы поддержки и карточка реквизитов продавца.

Ни на одной странице нет вымышленных реквизитов или опечаток бренда. Единственный источник реквизитов — `frontend/src/config/legal.ts`.

### Точный список отсутствующих реальных реквизитов в `frontend/src/config/legal.ts`
Сейчас у всех 6 полей указана честная заглушка `"Реквизиты уточняются до коммерческого запуска"`, а флаг `seller.isVerifiedForLaunch` установлен в `false`:
1. `seller.legalName` — официальное наименование (ИП / ОсОО)
2. `seller.inn` — ИНН
3. `seller.okpo` — ОКПО
4. `seller.legalAddress` — юридический адрес
5. `seller.bankDetails` — банковские реквизиты продавца (для оферты/документов)
6. `support.phone` — реальный контактный телефон поддержки

*(Поле `support.email` сейчас `admin@lekalojiide.com` — при выборе другого боевого домена его также следует синхронизировать с доменом.)*

---

## 6. ПОДГОТОВКА PRODUCTION К БУДУЩЕМУ ПЕРЕНОСУ (НИЧЕГО НЕ ОПУБЛИКОВАНО)

Production, Production DB, Production Environment Variables, ветка `main` (`11856e2f6f5c09e1019bb8bea7bc68672e4a0e87`) и PR #1 **не изменялись**.

### Готовый пошаговый порядок будущего переноса (после отдельного разрешения владелицы)
1. **Сверка Production Environment Variables в Vercel (без изменения текущих секретов БД/JWT/S3):**
   - Уже присутствуют в `Production`: `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `ALLOWED_ORIGINS`, все 6 `S3_*` (`S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT`, `S3_PUBLIC_BUCKET`, `S3_PRIVATE_BUCKET`); конфликтующая `STORAGE_DRIVER` отсутствует.
   - Потребуется добавить в `Production` перед merge PR #1:
     - `APP_STORAGE_DRIVER=s3`
     - `RESEND_API_KEY` и `MAIL_FROM=LEKALO ZHIIDE <no-reply@<подтверждённый-домен>>`
     - `FRONTEND_URL=https://<боевой-домен>` и `NEXT_PUBLIC_SITE_URL=https://<боевой-домен>`
     - Решение по режиму оплаты (`PAYMENT_GATEWAY` — сейчас в рамках данной задачи не затрагивается, но важно помнить, что без заданного `PAYMENT_GATEWAY` строгий Production-старт намеренно fail-closed).
2. **Страховочный снимок и миграции Neon `production → neondb`:**
   - Создать в Neon (`empty-recipe-19118790`) страховочную ветку от `production` (на тарифе Free глубина PITR = `6 часов`, поэтому ветка-снимок обязательна).
   - Выполнить read-only предпроверку SQL (подтвердить `duplicate_entitlement_groups = 0`).
   - При отсутствии `_prisma_migrations` выполнить `npx prisma migrate resolve --applied 0_init`, затем `npx prisma migrate deploy` (11/11 аддитивных миграций без `DROP`) и `npx prisma migrate status`.
3. **Merge PR #1 и Production Deploy:** объединить `adilet/site-design` → `main`, дождаться статуса `Ready`, проверить `/health/ready`, `/`, `/catalog`, `/admin`.
4. **План мгновенного отката:** Instant Rollback в Vercel на `11856e2` (аддитивные миграции обратно-совместимы со старым кодом) и/или восстановление Neon из страховочной ветки (0 потерь данных).

---

## 7. СБОРКИ И ТЕСТЫ ПОСЛЕ ДОМЕННЫХ И ПОЧТОВЫХ УЛУЧШЕНИЙ

Без повторного прогона неизменившихся 18 наборов выполнены только целевые проверки затронутых модулей и полные сборки:
- `tests/domain-and-mail-readiness.test.ts`: **4/4 PASS** (новый набор: `apex ↔ www` CORS/CSRF, блокировка `localhost` в prod, `isCustomMailDomainConfigured`, `HealthService.mailCustomDomainConfigured`, `resolvePublicSiteUrl`).
- `tests/health.test.ts`: **5/5 PASS**.
- `tests/task-79-production-readiness.test.ts`: **5/5 PASS**.
- `tests/task-103-preview-admin-login.test.ts`: **3/3 PASS**.
- `tests/final-production-readiness.test.ts`: **6/6 PASS**.
- Backend `tsc --noEmit`: **PASS (0 ошибок)**.
- Backend `tsc -p tsconfig.build.json`: **PASS (0 ошибок)**.
- Frontend `next build`: **PASS (33/33 маршрута, 0 ошибок)**.
- Итоговое покрытие безопасных изолированных наборов в ветке: **23/23 PASS**.

---

## 8. ЧТО ТРЕБУЕТСЯ ОТ ВЛАДЕЛИЦЫ (БЕЗ УЧАСТИЯ БАНКА)

1. **Собственный домен + DNS Resend:** выбрать/подключить домен в Vercel, добавить домен в Resend, внести 4 DNS-записи (`MX send`, `TXT send`, `TXT resend._domainkey`, `TXT _dmarc`) и обновить `MAIL_FROM`.
2. **Коммерческие PDF:** загрузить реальные PDF-выкройки и PDF-инструкции по пошиву через `/admin/products/[id]/files` и верифицировать масштаб.
3. **Юридические реквизиты и `sgsgesg`:** предоставить 6 полей для `frontend/src/config/legal.ts` и подтвердить, скрыть ли `sgsgesg`.
4. **Отдельное разрешение на Production-перенос** (когда владелица будет готова к публикации неплатёжной версии или после отдельного этапа по оплате).

---

## 9. ВЕТКА, КОММИТ, PREVIEW И ГОТОВНОСТЬ К ПУБЛИКАЦИИ

- **Рабочая ветка:** `adilet/site-design`
- **Production `origin/main` (не изменялась):** `11856e2f6f5c09e1019bb8bea7bc68672e4a0e87`
- **Preview URL:** https://lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app
- **Статус публикации Production:** **ОЖИДАЕТ ПОДТВЕРЖДЕНИЯ ВЛАДЕЛИЦЫ** *(сайт НЕ опубликован в Production; публикация, миграции Production DB, обновление Production Env и merge PR #1 выполнятся только после явного подтверждения владелицы).*

### Чёткая последовательность безопасного переноса в Production (после подтверждения)
1. **Резервная копия Neon (`empty-recipe-19118790`):** создать страховочную ветку `backup-pre-prod-launch-20261209` от `production` (дополнительно к 6-часовому PITR тарифа Free).
2. **Миграции `production → neondb`:** read-only предпроверка (`duplicate_entitlement_groups = 0`), при необходимости `prisma migrate resolve --applied 0_init`, затем однократный `prisma migrate deploy` (11/11 аддитивных миграций без `DROP`) и проверка сохранности данных.
3. **Production Environment Variables (Vercel — только недостающие, существующие секреты БД/JWT/S3 не меняются):**
   - `APP_STORAGE_DRIVER=s3`
   - `PAYMENT_GATEWAY=DISABLED` *(обязательно для запуска бэкенда в строгом Production без подключения банка — без этой переменной контейнер завершит старт fail-closed с `PAYMENT_GATEWAY_UNCONFIGURED_IN_PRODUCTION`; платёжный код не меняется)*
   - *(опционально при желании сразу включить почту)* `RESEND_API_KEY`, `MAIL_FROM`, `FRONTEND_URL=https://lekalojiide.vercel.app`
4. **Merge PR #1 (`adilet/site-design` → `main`) и Production Deploy** в Vercel до статуса `Ready`.
5. **Пост-деплой проверка Production (`https://lekalojiide.vercel.app`):** `/health/ready`, `/`, `/catalog`, `/catalog/plat-e-midi-aida-s-zapakhom`, фото, `/login`, `/register`, `/cabinet`, `/contacts`, `/robots.txt`, `/sitemap.xml`, `0` ошибок консоли и `0` HTTP `5xx`.
6. **План отката:** Instant Rollback в Vercel на `11856e2` + при необходимости восстановление Neon из `backup-pre-prod-launch-20261209` (потеря данных = 0).
