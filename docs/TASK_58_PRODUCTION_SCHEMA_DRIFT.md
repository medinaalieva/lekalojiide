# TASK 58 — PRODUCTION SCHEMA DRIFT AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Статус Production Schema Drift:** **`NOT VERIFIED`** (нет read-only доступа к Production PostgreSQL)

---

## 1. Контрольный список объектов для read-only сверки на Production DB

Владельцу инфраструктуры необходимо выполнить только `SELECT` запросы к системным каталогам Production DB (`pg_tables`, `information_schema.columns`, `pg_indexes`, `pg_constraint`) и сверить с эталоном из чистого TASK 57 теста (`43` таблицы в `public`):
1. **43 ожидаемые таблицы** (`41` модель `schema.prisma` + `password_reset_tokens` + `_prisma_migrations`).
2. **Таблицы, которые могли быть созданы через прежний `prisma db push` вне `_prisma_migrations`:** `homepage_config`, `garment_projects`, `pattern_pieces`, `avatar_profiles`, `fabric_materials`, `seam_connections`, `pattern_templates`, `constructor_audit_logs`, `grading_rules`, `graded_piece_revisions`, `simulation_runs`, `physical_calibration_records`, `raw_pattern_assets`, `measurement_profiles`, `measurement_profile_history`, `product_technical_drawings`, `product_technical_drawing_versions`, `product_models_3d`, `password_reset_tokens`.
3. **Bundle ALL поля и ограничения:** `cart_items.is_full_bundle`, `cart_items.product_id`, nullable `cart_items.product_variant_id`, `cart_items_bundle_integrity_check`, `cart_items_cart_product_full_bundle_key`, `order_items.is_full_bundle`, `order_items.product_id`, nullable `order_items.product_variant_id`, `order_items_bundle_integrity_check`.
4. **Дефолт верификации:** `file_versions.is_verified` (`column_default` → ожидается `false` после миграции #11).
