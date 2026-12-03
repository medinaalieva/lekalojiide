# TASK 28 — Resend Email Production Readiness Report (LEKALO ZHIIDE)

> **Дата:** 2026-12-03 | **Ветка:** `adilet/site-design`  
> **Статус интеграции:** **CODE READY / BLOCKED ON LIVE RESEND API KEY & VERIFIED DOMAIN** (программная часть полностью готова к production; запуск ожидает верификации домена и внесения `RESEND_API_KEY` владельцем).

---

## 1. Что уже работало
- **`IMailService` и `ResendMailService`** (`src/modules/auth/mail.service.ts`):
  - Интеграция через официальный Resend HTTP API (`POST https://api.resend.com/emails`) без лишних зависимостей.
  - Автоматические повторные попытки (до 3 раз с exponential backoff) на временные ошибки `429`/`5xx` и немедленный отказ на `4xx`.
  - Маскировка email в логах (`a***e@example.com`), токены и пароли никогда не пишутся в production-логи.
  - Фабрика `createMailService()` в `NODE_ENV=production` **fail-closed**: при отсутствии `RESEND_API_KEY` возвращает `ResendMailService` (выбрасывает `MAIL_PROVIDER_UNCONFIGURED`), никогда не подменяя его `ConsoleMailService`.
- **`PasswordResetService`** (`src/modules/auth/password-reset.service.ts`):
  - Криптографически стойкий 32-байтный (64 hex) токен (`generateSecureToken(32)`), хранение только SHA-256 хэша (`hashToken`).
  - Ограниченный срок действия TTL **15 минут**, строгая одноразовость (`isUsed`), rate limiting (3 запроса / 15 мин), защита от enumeration (timing delay + единый ответ), принудительный `logoutAll()` всех сессий после смены пароля.
  - `debugToken` скрыт при `NODE_ENV=production`.
- **Примечание по БД:** таблица `password_reset_tokens` (миграция `prisma/migrations/manual_password_reset_tokens.sql`) обязательна к применению в production (указана в `PRODUCTION_DATABASE_FINAL_RUNBOOK.md`) для сохранения токенов между перезапусками сервера.

---

## 2. Что исправлено в Task 28
1. **Исправлен базовый URL ссылки сброса пароля** (`src/modules/auth/password-reset.service.ts`):
   - Ранее использовался `process.env.APP_URL` (адрес backend API), что в production вело бы на 404.
   - Теперь приоритет: `process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3001"`, токен экранируется через `encodeURIComponent(rawToken)`.
2. **Добавлены plain-text версии (`text`) ко всем письмам + таймаут запроса + экранирование URL** (`src/modules/auth/mail.service.ts`):
   - `ResendMailService` теперь отправляет одновременно `html` и `text` для всех 9 шаблонов (повышает доставляемость и антиспам-рейтинг).
   - Добавлен `AbortSignal.timeout(8000)`, чтобы зависание внешнего API не блокировало Fastify-воркер.
   - Ссылки в `href` экранируются через `escapeHtml(...)`.
3. **Криптографический UUID для `password_reset_tokens.id`** (`src/modules/auth/password-reset.service.ts`):
   - Заменена самодельная конкатенация ID на стандартный `crypto.randomUUID()`.

---

## 3. Результаты тестов и сборок
- `npm run build` (`tsc -p tsconfig.build.json`) — **exit 0 (`PASS`)**
- `tests/task-28-resend-email-readiness.test.ts` — **3/3 `PASS` (exit 0)**:
  1. `NODE_ENV=production` без `RESEND_API_KEY` не откатывается на `ConsoleMailService` и выбрасывает `MAIL_PROVIDER_UNCONFIGURED`.
  2. `ResendMailService` отправляет `html` + `text`, экранирует `<script>` XSS и повторяет запрос при временном `503`.
  3. `PasswordResetService` формирует ссылку на `FRONTEND_URL`, выдаёт 64-hex токен, блокирует повторное использование (`TOKEN_ALREADY_USED`).
- `tests/auth.test.ts` — **31/31 `PASS` (exit 0)**.

---

## 4. Необходимые DNS-записи (SPF, DKIM, DMARC)

В панели DNS домена (например `lekalozhiyde.kg` или выделенный поддомен `mail.lekalozhiyde.kg`):

| Тип | Имя (Host) | Значение | Назначение |
|---|---|---|---|
| **TXT (SPF)** | `@` (или поддомен) | Точное значение из панели Resend (обычно `v=spf1 include:amazonses.com ~all`) | Разрешает серверам Resend отправлять письма от имени домена |
| **CNAME / TXT (DKIM)** | 3 записи из панели Resend (`resend._domainkey` / AWS SES ключи) | Точные ключи из Resend Dashboard → Domains | Криптографическая подпись писем |
| **TXT (DMARC)** | `_dmarc` | `v=DMARC1; p=quarantine; rua=mailto:admin@lekalozhiyde.kg` | Политика защиты домена от спуфинга |

---

## 5. Необходимые переменные окружения (только Backend Env)

| Переменная | Обязательна в Prod | Куда добавить | Назначение |
|---|---|---|---|
| `RESEND_API_KEY` | Да | Backend Env (Secret) | Боевой API-ключ Resend (`re_...`) |
| `MAIL_FROM` | Да | Backend Env | Верифицированный отправитель, напр. `LEKALOZHIYDE <no-reply@lekalozhiyde.kg>` |
| `ADMIN_ALERT_EMAIL` | Рекомендуется | Backend Env | Адрес для критических уведомлений администратора |
| `FRONTEND_URL` | Да | Backend Env | Публичный HTTPS URL витрины (для ссылок `/reset-password` и `/cabinet`) |

---

## 6. Что должен настроить владелец и готовность к production
1. Добавить и верифицировать домен в Resend Dashboard (добавить SPF, DKIM, DMARC в DNS до статуса **Verified**).
2. Создать боевой API-ключ Resend (с правами **Sending access** на верифицированный домен).
3. Внести `RESEND_API_KEY`, `MAIL_FROM`, `ADMIN_ALERT_EMAIL`, `FRONTEND_URL` в Production Env бэкенда.
4. Убедиться, что миграция `manual_password_reset_tokens.sql` применена в production Neon DB.
5. Проверить `GET /health/ready` → `infrastructure.mailProvider: "RESEND"`, `infrastructure.mailConfigured: true`.

- **Готовность к production:** **КОД ГОТОВ (`PASS`)** — остановился до ввода настоящего `RESEND_API_KEY` и любых production-действий.
