# TASK 35 — RELEASE RISK REGISTER (LEKALO ZHIIDE)

| ID | Риск | Вероятность | Влияние | Смягчение / План действий |
|---|---|---|---|---|
| **RSK-01** | **Падение старта Backend в production из-за fail-closed R2 / Resend** | Высокая *(если не заполнить Env)* | Высокое | Перед деплоем заполнить все обязательные переменные из `TASK_34_ENVIRONMENT_CONFIGURATION_MATRIX.md`; проверить `/health/ready`. |
| **RSK-02** | **Отсутствие таблицы `password_reset_tokens` или `measurement_profiles` на production Neon** | Средняя | Высокое | Применить все 8 миграций строго в порядке `PRODUCTION_DATABASE_FINAL_RUNBOOK.md` ДО запуска нового backend (после Neon snapshot). |
| **RSK-03** | **Случайный merge до готовности production Env (автодеплой Vercel/Backend с `main`)** | Средняя | Высокое | Не выполнять merge в `main` до настройки Env и бэкапа Neon; сначала проверять на Vercel Preview. |
| **RSK-04** | **Попытка продажи товара без физического отшива** | Низкая | Критическое | `Production Gatekeeper` и `PhysicalValidationService` жёстко блокируют публикацию без `PHYSICALLY_VERIFIED` (`HTTP 400`). |
| **RSK-05** | **Платёжный модуль (`freedom-pay.gateway.ts`) в production без боевых ключей** | Низкая | Среднее | Включён fail-closed при `NODE_ENV=production` и `FREEDOM_PAY_TEST_MODE=false`; онлайн-оплата намеренно отложена до отдельного этапа. |
| **RSK-06** | **Ошибки при ручном разбиении 99 файлов на 6 коммитов** | Низкая | Низкое | Использовать точные пути из `TASK_35_COMMIT_GROUPING_PLAN.md` и проверять `npm run build` перед `git push`. |
| **RSK-07** | **Откат после деплоя** | Низкая | Среднее | Все миграции обратно совместимы (без `DROP`); Vercel Instant Rollback (< 1 мин), `git revert -m 1` для merge-коммита, Neon PITR для БД. |
