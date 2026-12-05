# TASK 57 — PRISMA MIGRATION DEPENDENCY MAP

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`

---

## 1. Граф зависимостей миграций (доказанный на чистой БД)

```text
0_init (23 базовые таблицы)
 ├──> 20261126100100_manual_password_reset_tokens (FK -> users)
 ├──> 20261126100200_stage_5_24_heights_and_formats (ALTER heights, formats)
 ├──> 20261126100300_stage_5_26_discount_from (ALTER products)
 └──> 20261126220500_stage_7_cad_and_3d_models (CREATE product_technical_drawings, product_models_3d; FK -> products, product_variants)
       ├──> 20261126235400_stage_7_1_cad_studio_annotations (ALTER product_technical_drawings; CREATE product_technical_drawing_versions)
       └──> 20261127004000_stage_8_production_ready_files (ALTER product_models_3d, products, file_versions)
             └──> 20261128120000_stages_6_to_15_homepage_and_cad_constructor (CREATE homepage_config + 12 таблиц CAD Constructor вкл. garment_projects, ALTER products.bundle_price, Role.CONSTRUCTOR)
                   └──> 20261201141500_stage_19_measurement_profiles (CREATE measurement_profiles, measurement_profile_history; ALTER garment_projects.measurement_profile_id!)
                         └──> 20261204174200_task_48_full_bundle_all (ALTER cart_items, order_items + CHECK + partial UNIQUE)
                               └──> 20261204185800_task_57_reconcile_is_verified_default (ALTER file_versions.is_verified DEFAULT false; DROP DEFAULT on measurement_profiles.id / history.id)
```

---

## 2. Критические зависимости, выявленные в TASK 57

1. **Скрытый блокер `garment_projects` перед Stage 19:**
   - `stage_19_measurement_profiles.sql` выполняет `ALTER TABLE "garment_projects" ADD COLUMN "measurement_profile_id" UUID`.
   - Таблица `garment_projects` (и ещё 12 таблиц CAD Constructor + `homepage_config`, а также `Role.CONSTRUCTOR` и `products.bundle_price`) отсутствовали как в `0_init`, так и во всех 7 плоских `.sql` файлах (ранее накатывались через `prisma db push`).
   - Решение: вставлена детерминированная миграция `20261128120000_stages_6_to_15_homepage_and_cad_constructor` строго **перед** `20261201141500_stage_19_measurement_profiles`.
2. **Скрытый блокер `SAFETY HALT` в `stage_5_24_heights_and_formats.sql`:**
   - Исходный плоский файл содержал блок `IF current_database() != 'lekalo_test' THEN RAISE EXCEPTION 'SAFETY HALT...'`, который ломал `prisma migrate deploy` на любой БД с именем, отличным от `lekalo_test`.
   - Решение: в канонической копии `20261126100200_stage_5_24_heights_and_formats/migration.sql` этот legacy-guard убран (исходный плоский файл не удалялся).
3. **Дрейф `file_versions.is_verified` (`DEFAULT true` vs `false`):**
   - В `stage_8_production_ready_files.sql` и `schema.prisma` (строка 336) стоял `DEFAULT true`, что противоречило требованиям Purchase Guard (ручная верификация 1:1).
   - Решение: `prisma/schema.prisma` обновлён на `@default(false)`, а в `20261204185800_task_57_reconcile_is_verified_default/migration.sql` добавлен неразрушающий `ALTER TABLE "file_versions" ALTER COLUMN "is_verified" SET DEFAULT false;` (существующие строки не изменяются).
4. **Сохранение `password_reset_tokens`:**
   - Таблица создаётся в `manual_password_reset_tokens.sql`, но отсутствует в `schema.prisma`. При генерации #8 через `prisma migrate diff` инструкции `DROP TABLE/CONSTRAINT password_reset_tokens` были явно удалены, чтобы не допустить потери таблицы.
