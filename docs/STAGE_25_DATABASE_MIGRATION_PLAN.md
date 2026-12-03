# STAGE 25 — Database Migration Plan (PostgreSQL / Neon + Prisma)

> **Правило безопасности:** Запрещено применять миграции к production БД без отдельного разрешения владельца и свежего бэкапа.

## 1. Инвентаризация миграций (в строгом порядке применения)
1. `prisma/migrations/0_init/migration.sql` — базовая схема каталога, пользователей, заказов, платежей, конструктора.
2. `prisma/migrations/manual_password_reset_tokens.sql` — таблица `password_reset_tokens`.
3. `prisma/migrations/stage_5_24_heights_and_formats.sql` — справочники ростовок и форматов.
4. `prisma/migrations/stage_5_26_discount_from.sql` — поля скидок `discount_from` / `discount_until`.
5. `prisma/migrations/stage_7_cad_and_3d_models.sql` — `product_technical_drawings`, `product_models_3d`.
6. `prisma/migrations/stage_7_1_cad_studio_annotations.sql` — аннотации CAD-студии.
7. `prisma/migrations/stage_8_production_ready_files.sql` — `readiness_status`, `digital_files`, `file_versions`.
8. `prisma/migrations/stage_19_measurement_profiles.sql` — `measurement_profiles`, `measurement_profile_revisions`, FK `garment_projects.measurement_profile_id` (обратно совместимо, nullable FK).

## 2. Проверка обратной совместимости
- Все новые колонки (`measurement_profile_id`, `discount_from`, `readiness_status`) являются `NULLABLE` или имеют `DEFAULT`.
- Нет деструктивных `DROP TABLE` или `DROP COLUMN` операций — существующие заказы, пользователи и товары сохраняются полностью.
- Уникальные ограничения: `users.email`, `products.slug`, `product_variants.(product_id, size_id, height_id, format_id)`, `garment_projects.slug`, `payments.idempotency_key`.

## 3. Безопасная процедура применения
1. **Резервная копия:**
   - В Neon Console создать именованную ветку-снимок `backup-pre-stage25-YYYYMMDD` (или `pg_dump --format=custom --no-owner`).
2. **Проверка на копии (Dry-Run):**
   - Прогнать недостающие миграции на временной ветке Neon, выполнить `npx prisma validate` и read-only smoke queries.
3. **Применение к Production (только после разрешения):**
   - Выполнять каждую недостающую SQL-миграцию внутри `BEGIN; ... COMMIT;` (с `IF NOT EXISTS` защитой).
4. **Пост-миграционная верификация:**
   - Проверить `SELECT count(*) FROM products; SELECT count(*) FROM users; SELECT count(*) FROM orders;`
   - Проверить `/health/ready` (`database.status === "connected"`).
