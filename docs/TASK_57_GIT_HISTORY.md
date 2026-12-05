# TASK 57 — GIT HISTORY & ORIGIN OF SQL MIGRATIONS

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`

---

## 1. Хронология появления миграций в Git (`git log --stat -- prisma/migrations/`)

| Коммит | Сообщение коммита | Файлы в `prisma/migrations/` |
| --- | --- | --- |
| `783a95b` | `chore: initial project setup` | `0_init/migration.sql` (507 строк), `migration_lock.toml` |
| `c156730` | `feat(release): publish complete accepted LEKALO ZHIIDE platform (Stages 4.7 - 5.33)` | `manual_password_reset_tokens.sql`, `stage_5_24_heights_and_formats.sql`, `stage_5_26_discount_from.sql` |
| `c0203fa` | `feat(stage-7): CAD patterns multi-view lightbox and interactive 3D garment viewer` | `stage_7_cad_and_3d_models.sql` |
| `03e868f` | `feat(cad-studio): complete Stage 7.1 in-browser CAD Annotation Studio and 3D pilot audit` | `stage_7_1_cad_studio_annotations.sql` |
| `12f74bf` | `feat(stage-8): production-ready pattern verification, readiness matrix and 3d model separation` | `stage_8_production_ready_files.sql` |
| `1879c36` | `feat(db): add MeasurementProfile schema and Stage 19 migration` | `stage_19_measurement_profiles.sql` |

---

## 2. Хронология изменений `prisma/schema.prisma` без SQL-миграций

Коммиты, в которых добавлялись таблицы в `schema.prisma`, но не создавались файлы в `prisma/migrations/` (накатывались вручную / через `prisma db push`):
- `e412606` — `feat(homepage): add dynamic homepage content management and admin editor (Stage 6.6)` → `homepage_config`
- `012d15a` — `feat(constructor): implement universal 2D/3D pattern constructor workspace, geometry engine, and exporters` → `garment_projects`, `pattern_pieces`, `avatar_profiles`, `fabric_materials`, `seam_connections`, `pattern_templates`, `constructor_audit_logs`
- `c35d122` — `feat(constructor): implement real vector grading, size revisions, export blocking, and 3D simulation architecture` → `grading_rules`, `graded_piece_revisions`, `simulation_runs`
- `e923f22` — `feat(constructor): stage 15.3 professional grading validation & real pattern acceptance gatekeeper` → `physical_calibration_records`
- `a6a4125` — `feat(constructor): stage 15.5 real pattern intake, master bom, and production readiness` → `raw_pattern_assets`

Удалений migration directories в Git history не обнаружено.
