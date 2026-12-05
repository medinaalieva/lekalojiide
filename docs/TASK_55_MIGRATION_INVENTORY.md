# TASK 55 — PRISMA MIGRATION INVENTORY

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Режим проверки:** Read-Only Audit (SQL-файлы и схема не изменялись).

---

## 1. Полная таблица всех SQL-файлов миграций в репозитории (`9` файлов)

| Migration | Location | Prisma recognized | Dependencies | Risk |
| --- | --- | --- | --- | --- |
| `0_init` | `prisma/migrations/0_init/migration.sql` | **YES** | Нет (базовая схема) | **LOW** (на чистой БД) / **HIGH** (если Production БД создана через `db push` без `_prisma_migrations`) |
| `20261204174200_task_48_full_bundle_all` | `prisma/migrations/20261204174200_task_48_full_bundle_all/migration.sql` | **YES** | `0_init` (`cart_items`, `order_items`, `products`) | **LOW** (идемпотентна, `IF NOT EXISTS`, без destructive SQL) |
| `manual_password_reset_tokens.sql` | `prisma/migrations/manual_password_reset_tokens.sql` | **NO** (плоский файл) | `0_init` (`users`) | **HIGH** (игнорируется `prisma migrate deploy`) |
| `stage_5_24_heights_and_formats.sql` | `prisma/migrations/stage_5_24_heights_and_formats.sql` | **NO** (плоский файл) | `0_init` (`heights`, `formats`) | **HIGH** (игнорируется `prisma migrate deploy`) |
| `stage_5_26_discount_from.sql` | `prisma/migrations/stage_5_26_discount_from.sql` | **NO** (плоский файл) | `0_init` (`products`) | **HIGH** (игнорируется `prisma migrate deploy`) |
| `stage_7_cad_and_3d_models.sql` | `prisma/migrations/stage_7_cad_and_3d_models.sql` | **NO** (плоский файл) | `0_init` (`products`, `product_variants`) | **HIGH** (игнорируется `prisma migrate deploy`) |
| `stage_7_1_cad_studio_annotations.sql` | `prisma/migrations/stage_7_1_cad_studio_annotations.sql` | **NO** (плоский файл) | `stage_7_cad_and_3d_models.sql` (`product_technical_drawings`) | **HIGH** (зависит от плоского файла Stage 7, игнорируется Prisma) |
| `stage_8_production_ready_files.sql` | `prisma/migrations/stage_8_production_ready_files.sql` | **NO** (плоский файл) | `0_init` + `stage_7_cad_and_3d_models.sql` (`product_models_3d`, `products`, `file_versions`) | **HIGH** (игнорируется Prisma + расхождение дефолта `is_verified DEFAULT true` vs `false` в `schema.prisma`) |
| `stage_19_measurement_profiles.sql` | `prisma/migrations/stage_19_measurement_profiles.sql` | **NO** (плоский файл) | `0_init` (`users`, `garment_projects`) | **HIGH** (игнорируется Prisma + `gen_random_uuid()` default drift) |

---

## 2. Детальный разбор 7 плоских SQL-файлов этапов 5–19

1. **`manual_password_reset_tokens.sql`:** создаёт `password_reset_tokens` (`IF NOT EXISTS`), уникальный индекс `token_hash`, индекс `user_id`, FK на `users(id)`. Destructive SQL: нет. Повторное применение: безопасно. В `schema.prisma`: **используется**.
2. **`stage_5_24_heights_and_formats.sql`:** добавляет `min_height`, `max_height`, `is_active`, `created_at`, `updated_at` в `heights` и `max_print_width`, `is_active`, `created_at`, `updated_at` в `formats` (`IF NOT EXISTS`). Destructive SQL: нет. Повторное применение: безопасно. В `schema.prisma`: **используется**.
3. **`stage_5_26_discount_from.sql`:** добавляет `discount_from TIMESTAMPTZ` в `products` (`IF NOT EXISTS`). Destructive SQL: нет. Повторное применение: безопасно. В `schema.prisma`: **используется**.
4. **`stage_7_cad_and_3d_models.sql`:** создаёт `product_technical_drawings` и `product_models_3d` (`IF NOT EXISTS`), индексы `product_id`, FK на `products(id)` (`ON DELETE CASCADE`) и `product_variants(id)` (`ON DELETE SET NULL`). Destructive SQL: нет. Повторное применение: безопасно. В `schema.prisma`: **используется**.
5. **`stage_7_1_cad_studio_annotations.sql`:** добавляет `annotations_json`, `version`, `status`, `composite_image_url` в `product_technical_drawings`; создаёт `product_technical_drawing_versions` (`IF NOT EXISTS`), индексы и FK. Destructive SQL: нет. Повторное применение: безопасно. В `schema.prisma`: **используется**.
6. **`stage_8_production_ready_files.sql`:** добавляет `is_demo` в `product_models_3d`, `readiness_status` в `products`, `is_verified` (**`DEFAULT true`**!), `pdf_page_count`, `pdf_version` в `file_versions`. Destructive SQL: нет. В `schema.prisma`: **используется**, но `is_verified` в `schema.prisma` имеет `@default(false)` (расхождение дефолта!).
7. **`stage_19_measurement_profiles.sql`:** создаёт `measurement_profiles` и `measurement_profile_history`, добавляет `measurement_profile_id` + FK в `garment_projects`. Destructive SQL: нет. Повторное применение: безопасно. В `schema.prisma`: **используется**.

---

## 3. Проверка на destructive SQL

Автоматическое сканирование всех 9 файлов в `prisma/migrations/` на `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DELETE FROM`: **`0` деструктивных команд** (единственное совпадение — комментарий в шапке `task_48_full_bundle_all/migration.sql`).
