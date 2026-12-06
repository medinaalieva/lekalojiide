# TASK 81 — Staging Environment Checklist & Provisioning Guide

**Шаблон переменных окружения:** `.env.staging.example` (в корне репозитория, содержит только названия переменных и безопасные плейсхолдеры).  
**Текущий статус физической Staging-инфраструктуры:** **NOT YET PROVISIONED (требует действий DBA и DevOps)**.

---

## 1. Чек-лист Staging-инфраструктуры

| Компонент | Требование | Ответственный | Статус |
|---|---|---|---|
| **PostgreSQL Staging** | Отдельная чистая БД (`sslmode=require`), не Production, включены автоматические бэкапы | DBA | **PENDING** |
| **11 Prisma Migrations** | Прогнать `npx prisma migrate deploy` + `npx prisma migrate status` + `prisma migrate diff --exit-code` (`0` drift) | DBA | **PENDING (runbook готов)** |
| **Cloudflare R2 Staging** | Отдельные бакеты `lekalojiide-pattern-files-staging` (приватный, Public Access OFF) и `lekalojiide-product-images-staging` (CDN), CORS только на Staging origin | DevOps | **PENDING** |
| **Resend Email** | Верифицированный домен/поддомен (SPF/DKIM/DMARC), `RESEND_API_KEY`, `MAIL_FROM`, `ADMIN_ALERT_EMAIL` | DevOps | **PENDING** |
| **HTTPS / Cookies / CORS / CSP** | HTTPS на API и Frontend, `COOKIE_SECURE=true`, `ALLOWED_ORIGINS=https://staging.lekalozhiide.kg`, активные CSP/HSTS/XFO заголовки | DevOps | **CODE READY / DEPLOY PENDING** |
| **FreedomPay Sandbox** | `FREEDOM_PAY_TEST_MODE=true`, `FREEDOM_PAY_API_URL=https://test-api.freedompay.kg`, sandbox Merchant ID & Secret Key, зарегистрированный Result URL `https://api-staging.lekalozhiide.kg/api/v1/payments/webhooks/freedompay` | DevOps + Банк | **PENDING SANDBOX KEYS** |
| **Error Monitoring & Logging** | Подключить Sentry / централизованные логи с фильтрацией PII и секретов | DevOps | **PENDING** |
| **Backup & Restore Drill** | Выполнить учебное восстановление Staging БД из snapshot и зафиксировать RTO/RPO | DBA | **PENDING** |

---

## 2. Проверка цикла уведомлений (Email) на Staging

После задания `RESEND_API_KEY` на Staging подтвердить доставку и отсутствие секретов/токенов в логах для всех шаблонов `src/modules/auth/mail.service.ts`:
1. Создание заказа (`sendOrderCreatedEmail`)
2. Успешная оплата (`sendPaymentSuccessEmail`)
3. Неуспешная оплата (`sendPaymentFailedEmail`)
4. Выдача цифрового доступа (`sendDigitalDeliveryEmail`)
5. Возврат средств (`sendRefundNotificationEmail`)
6. Сброс пароля (`sendPasswordResetEmail`)
7. Оповещение администратора при ошибке Storage/webhook (`sendAdminAlertEmail`)
