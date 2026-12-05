# TASK 57 — PRODUCTION MIGRATION RECONCILIATION PLAN

**Проект:** LEKALO ZHIIDE  
**Статус документа:** Безопасный регламент будущего обновления Production PostgreSQL (**ни одно действие из этого плана в рамках TASK 57 не выполнялось**).

---

## 1. Обязательные предусловия (Backup & PITR)

1. Подтвердить активный автоматический backup / PITR в панели провайдера Production PostgreSQL.
2. Снять свежий логический бэкап `pg_dump --format=custom --no-owner` перед началом окна обслуживания.
3. Проверить восстановление этого дампа на отдельной staging/временной БД.
4. Убедиться, что `RUN_MIGRATIONS=false` на всех runtime-репликах backend (исключить параллельный запуск миграций).
5. Получить отдельное письменное разрешение владельца проекта.

---

## 2. Read-only инспекция Production DB перед любым действием

Выполнить **только `SELECT`** на Production DB:
1. Сверить `_prisma_migrations` (`migration_name`, `finished_at`, `rolled_back_at`) — ожидаемо увидеть `0_init` (или пустую таблицу, если Production создавался через `db push`).
2. Проверить фактическое наличие объектов каждой из 11 миграций в `information_schema.tables` / `information_schema.columns`:
   - `20261126100100_manual_password_reset_tokens` → таблица `password_reset_tokens`
   - `20261126100200_stage_5_24_heights_and_formats` → `heights.min_height`, `formats.max_print_width`
   - `20261126100300_stage_5_26_discount_from` → `products.discount_from`
   - `20261126220500_stage_7_cad_and_3d_models` → `product_technical_drawings`, `product_models_3d`
   - `20261126235400_stage_7_1_cad_studio_annotations` → `product_technical_drawing_versions`
   - `20261127004000_stage_8_production_ready_files` → `products.readiness_status`, `file_versions.is_verified`
   - `20261128120000_stages_6_to_15_homepage_and_cad_constructor` → `homepage_config`, `garment_projects`, `raw_pattern_assets`, `products.bundle_price`
   - `20261201141500_stage_19_measurement_profiles` → `measurement_profiles`, `garment_projects.measurement_profile_id`
   - `20261204174200_task_48_full_bundle_all` → `cart_items.is_full_bundle`, `order_items.is_full_bundle`
   - `20261204185800_task_57_reconcile_is_verified_default` → `file_versions.is_verified` default = `false`

---

## 3. Правила применения `prisma migrate resolve --applied`

- **Когда допустимо:** ТОЛЬКО для тех конкретных миграций из списка #1–#9, по которым read-only инспекция (Шаг 2) **доказала 100% наличие всех их таблиц, колонок и индексов** в Production DB (потому что они применялись ранее вручную / через `db push`), и **только после** успешной репетиции ровно той же последовательности команд на staging-копии Production DB!
- **Когда категорически запрещено:**
  - Если хотя бы одна таблица/колонка миграции отсутствует или имеет несовместимый тип в Production DB.
  - Если состояние Production DB не проверено (никогда не помечать миграцию применённой «вслепую»).
  - Для новых неприменённых миграций (`20261204174200_task_48_full_bundle_all` и `20261204185800_task_57_reconcile_is_verified_default`) — они должны применяться штатным `npx prisma migrate deploy` через `DIRECT_URL`!

---

## 4. Выполнение и план восстановления при ошибке

1. Отрепетировать точную последовательность (`resolve --applied` для подтверждённых исторических + `prisma migrate deploy` для новых) на staging-копии Production DB.
2. В окне обслуживания выполнить последовательность на Production DB через `DIRECT_URL` одним выделенным процессом, проверить `npx prisma migrate status` (`Database schema is up to date!`) и smoke-проверки `/health/ready`.
3. **План отката при ошибке:** остановить деплой новых реплик, **НЕ** запускать `prisma migrate reset`, восстановить Production DB из pre-migration снапшота / `pg_dump`.
