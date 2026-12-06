# TASK 82 — Owner, Legal, Bank, DBA & DevOps Action Checklist

**Главная цель:** закрыть оставшиеся внешние блокеры, чтобы первый реальный покупатель смог безопасно оплатить и скачать выкройку **LEKALO ZHIIDE**.

> **ПРАВИЛО БЕЗОПАСНОСТИ:** Пароли, API-ключи и секреты банка/БД/R2/Resend никогда не передаются в чат или документы — только напрямую в Secret Manager через DevOps.

---

## 1. Владелец (Owner)
- [ ] **17 оригинальных PDF «Пальто оверсайз Чолпон»** поместить в `assets/cholpon-pdfs/` (`8` A4 + `8` PLOTTER_900 + `1` `palto-oversayz-cholpon_instruction.pdf` по манифесту `assets/cholpon-pdfs/MANIFEST.expected.json`).
- [ ] Проверить комплект командой `npx ts-node scripts/intake-pattern-pdfs.ts` до `Valid: 17/17`, `Status: PASS`, `exit 0`.
- [ ] Выполнить **физическую проверку печати** (`100%` масштаб, замер тестового квадрата металлической линейкой `100 ± 1 мм`, фотофиксация).
- [ ] Подтвердить коммерческие цены (`550 KGS` / `1 400 KGS`), описание и 3 фотографии «Чолпон».
- [ ] Передать официальные реквизиты продавца (ИП/ОсОО, ИНН, адрес, телефон, email поддержки) для `frontend/src/config/legal.ts`.

## 2. Юрист (Legal)
- [ ] Письменно утвердить тексты `/terms`, `/privacy`, `/delivery`, `/returns`, `/contacts` и формулировку согласия на отказ от возврата цифровых товаров после скачивания по законодательству КР.

## 3. Банк / Эквайринг (FreedomPay и/или Optima Bank)
- [ ] **FreedomPay (быстрый путь):** подписать договор, получить Sandbox + Production `FREEDOM_PAY_MERCHANT_ID` и `FREEDOM_PAY_SECRET_KEY`, подтвердить Result URL (`POST /api/v1/payments/webhooks/freedompay`), поддерживаемые страны (КР/КЗ/РФ) и условия возврата.
- [ ] **Optima Bank (альтернатива):** получить официальную API-документацию, sandbox-доступ, спецификацию подписи/webhook и письменное подтверждение поддерживаемых стран и карт (после этого реализуется `OptimaBankGateway`).

## 4. DBA
- [ ] Развернуть Staging и Production PostgreSQL (`sslmode=require`, PITR + ежедневные бэкапы).
- [ ] Прогнать `npx prisma migrate deploy` (11 миграций) на чистой Staging БД и подтвердить `0` drift.
- [ ] Выполнить Backup/Restore Drill с фиксацией RTO/RPO.

## 5. DevOps
- [ ] Создать приватный R2 бакет выкроек (Public Access = OFF) и публичный R2 CDN бакет изображений (отдельно для Staging и Production), настроить CORS.
- [ ] Верифицировать домен в Resend (SPF, DKIM, DMARC), настроить `RESEND_API_KEY` и `MAIL_FROM`.
- [ ] Настроить HTTPS, DNS, переменные окружения (`.env.staging.example` как шаблон), мониторинг ошибок (Sentry/логи без PII) и выполнить Staging → Production деплой.
