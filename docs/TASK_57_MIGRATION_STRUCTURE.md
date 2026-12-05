# TASK 57 — CANONICAL PRISMA MIGRATION STRUCTURE

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`

---

## 1. Итоговая последовательность 11 канонических миграций

1. `0_init/migration.sql` — неизменная базовая схема (23 таблицы).
2. `20261126100100_manual_password_reset_tokens/migration.sql` — точная копия `manual_password_reset_tokens.sql`.
3. `20261126100200_stage_5_24_heights_and_formats/migration.sql` — копия `stage_5_24_heights_and_formats.sql` с удалённым legacy-блоком `IF current_database() != 'lekalo_test' THEN RAISE EXCEPTION` (обоснование: этот блок делал невозможным `prisma migrate deploy` на любой БД, кроме `lekalo_test`).
4. `20261126100300_stage_5_26_discount_from/migration.sql` — точная копия `stage_5_26_discount_from.sql`.
5. `20261126220500_stage_7_cad_and_3d_models/migration.sql` — точная копия `stage_7_cad_and_3d_models.sql`.
6. `20261126235400_stage_7_1_cad_studio_annotations/migration.sql` — точная копия `stage_7_1_cad_studio_annotations.sql`.
7. `20261127004000_stage_8_production_ready_files/migration.sql` — точная копия `stage_8_production_ready_files.sql`.
8. `20261128120000_stages_6_to_15_homepage_and_cad_constructor/migration.sql` — сгенерировано командой `npx prisma migrate diff` против `schema.prisma` коммита `a6a4125` (Stage 15.5) с удалением `DROP TABLE/CONSTRAINT password_reset_tokens` (0 деструктивных операций; создаёт 13 недостающих таблиц Homepage/CAD Constructor, `Role.CONSTRUCTOR`, `products.bundle_price`, снимает unique на `purchase_entitlements.order_item_id`).
9. `20261201141500_stage_19_measurement_profiles/migration.sql` — точная копия `stage_19_measurement_profiles.sql` (теперь выполняется ПОСЛЕ создания `garment_projects` в #8!).
10. `20261204174200_task_48_full_bundle_all/migration.sql` — неизменная миграция TASK 48 (Bundle ALL).
11. `20261204185800_task_57_reconcile_is_verified_default/migration.sql` — неразрушающее выравнивание `file_versions.is_verified SET DEFAULT false` (синхронизировано с `@default(false)` в `prisma/schema.prisma`) + `DROP DEFAULT` на `measurement_profiles.id` и `measurement_profile_history.id` (устраняет 2 drift из TASK 55).
