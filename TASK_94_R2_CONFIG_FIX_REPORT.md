# TASK 94 — R2 CONFIGURATION CONSISTENCY FIX REPORT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Дата:** 2026-12-07  
**Статус:** **COMPLETED (PASS)**

---

## 1. Выбранный единый канонический стандарт R2

| Назначение | Каноническая переменная | Совместимый алиас (fallback) | Приоритет | Обязательность в Production |
|---|---|---|---|---|
| Драйвер хранилища | `STORAGE_DRIVER` (`r2`) | — | — | Обязательно (`mock`/`local`/`vfs` запрещены) |
| Account ID | `R2_ACCOUNT_ID` | — | Используется для генерации endpoint, если `R2_ENDPOINT` не задан | Обязателен либо `R2_ENDPOINT`, либо `R2_ACCOUNT_ID` |
| Endpoint S3 API | `R2_ENDPOINT` | — | Приоритетнее `R2_ACCOUNT_ID` | Обязателен либо `R2_ENDPOINT`, либо `R2_ACCOUNT_ID` |
| Access Key ID | `R2_ACCESS_KEY_ID` | — | — | Обязательно |
| Secret Access Key | `R2_SECRET_ACCESS_KEY` | — | — | Обязательно |
| Приватный бакет выкроек | **`R2_PATTERN_BUCKET`** | `R2_BUCKET_PATTERNS` | **Каноническая > Алиас** | Обязательно, суффикс `-dev` запрещён |
| Публичный бакет изображений | **`R2_IMAGES_BUCKET`** | `R2_BUCKET_IMAGES` | **Каноническая > Алиас** | Обязательно, суффикс `-dev` запрещён |
| Публичный CDN URL | **`R2_PUBLIC_IMAGES_URL`** | `R2_PUBLIC_IMAGES_BASE_URL` | **Каноническая > Алиас** | Обязательно (HTTPS Custom Domain) |

### Правило приоритета
- Если задана непустая (после `.trim()`) **каноническая** переменная — всегда используется она.
- **Алиас** используется только как безопасный fallback, если каноническая переменная не задана или содержит только пробелы.
- Защита **fail-closed** в `NODE_ENV=production` действует одинаково строго и для канонических имён, и для алиасов:
  - отсутствие значения → ошибка конфигурации (`R2_CONFIG_INVALID`);
  - имя бакета с суффиксом `-dev` (в канонической переменной **или** в алиасе) → отклоняется;
  - `STORAGE_DRIVER=mock`, `local`, `vfs` или неконфигурированное хранилище в `NODE_ENV=production` → немедленный отказ при старте.

---

## 2. Сверка и внесённые изменения

| Файл | Что сделано |
|---|---|
| `src/config/r2.config.ts` | Добавлен экспортируемый реестр `R2_ENV_CANONICAL_ALIASES` и хелпер `resolveCanonicalOrAlias()`. Обновлены `getR2Config()` и `validateR2Config()` для поддержки алиасов (`R2_BUCKET_PATTERNS`, `R2_BUCKET_IMAGES`, `R2_PUBLIC_IMAGES_BASE_URL`) с приоритетом канонических имён и сохранением fail-closed + запрета `-dev` в Production. |
| `src/modules/storage/storage-admin.controller.ts` | Приведены к единому стандарту `getPatternBucket()` и `getImagesBucket()` (учёт `R2_ACCOUNT_ID` и алиасов `R2_BUCKET_PATTERNS` / `R2_BUCKET_IMAGES`). |
| `src/modules/storage/storage.module.ts` | Согласовано авто-определение R2 по `(R2_ENDPOINT \|\| R2_ACCOUNT_ID) && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY` с сохранением fail-closed `validateStartupConfig()`. |
| `.env.example` | Обновлён блок Storage: переведён на канонический стандарт Cloudflare R2 (`STORAGE_DRIVER="r2"`, `R2_PATTERN_BUCKET`, `R2_IMAGES_BUCKET`, `R2_PUBLIC_IMAGES_URL`), документированы алиасы и приоритет; legacy S3 вынесен в комментарии. |
| `.env.staging.example` | Заменены `R2_BUCKET_PATTERNS` / `R2_BUCKET_IMAGES` на канонические `R2_PATTERN_BUCKET` / `R2_IMAGES_BUCKET`, добавлен комментарий о приоритете и совместимых алиасах. |
| `docker-compose.prod.yml` | Добавлен проброс `STORAGE_DRIVER` (обязателен) и канонических `R2_*` переменных в сервис `backend` (без дефолта на `mock`). |
| `docs/release/TASK_79_STAGING_DEPLOYMENT_RUNBOOK.md` | Обновлены имена переменных бакетов на канонические `R2_PATTERN_BUCKET` и `R2_IMAGES_BUCKET` с указанием алиасов. |
| `tests/task-94-r2-config-consistency.test.ts` | Добавлен новый набор тестов (7 сценариев): канонические имена, алиасы, приоритет, запрет `-dev` для обоих вариантов, отсутствие параметров, fail-closed `resolveStorageService()`, консистентность `.env.example` и `.env.staging.example`. |

### Проверка `Dockerfile`, `docker-entrypoint.sh`, `vercel.json`
- `Dockerfile`: не содержит устаревших имён R2 или дефолта `STORAGE_DRIVER=s3`/`mock`; `STORAGE_DRIVER` задаётся из runtime env (fail-closed). Изменений не потребовалось.
- `docker-entrypoint.sh`: не подставляет дефолтный `STORAGE_DRIVER`. Изменений не потребовалось.
- `vercel.json`: не содержит `STORAGE_DRIVER`/`vfs`/R2 имён; backend запускается контейнером через `Dockerfile`. Изменений не потребовалось.

---

## 3. Результаты тестов и сборки

| Команда | Результат |
|---|---|
| `npx ts-node tests/task-94-r2-config-consistency.test.ts` | **PASS (7/7)** |
| `npx ts-node tests/task-27-r2-production-readiness.test.ts` | **PASS (4/4)** |
| `npx ts-node tests/task-53-infra-hardening.test.ts` | **PASS (12/12)** |
| `npm run test:storage` (`tests/storage-admin.test.ts`) | **PASS (28/28)** |
| `npx ts-node tests/task-50-upload-readiness.test.ts` | **PASS (7/7)** |
| `npm run typecheck` (`tsc --noEmit`) | **PASS (exit 0)** |
| `npm run build` (`tsc -p tsconfig.build.json`) | **PASS (exit 0)** |

---

## 4. Ограничения соблюдены
- Реальные Production environment variables не изменялись.
- Секреты не раскрывались и не записывались в файлы.
- Production DB, миграции и деплой не затрагивались.
