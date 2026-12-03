# Production Database Final Runbook (Neon PostgreSQL + Prisma)

> **Запрет:** Не выполнять на production БД без явного разрешения владельца. Все проверки выполнены локально (`npx prisma validate` PASS, `localhost/lekalo_zhiide` E2E PASS).

## Порядок миграций (строго обратно совместимы, без `DROP`)
1. `0_init/migration.sql`
2. `manual_password_reset_tokens.sql`
3. `stage_5_24_heights_and_formats.sql`
4. `stage_5_26_discount_from.sql`
5. `stage_7_cad_and_3d_models.sql`
6. `stage_7_1_cad_studio_annotations.sql`
7. `stage_8_production_ready_files.sql`
8. `stage_19_measurement_profiles.sql` (`measurement_profiles`, `measurement_profile_revisions`, nullable FK `garment_projects.measurement_profile_id`)

## Пошаговый регламент для Production
1. **Backup:** В Neon Console создать ветку-снимок `backup-pre-launch-YYYYMMDD` + выполнить `pg_dump --format=custom --no-owner "$DATABASE_URL" > pre_launch.dump`.
2. **Проверка backup:** Убедиться, что файл не пуст (`pg_restore --list pre_launch.dump | head`) и ветка-снимок доступна в Neon.
3. **Применение миграций:** Выполнять недостающие SQL-файлы в транзакции `BEGIN; ... COMMIT;`.
4. **Проверка схемы:** Проверить таблицы, индексы и FK (`\dt`, `SELECT count(*) FROM users, products, orders;`).
5. **Smoke tests:** Запустить backend с `NODE_ENV=production` и проверить `GET /health/ready` (`database.status === "connected"`).
6. **План восстановления при ошибке:** Немедленно переключить `DATABASE_URL` на ветку-снимок `backup-pre-launch-YYYYMMDD` или использовать Neon PITR (Point-in-Time Restore).
