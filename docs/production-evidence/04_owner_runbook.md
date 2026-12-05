# LEKALO ZHIIDE — Production Infrastructure Owner Read-Only Runbook

> **КРИТИЧЕСКОЕ ПРЕДУПРЕЖДЕНИЕ:** НИКОГДА не отправляйте пароли, токены, `DATABASE_URL`, `DIRECT_URL` или персональные данные пользователей (email, телефоны, заказы) в чат или в Git-репозиторий!

## Пошаговая инструкция для владельца Production

1. **Безопасное подключение с read-only ролью:**
   - Подключитесь к Production PostgreSQL через `psql` или защищённую SQL-консоль провайдера под учётной записью с правами **только `SELECT`**.
   - Если read-only роль отсутствует — сначала создайте read-only роль в панели БД или используйте встроенный read-only режим консоли.
2. **Подтверждение, что подключение именно к Production:**
   - Выполните `SELECT current_database(), current_user, version();`.
   - Убедитесь, что имя БД соответствует Production (не `localhost`, не `lekalo_zhiide`, не `lekalo_test`). При сомнении — немедленно отключитесь.
3. **Выполнение SQL evidence script:**
   - Запустите файл `docs/production-evidence/01_production_readonly_audit.sql` (начинается с `BEGIN READ ONLY; SET LOCAL statement_timeout = '10s';` и завершается `ROLLBACK;`).
   - Если `CHECK_2_PRISMA_TABLE_EXISTS` вернул `false` (`_prisma_migrations` отсутствует), не создавайте таблицу — пропустите `CHECK_3` и `CHECK_4` и выполните `CHECK_5..CHECK_10`.
   - При недостатке прав на системный каталог не повышайте привилегии — зафиксируйте `NOT VERIFIED`.
4. **Сохранение результатов без секретов:**
   - Сохраните текстовый/табличный вывод `CHECK_1..CHECK_10` в локальный файл.
   - Проверьте, что в выводе нет connection strings, паролей и персональных данных.
5. **Передача результатов разработчику:**
   - Передайте только обезличенный вывод системных таблиц (`CHECK_1..CHECK_10`) и заполненные таблицы `02_migration_checksum_manifest.md` и `03_backup_pitr_evidence.md`.
6. **Сверка migration names и checksums:**
   - Сравните `migration_name` и `checksum` из `CHECK_3_PRISMA_HISTORY` со столбцом `Local SHA-256 checksum` в `02_migration_checksum_manifest.md`.
7. **Подтверждение backup и PITR:**
   - Заполните все 11 полей в `03_backup_pitr_evidence.md` по данным панели провайдера БД.
8. **Проведение restore drill (ТОЛЬКО на staging-копии):**
   - Разверните свежий `pg_dump` или PITR-ветку на отдельной **staging-копии** (никогда не тестируйте восстановление поверх живой Production DB!).
9. **Действия, строго ЗАПРЕЩЁННЫЕ до отдельного письменного согласования:**
   - `prisma migrate deploy`, `prisma migrate resolve`, `prisma migrate reset`, `prisma db push`, любые `ALTER`/`CREATE`/`DROP`/`DELETE`/`UPDATE` на Production DB.
