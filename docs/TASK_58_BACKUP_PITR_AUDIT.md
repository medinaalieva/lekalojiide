# TASK 58 — PRODUCTION BACKUP & PITR VERIFICATION

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Статус:** **`BACKUP NOT VERIFIED`**

---

## Матрица подтверждения резервного копирования

| Требование | Статус | Что требуется от владельца Production |
| --- | --- | --- |
| Наличие актуального Production backup | **`BACKUP NOT VERIFIED`** | Подтвердить в панели провайдера БД (Neon / Supabase / managed PG) |
| Время последнего успешного backup | **`BACKUP NOT VERIFIED`** | Зафиксировать дату/время последнего успешного снапшота |
| Retention period | **`BACKUP NOT VERIFIED`** | Подтвердить срок хранения (рекомендуется `>= 7–30` дней) |
| Point-in-Time Recovery (PITR) | **`BACKUP NOT VERIFIED`** | Подтвердить активность PITR и окно восстановления |
| Наличие restore procedure и ответственного | **`BACKUP NOT VERIFIED`** | Назначить ответственного и зафиксировать команду восстановления |
| Дата последнего restore drill | **`BACKUP NOT VERIFIED`** | Провести тестовое восстановление свежего `pg_dump` на изолированной staging DB перед окном миграции |
