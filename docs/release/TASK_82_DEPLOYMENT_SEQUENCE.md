# TASK 82 — Step-by-Step Deployment Sequence (Staging → Production)

Выполняется **только после** получения всех материалов из `docs/release/TASK_82_OWNER_ACTION_CHECKLIST.md` и отдельного разрешения владельца.

---

## Шаг 1. Подготовка и валидация 17 оригиналов «Чолпон»
1. Поместить 17 оригиналов в `assets/cholpon-pdfs/`.
2. Запустить `npx ts-node scripts/intake-pattern-pdfs.ts` → получить `17/17 PASS`, зафиксировать таблицу `SHA-256`.
3. Выполнить физическую печать и замер контрольного квадрата (`100 ± 1 мм`) с фотофиксацией.
4. Внести утверждённые реквизиты продавца в `frontend/src/config/legal.ts` и прогнать `npm test` + `frontend build`.

## Шаг 2. Развёртывание Staging (DBA + DevOps)
1. Создать чистую Staging PostgreSQL и выполнить:
   ```bash
   npx prisma validate
   npx prisma migrate deploy
   npx prisma migrate status
   npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code
   ```
2. Выполнить Restore Drill на Staging PostgreSQL.
3. Настроить Staging R2 (приватный бакет выкроек + публичный CDN изображений) и Resend (SPF/DKIM/DMARC).
4. Задать Staging env-переменные по шаблону `.env.staging.example` с FreedomPay **Sandbox** credentials (`FREEDOM_PAY_TEST_MODE=true`).
5. Задеплоить Backend и Frontend на Staging (HTTPS обязателен).

## Шаг 3. Сквозная приёмка на Staging (Sandbox)
1. Проверить `/api/v1/health/ready` (`200 OK`), security headers, `isDemo` 3D скрыты, `mock` шлюз = `403`.
2. Загрузить 17 проверенных PDF «Чолпон» в Staging R2 через админ-панель и выставить `isVerified = true`.
3. Провести полный sandbox-цикл: регистрация → каталог → карточка → корзина → чекаут с согласием → оплата в FreedomPay Sandbox → signed Result URL webhook → `/cabinet/library` → скачивание PDF (`Cache-Control: private, no-store, max-age=0`) → проверка email → возврат/отзыв → повторное скачивание `403`.

## Шаг 4. Production Deploy & Controlled First Sale (только после GO)
1. Повторить миграции (`prisma migrate deploy`) на Production PostgreSQL (PITR включён).
2. Настроить Production R2, Resend, HTTPS, DNS и **Production** FreedomPay credentials (`FREEDOM_PAY_TEST_MODE=false`).
3. Задеплоить Backend и Frontend, загрузить 17 проверенных оригинальных PDF «Чолпон».
4. Провести **1 контролируемую живую покупку** на реальную карту владельца, подтвердить webhook, скачивание и email, при необходимости выполнить возврат — после чего открыть публичные продажи.
