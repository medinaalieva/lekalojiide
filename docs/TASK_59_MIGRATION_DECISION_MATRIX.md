# TASK 59 — MIGRATION DECISION MATRIX AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Артефакт:** `docs/production-evidence/05_migration_decision_matrix.md`

---

## Ключевые правила матрицы решений

- Покрыты все **11 канонических миграций** по 6 состояниям (`Already applied & MATCH`, `Checksum MISMATCH`, `Manually applied outside Prisma`, `Not applied`, `Failed / Incomplete`, `Unknown`).
- `MATCH` — необходимое, но не достаточное условие (нужны схема + backup/PITR).
- `CHECKSUM MISMATCH` и `Failed / Incomplete` → немедленная остановка и расследование.
- `NOT APPLIED` не даёт автоматического права на `deploy` без проверки фактической схемы, репетиции на staging и явного согласования.
- `prisma migrate resolve --applied` допустим только после 100% документального подтверждения фактических объектов БД и репетиции на staging; использование `resolve` для сокрытия неизвестной истории запрещено.
