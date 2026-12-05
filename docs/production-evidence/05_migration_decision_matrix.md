# LEKALO ZHIIDE — Production Migration Decision Matrix (11 Migrations)

## Общие жёсткие правила принятия решений

1. **`MATCH`** — необходимое, но **не достаточное** условие (дополнительно требуется сверка фактической схемы `CHECK_5..CHECK_8` и подтверждённый backup/PITR).
2. **`CHECKSUM MISMATCH`** — **НЕМЕДЛЕННАЯ ОСТАНОВКА** и расследование diff между применённым и локальным SQL. `prisma migrate deploy` запрещён.
3. **`NOT APPLIED`** — **не означает** автоматическое разрешение на `deploy`: сначала нужно проверить, не применялись ли объекты миграции вручную (`CHECK_5..CHECK_8`), отрепетировать на staging и получить явное согласование.
4. **`Manually applied outside Prisma history`** — требует 100% документальной сверки всех таблиц, колонок, типов, индексов и constraints данной миграции.
5. **`prisma migrate resolve --applied`** — допустим **ТОЛЬКО** после 100% документального подтверждения фактического состояния схемы И успешной репетиции на staging-копии. **Категорически запрещено** использовать `resolve` для сокрытия неизвестной или частично применённой истории.

---

## Матрица решений по каждой из 11 миграций

| # | Migration Name | `Already applied & checksum MATCH` | `Checksum MISMATCH` | `Manually applied outside Prisma` | `Not applied` | `Failed / Incomplete` | `Unknown` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `0_init` | Пропустить (OK) | **STOP & INVESTIGATE** | Сверить все 23 базовые таблицы → staging → `resolve --applied` | Только для чистой БД | **STOP & INVESTIGATE** | **BLOCKED** |
| 2 | `20261126100100_manual_password_reset_tokens` | Пропустить (OK) | **STOP & INVESTIGATE** | Сверить `password_reset_tokens` + индексы + FK → staging → `resolve --applied` | Рассмотреть к `deploy` после staging | **STOP & INVESTIGATE** | **BLOCKED** |
| 3 | `20261126100200_stage_5_24_heights_and_formats` | Пропустить (OK) | **STOP & INVESTIGATE** | Сверить колонки `heights`/`formats` → staging → `resolve --applied` | Рассмотреть к `deploy` после staging | **STOP & INVESTIGATE** | **BLOCKED** |
| 4 | `20261126100300_stage_5_26_discount_from` | Пропустить (OK) | **STOP & INVESTIGATE** | Сверить `products.discount_from` → staging → `resolve --applied` | Рассмотреть к `deploy` после staging | **STOP & INVESTIGATE** | **BLOCKED** |
| 5 | `20261126220500_stage_7_cad_and_3d_models` | Пропустить (OK) | **STOP & INVESTIGATE** | Сверить `product_technical_drawings` и `product_models_3d` → staging → `resolve --applied` | Рассмотреть к `deploy` после staging | **STOP & INVESTIGATE** | **BLOCKED** |
| 6 | `20261126235400_stage_7_1_cad_studio_annotations` | Пропустить (OK) | **STOP & INVESTIGATE** | Сверить `product_technical_drawing_versions` и 4 колонки чертежей → staging → `resolve --applied` | Рассмотреть к `deploy` после staging | **STOP & INVESTIGATE** | **BLOCKED** |
| 7 | `20261127004000_stage_8_production_ready_files` | Пропустить (OK) | **STOP & INVESTIGATE** | Сверить `is_demo`, `readiness_status`, `is_verified`, `pdf_page_count`, `pdf_version` → staging → `resolve --applied` | Рассмотреть к `deploy` после staging | **STOP & INVESTIGATE** | **BLOCKED** |
| 8 | `20261128120000_stages_6_to_15_homepage_and_cad_constructor` | Пропустить (OK) | **STOP & INVESTIGATE** | Сверить все 13 таблиц Homepage/CAD + `Role.CONSTRUCTOR` + `products.bundle_price` → staging → `resolve --applied` | Рассмотреть к `deploy` после staging | **STOP & INVESTIGATE** | **BLOCKED** |
| 9 | `20261201141500_stage_19_measurement_profiles` | Пропустить (OK) | **STOP & INVESTIGATE** | Сверить `measurement_profiles`, `measurement_profile_history`, `garment_projects.measurement_profile_id` → staging → `resolve --applied` | Рассмотреть к `deploy` после staging | **STOP & INVESTIGATE** | **BLOCKED** |
| 10 | `20261204174200_task_48_full_bundle_all` | Пропустить (OK) | **STOP & INVESTIGATE** | Сверить nullable `product_variant_id`, `product_id`, `is_full_bundle`, CHECK и partial UNIQUE → staging → `resolve --applied` | Штатный `prisma migrate deploy` после staging + approval | **STOP & INVESTIGATE** | **BLOCKED** |
| 11 | `20261204185800_task_57_reconcile_is_verified_default` | Пропустить (OK) | **STOP & INVESTIGATE** | Сверить `file_versions.is_verified` default = `false` и `measurement_profiles.id` default = `NULL` → staging → `resolve --applied` | Штатный `prisma migrate deploy` после staging + approval | **STOP & INVESTIGATE** | **BLOCKED** |
