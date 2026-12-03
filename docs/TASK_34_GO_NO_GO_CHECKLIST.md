# TASK 34 — GO / NO-GO COMMERCIAL LAUNCH CHECKLIST (LEKALO ZHIIDE)

> **Правило допуска:** Запуск в коммерческую эксплуатацию (**GO**) разрешён **ТОЛЬКО** если выполнены **100% обязательных пунктов GO**. При невыполнении любого критического пункта — **NO-GO**.

## 1. Обязательные критерии GO (Технический запуск без онлайн-оплат / Soft Launch)
- [ ] **Git & CI:** Все изменения из `TASK_33_RELEASE_FILE_MANIFEST.md` закоммичены в `adilet/site-design`, слиты в `main` с одобрения владельца, GitHub Actions CI полностью зелёный.
- [ ] **Секреты:** В репозитории и логах 0 секретов; в Backend Env заданы `NODE_ENV=production`, сильный `JWT_SECRET` (≥ 64 байт), `DATABASE_URL`, `APP_URL`, `FRONTEND_URL`.
- [ ] **Database (Neon):** Создан и проверен свежий backup (`backup-pre-launch-YYYYMMDD` + `pg_dump`), применены все 8 миграций (`manual_password_reset_tokens.sql`, `stage_19_measurement_profiles.sql` и др.), `GET /health/ready` возвращает `database.status: "connected"`.
- [ ] **Cloudflare R2:** `STORAGE_DRIVER=r2`, оба prod-бакета (без `-dev`) настроены, приватный `R2_PATTERN_BUCKET` закрыт от публичного доступа, `R2_CORS_POLICY_PROD` применена, `GET /health/ready` → `r2Configured: true`.
- [ ] **Resend Email:** Домен имеет статус `Verified` (SPF, DKIM, DMARC), заданы `RESEND_API_KEY` и `MAIL_FROM`, тестовое письмо сброса пароля реально доставлено и ведёт на `https://<frontend>/reset-password`.
- [ ] **Frontend & Mobile (Vercel):** Production build развёрнут на HTTPS с HSTS, `/`, `/catalog`, `/catalog/[slug]`, `/cart`, `/login`, `/register`, `/admin/*` открываются с `0` консольных ошибок на Desktop и Mobile (`390×844`).
- [ ] **Physical Validation & Gatekeeper:** Первый товар (`SKIRT` 44) прошёл реальный отшив, квадрат `100×100 мм` в допуске `±0.5 мм`, 4 фото и замеры внесены через `PhysicalValidationService`, статус `PHYSICALLY_VERIFIED` → `PRODUCTION_APPROVED`; непроверенные модели по-прежнему блокируются Gatekeeper.

## 2. Дополнительные обязательные критерии GO (Полноценный коммерческий запуск с приёмом оплат)
- [ ] **Эквайринг (Freedom Pay или Optima Bank):** Боевые ключи внесены, `FREEDOM_PAY_TEST_MODE=false` (или подключён проверенный `OptimaBankGateway`), webhook URL зарегистрирован.
- [ ] **Боевая контрольная покупка:** Проведена 1 реальная контрольная покупка → webhook подтверждён → создан `PurchaseEntitlement` → письмо доставлено через Resend → PDF скачан из приватного R2 по Presigned URL (TTL 600 с).

## 3. Автоматические триггеры NO-GO (немедленный стоп или откат)
- Любая ошибка `5xx` на `/health/ready`, `/auth/*`, `/catalog/*`, `/orders/*` или webhook оплаты.
- Приватный бакет `R2_PATTERN_BUCKET` оказался доступен по публичному URL.
- В production активен `STORAGE_DRIVER=mock`, `ConsoleMailService` или `FREEDOM_PAY_TEST_MODE=true`.
- Попытка публикации товара без реального протокола `PHYSICALLY_VERIFIED`.

---

## Текущий вердикт на 2026-12-03
- **Статус:** **`NO-GO` для немедленного включения продаж сегодня**, но **`READY TO EXECUTE RELEASE PLAN`** — программная база и документация на 100% готовы, можно безопасно переходить к выполнению Этапов A → B → C → E → F по мере предоставления разрешений и реквизитов владельцем.
