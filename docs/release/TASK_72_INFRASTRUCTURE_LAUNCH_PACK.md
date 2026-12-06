# TASK 72 — Infrastructure Launch Pack

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**Основание:** `TASK_64_DBA_HANDOFF.md`, `TASK_65_R2_DEVOPS_HANDOFF.md`, `TASK_68_COMMERCIAL_LAUNCH_CHECKLIST.md`.  
**Режим:** Планирование и спецификация для DBA и DevOps (подключения к Production и изменения настроек не выполнялись).

---

## 1. Инфраструктурная матрица готовности

| Раздел | Конкретные требования к Production | Исполнитель | Обязательное доказательство (Evidence) |
|---|---|---|---|
| **Production PostgreSQL** | PostgreSQL `16.x` (мин. `14+`), `gen_random_uuid()`, схема `public`, 43 таблицы, выделенная роль приложения | **DBA** | Вывод `docs/production-evidence/01_production_readonly_audit.sql` (`CHECK_1..CHECK_10`) |
| **Migration Reconciliation** | Сверка `_prisma_migrations` с 11 SHA-256 checksums (`02_migration_checksum_manifest.md`), отсутствие `CHECKSUM MISMATCH` / `FAILED`; репетиция `resolve`/`deploy` на staging | **DBA** | Заполненная форма `TASK_64_DBA_HANDOFF.md` + лог успешного staging-прогона |
| **Backup / PITR** | Включён PITR (окно ≥ 7 дней) + свежий full snapshot / `pg_dump` (< 1 ч до окна миграции) | **DBA** | Заполненный `03_backup_pitr_evidence.md` с UTC timestamp и параметрами retention |
| **Restore Drill** | Успешное восстановление последнего backup на изолированную staging/временную БД с проверкой целостности таблиц | **DBA** | Дата UTC, протокол/тикет restore drill и письменное `DBA approval` |
| **Cloudflare R2 Buckets** | 2 Production-бакета **без суффикса `-dev`**: `lekalojiide-pattern-files` (строго **PRIVATE**, без Public Access/r2.dev) и `lekalojiide-product-images` (Public CDN) | **DevOps** | `HeadBucket` 200 для обоих бакетов + негативный анонимный GET 403/404 на `pattern` |
| **R2 CDN (`R2_PUBLIC_IMAGES_BASE_URL`)** | Выделенный HTTPS Custom Domain на `images`-бакете, `Cache-Control: public, max-age=31536000, immutable` для статики | **DevOps** | `curl -I` 200 OK по HTTPS Custom Domain |
| **R2 CORS & Backend CORS** | На `images`-бакете `GET`/`HEAD` с боевого домена фронтенда; на Backend `ALLOWED_ORIGINS` без `localhost`/`127.0.0.1`/`*` | **DevOps** | Конфиг CORS бакета + проверка `OPTIONS` с боевого Origin |
| **R2 API Credentials** | Отдельный Production R2 API Token (`Object Read & Write` только на 2 Prod-бакета), `STORAGE_DRIVER=r2`, все 7 env-переменных в менеджере секретов (без публикации значений) | **DevOps** | Подтверждение наличия 7 переменных + успешный синтетический smoke-тест (`Cache-Control: private, no-store, max-age=0`) |
| **Email (`RESEND_API_KEY`) & Sender Domain** | Настроен боевой `RESEND_API_KEY`, верифицирован домен отправителя (`MAIL_FROM`) с DNS SPF/DKIM/DMARC | **DevOps** | Статус `Verified` в панели Resend + подтверждённая доставка тестового письма (не в спам / не bounce) |
| **Health Checks** | Оркестратор / хостинг опрашивает `GET /health` (liveness) и `GET /health/ready` (readiness с проверкой PostgreSQL) | **DevOps** | HTTP `200 OK` на обоих endpoints в staging/prod |
| **Logging & Monitoring** | Структурированные логи без утечки секретов/токенов/PII, алерты на 5xx, ошибки webhook, падения `/health/ready` и ошибки Resend/R2 | **DevOps** | Скриншот/подтверждение настроенных алертов и ротации логов |
| **Rollback Strategy** | Документированный откат: (1) откат контейнера Backend и деплоя Vercel на предыдущий релиз; (2) для БД — восстановление через PITR/pre-migration snapshot (без разрушительного `migrate reset`); (3) аварийное снятие товара с витрины / Purchase Guard | **DBA + DevOps** | Подтверждённый регламент отката, проверенный в рамках staging restore drill |
