# LEKALO ZHIIDE — Production Backup & PITR Evidence Checklist

**Важно:**
- Не включать секреты, пароли, connection strings и персональные данные пользователей.
- Наличие backup-файла **НЕ является** достаточным доказательством возможности восстановления — требуется документальное подтверждение успешного **restore drill** на изолированной staging-копии!

| Параметр подтверждения | Текущий статус | Значение (заполняется владельцем Production) |
| --- | --- | --- |
| Database provider (Neon / Supabase / Managed PG) | `NOT VERIFIED` | `[PENDING]` |
| Backup type (logical `pg_dump` / snapshot / WAL) | `NOT VERIFIED` | `[PENDING]` |
| Last successful backup timestamp (UTC) | `NOT VERIFIED` | `[PENDING]` |
| Backup retention (дни) | `NOT VERIFIED` | `[PENDING]` |
| PITR enabled (`YES` / `NO`) | `NOT VERIFIED` | `[PENDING]` |
| PITR recovery window (часы/дни) | `NOT VERIFIED` | `[PENDING]` |
| Restore procedure (ссылка на регламент) | `NOT VERIFIED` | `[PENDING]` |
| Last successful restore drill (дата UTC) | `NOT VERIFIED` | `[PENDING]` |
| Restore drill target environment (только staging/temp) | `NOT VERIFIED` | `[PENDING]` |
| Responsible infrastructure owner (имя/роль) | `NOT VERIFIED` | `[PENDING]` |
| Evidence link or reference (номер тикета / скриншот панели) | `NOT VERIFIED` | `[PENDING]` |
