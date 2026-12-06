# Письмо 04 — Техническое задание для DBA / DevOps на развёртывание Staging-инфраструктуры

**Кому:** DBA / DevOps-инженеру `[УКАЗАТЬ КОНТАКТ]`  
**От кого:** Команда проекта LEKALO ZHIIDE `[УКАЗАТЬ КОНТАКТ]`  
**Тема:** ТЗ на развёртывание изолированной Staging-инфраструктуры LEKALO ZHIIDE (PostgreSQL, R2, Resend, HTTPS)

---

Здравствуйте!

Просим развернуть отдельную изолированную **Staging-среду** для проекта **LEKALO ZHIIDE** (ветка `adilet/site-design`, шаблон переменных окружения — `.env.staging.example`, пошаговый регламент — `docs/release/TASK_79_STAGING_DEPLOYMENT_RUNBOOK.md`).

> **КРИТИЧЕСКОЕ ПРАВИЛО БЕЗОПАСНОСТИ:** Строго запрещена передача паролей, `DATABASE_URL`, R2 ключей, `RESEND_API_KEY`, `JWT_SECRET` и банковских ключей через email, Git, Markdown-файлы или обычные мессенджеры. Все секреты передаются исключительно через согласованный защищённый канал / Secret Manager.

### Перечень работ и критерии приёмки

| # | Задача | Ответственный | Что требуется предоставить | Процедура / команда проверки | Ожидаемый результат | Критерий приёмки |
|---|---|---|---|---|---|---|
| 1 | **Staging PostgreSQL** | DBA | Отдельная чистая БД (`sslmode=require`, закрытый доступ по allowlist/VPC) | Подключение из Staging Backend + `GET /api/v1/health/ready` | `200 OK`, PostgreSQL `ready` | Production DB не затронута, SSL обязателен |
| 2 | **11 Prisma Migrations** | DBA | Применение всех 11 миграций на чистой Staging DB | `npx prisma validate && npx prisma migrate deploy && npx prisma migrate status && npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code` | Все 11 миграций применены, `Database schema is up to date!`, diff exit code `0` | Нулевой drift схемы, `file_versions.is_verified` имеет `DEFAULT false` |
| 3 | **PITR, бэкапы и Restore Drill** | DBA | Включённый PITR, ежедневные снапшоты и протокол учебного восстановления | Создать snapshot Staging DB → восстановить во временную БД → проверить таблицы и записи | Успешное восстановление с замером RTO/RPO | Письменный протокол Restore Drill PASS |
| 4 | **Cloudflare R2 (Приватные PDF)** | DevOps | Приватный бакет `lekalojiide-pattern-files-staging` (Public Access OFF, Public Dev URL OFF) + scoped API keys | Прямой `GET` без подписи + генерация presigned URL через API | Прямой `GET` → `403`; presigned URL работает с `Cache-Control: private, no-store, max-age=0` | Приватные PDF недоступны публично |
| 5 | **Cloudflare R2 CDN (Публичные фото)** | DevOps | Отдельный бакет `lekalojiide-product-images-staging` + CDN-домен + CORS только на Staging origin | Открытие изображений карточек на Staging Frontend | Изображения отдаются `200 OK` с CDN | Полное разделение бакетов PDF и изображений |
| 6 | **Resend + DNS (SPF/DKIM/DMARC)** | DevOps | Верифицированный домен/поддомен в Resend, `RESEND_API_KEY`, `MAIL_FROM`, `ADMIN_ALERT_EMAIL` | Проверка статуса `Verified` в Resend + отправка тестового письма со Staging | Письмо доставлено во Inbox (не в спам), в логах нет ключа и сырых email | SPF/DKIM/DMARC = PASS |
| 7 | **HTTPS, мониторинг и доступность** | DevOps | HTTPS-сертификаты для API и Frontend, `COOKIE_SECURE=true`, алерты на 5xx/uptime (Sentry / мониторинг без PII) | Проверка `https://api-staging.../api/v1/health/live` и security headers (`HSTS`, `CSP`, `X-Frame-Options`, `nosniff`) | TLS валиден, все security headers присутствуют, healthcheck отслеживается | Uptime-мониторинг и сбор ошибок активны |
| 8 | **Переменные окружения Staging** | DevOps | Заполненные переменные в Secret Manager строго по `.env.staging.example` (с FreedomPay Sandbox после получения ключей) | Старт Staging Backend с `NODE_ENV=production` | Сервер стартует без ошибок, `mock` шлюз возвращает `403`, `isDemo` 3D скрыты | Секреты отсутствуют в Git и логах |

Просим сообщить ориентировочные сроки выполнения и согласовать защищённый канал передачи доступов.

С уважением,  
Команда LEKALO ZHIIDE  
`[УКАЗАТЬ КОНТАКТ]`
