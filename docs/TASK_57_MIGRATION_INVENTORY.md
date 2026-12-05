# TASK 57 — PRISMA MIGRATION INVENTORY

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**`migration_lock.toml`:** `provider = "postgresql"`

---

## 1. Полная инвентаризация `prisma/migrations/` после TASK 57

Все **7 исходных плоских `.sql` файлов сохранены без удаления** (в соответствии с запретом TASK 57), а Prisma теперь распознаёт **11 канонических migration directories**:

| # | Каноническая директория Prisma (`prisma/migrations/<dir>/migration.sql`) | Источник / Происхождение | Распознаётся `prisma migrate deploy` |
| --- | --- | --- | --- |
| 1 | `0_init` | Существующая базовая миграция (`783a95b`, 23 таблицы) | **YES** |
| 2 | `20261126100100_manual_password_reset_tokens` | Из `manual_password_reset_tokens.sql` (`c156730`) | **YES** |
| 3 | `20261126100200_stage_5_24_heights_and_formats` | Из `stage_5_24_heights_and_formats.sql` (`c156730`, снят legacy guard `current_database() != 'lekalo_test'`) | **YES** |
| 4 | `20261126100300_stage_5_26_discount_from` | Из `stage_5_26_discount_from.sql` (`c156730`) | **YES** |
| 5 | `20261126220500_stage_7_cad_and_3d_models` | Из `stage_7_cad_and_3d_models.sql` (`c0203fa`) | **YES** |
| 6 | `20261126235400_stage_7_1_cad_studio_annotations` | Из `stage_7_1_cad_studio_annotations.sql` (`03e868f`) | **YES** |
| 7 | `20261127004000_stage_8_production_ready_files` | Из `stage_8_production_ready_files.sql` (`12f74bf`) | **YES** |
| 8 | `20261128120000_stages_6_to_15_homepage_and_cad_constructor` | **Новая reconciliation-миграция** (`prisma migrate diff` к коммиту `a6a4125`: 13 таблиц Homepage + CAD Constructor, enum `Role.CONSTRUCTOR`, `products.bundle_price`, снятие unique на `purchase_entitlements.order_item_id`, без `DROP TABLE password_reset_tokens`) | **YES** |
| 9 | `20261201141500_stage_19_measurement_profiles` | Из `stage_19_measurement_profiles.sql` (`1879c36`) | **YES** |
| 10 | `20261204174200_task_48_full_bundle_all` | Существующая миграция TASK 48 (Bundle ALL) | **YES** |
| 11 | `20261204185800_task_57_reconcile_is_verified_default` | **Новая reconciliation-миграция** (`file_versions.is_verified DEFAULT false` + снятие DB `gen_random_uuid()` default на `measurement_profiles.id` и `measurement_profile_history.id`) | **YES** |

---

## 2. Сохранённые исходные плоские `.sql` файлы (игнорируются Prisma)

1. `prisma/migrations/manual_password_reset_tokens.sql`
2. `prisma/migrations/stage_5_24_heights_and_formats.sql`
3. `prisma/migrations/stage_5_26_discount_from.sql`
4. `prisma/migrations/stage_7_cad_and_3d_models.sql`
5. `prisma/migrations/stage_7_1_cad_studio_annotations.sql`
6. `prisma/migrations/stage_8_production_ready_files.sql`
7. `prisma/migrations/stage_19_measurement_profiles.sql`
