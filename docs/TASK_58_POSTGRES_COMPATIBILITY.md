# TASK 58 — POSTGRESQL & PRISMA COMPATIBILITY AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`

---

## 1. Версии и совместимость

| Компонент | Локальная среда | Production |
| --- | --- | --- |
| PostgreSQL version | `PostgreSQL 16.15` (проверено) | **`NOT VERIFIED`** (требуется PostgreSQL `>= 13`, рекомендуется `15`/`16`) |
| Prisma CLI (`prisma`) | `^5.22.0` (`5.22.0`) | `5.22.0` (из `package-lock.json`) |
| Prisma Client (`@prisma/client`) | `^5.22.0` (`5.22.0`) | `5.22.0` |
| Binary targets | `["native", "linux-musl-openssl-3.0.x"]` | Совместимо с Alpine Linux контейнером (`Dockerfile`) |

---

## 2. Проверка SQL-функций и расширений PostgreSQL в 11 миграциях

- **`CREATE EXTENSION`:** **`0`** вызовов во всех 11 миграциях (внешние расширения вроде `uuid-ossp` или `pgcrypto` **не требуются**).
- **Используемая встроенная функция:** `gen_random_uuid()` (используется в 5 строках миграций #2, #5, #6, #9). Начиная с **PostgreSQL 13**, `gen_random_uuid()` встроена в ядро PostgreSQL без расширений. Если на Production вдруг используется PostgreSQL `< 13`, потребуется расширение `pgcrypto` (но Neon/Supabase/современный managed Postgres используют PG 15/16+).
- **Использованные SQL-конструкции:** `DO $$ ... END $$`, `ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `CREATE UNIQUE INDEX ... WHERE ...`, `ALTER TYPE ... ADD VALUE` — полностью поддерживаются PostgreSQL 13–17.
