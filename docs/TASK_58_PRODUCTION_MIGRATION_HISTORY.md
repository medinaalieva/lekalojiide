# TASK 58 — PRODUCTION MIGRATION HISTORY & CANONICAL CHECKSUMS

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Статус Production `_prisma_migrations`:** **`UNKNOWN / NOT VERIFIED`**

---

## 1. Эталонная цепочка 11 миграций и их SHA-256 Checksums (для сверки с Production)

| # | Migration Name | SHA-256 Checksum (`migration.sql`) | Статус в Production |
| --- | --- | --- | --- |
| 1 | `0_init` | `1447634e0d0382b4f663c13fd5dcb6acad557f9eba8ff5beae4b7d77f4bb3ac6` | `UNKNOWN / NOT VERIFIED` |
| 2 | `20261126100100_manual_password_reset_tokens` | `8973fffc9539a8c1d3f0f8c42e3d7dcccce4ed6e30b3a6ad75c46814b3aa300c` | `UNKNOWN / NOT VERIFIED` |
| 3 | `20261126100200_stage_5_24_heights_and_formats` | `ef1c57bf69635940b018c5fb42aeb089fb2c361b189d624cb83ae49c4c61575a` | `UNKNOWN / NOT VERIFIED` |
| 4 | `20261126100300_stage_5_26_discount_from` | `431ba6ac3b8e45d533baee03299c3325ec39d0238e2ade5bee11628f7c4b4d42` | `UNKNOWN / NOT VERIFIED` |
| 5 | `20261126220500_stage_7_cad_and_3d_models` | `3fd9ef7a0bc38333447dea91ceb8c4587c44861db2cf522f6ed4431c206a33dc` | `UNKNOWN / NOT VERIFIED` |
| 6 | `20261126235400_stage_7_1_cad_studio_annotations` | `bbae85fd169534d3e564556e0dbdeea3d1af984fd4b62a6de7d317de76e9ba5f` | `UNKNOWN / NOT VERIFIED` |
| 7 | `20261127004000_stage_8_production_ready_files` | `76144feec1aec8fdbed275ac7f87449fa0bae85d7273671013969db3ebdc4143` | `UNKNOWN / NOT VERIFIED` |
| 8 | `20261128120000_stages_6_to_15_homepage_and_cad_constructor` | `957605c39f68220b5de23a662acce5d382c78ee86979882f35757eaafead9fc` | `UNKNOWN / NOT VERIFIED` |
| 9 | `20261201141500_stage_19_measurement_profiles` | `c59e4b7b87d4f7c2afaa404e0ea1cbdefec128c675985ae22a248fabe330b12b` | `UNKNOWN / NOT VERIFIED` |
| 10 | `20261204174200_task_48_full_bundle_all` | `ed3abb125d8486dd06aa3ad0bee08090a8e720bcd0b22c8d3c702e1fb8e3d75c` | `UNKNOWN / NOT VERIFIED` |
| 11 | `20261204185800_task_57_reconcile_is_verified_default` | `9ed741971439c24aaceeaf7b0357781c8ed36b01a506ffd1626476e4f3298ff9` | `UNKNOWN / NOT VERIFIED` |

- `prisma/schema.prisma`: валидна (`npx prisma validate` → **PASS**), без незапланированных изменений после TASK 57.
- `prisma/migrations/migration_lock.toml`: `provider = "postgresql"`.
- Все 11 директорий присутствуют в правильной хронологической последовательности.
