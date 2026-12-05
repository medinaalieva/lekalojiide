# TASK 53 — STORAGE CONFIGURATION HARDENING

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Изменённые файлы:** `vercel.json`, `Dockerfile`, `docker-entrypoint.sh`, `src/modules/storage/storage.module.ts`  
**Статус:** **`PASS`** (код и локальные конфиги fail-closed; реальные production R2 env задаются вручную на хостинге)

---

## 1. Устранённые дефекты из TASK 52

1. **`vercel.json`:** удалён блок `"build": { "env": { "STORAGE_DRIVER": "vfs" } }` с неподдерживаемым значением `vfs`.
2. **`Dockerfile` (стр. 43) и `docker-entrypoint.sh` (стр. 5):** удалены небезопасные legacy-дефолты `ENV STORAGE_DRIVER=s3` и `export STORAGE_DRIVER="${STORAGE_DRIVER:-s3}"`. Теперь контейнер не переключается молча на устаревший S3-драйвер; драйвер задаётся явно через runtime env.
3. **`src/modules/storage/storage.module.ts`:**
   - Выделена и экспортирована чистая функция `resolveStorageService(mockStorage, s3Storage, r2Storage, env)`.
   - Добавлена строгая fail-closed проверка на неподдерживаемые значения `STORAGE_DRIVER` (любое значение вне `["r2", "s3", "mock"]`, включая `"vfs"` и `"local"`, немедленно бросает `STORAGE_DRIVER_INVALID`).
   - В `NODE_ENV=production`:
     - при `STORAGE_DRIVER=r2` вызывается `r2Storage.validateStartupConfig()` (требует `R2_ENDPOINT`/`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, явные non-`-dev` бакеты `R2_PATTERN_BUCKET`, `R2_IMAGES_BUCKET` и `R2_PUBLIC_IMAGES_URL`);
     - при `STORAGE_DRIVER=s3` без `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY` бросается `STORAGE_S3_UNCONFIGURED_IN_PRODUCTION`;
     - при `STORAGE_DRIVER=mock` (без явного `ALLOW_MOCK_STORAGE_IN_PROD=true`) бросается `STORAGE_MOCK_FORBIDDEN_IN_PRODUCTION`;
     - при отсутствии конфигурации хранилища бросается `STORAGE_UNCONFIGURED_IN_PRODUCTION`.
   - Локальная разработка (`NODE_ENV=development`) сохранена без изменений.

---

## 2. Тестовое покрытие (`tests/task-53-infra-hardening.test.ts`)

- `STORAGE 1`: `NODE_ENV=production` + отсутствие storage config → `STORAGE_UNCONFIGURED_IN_PRODUCTION` — **PASS**.
- `STORAGE 2`: `NODE_ENV=production` + невалидный драйвер (`vfs`, `local`) → `STORAGE_DRIVER_INVALID` — **PASS**.
- `STORAGE 3`: `NODE_ENV=production` + `-dev` бакеты → `validateR2Config` возвращает `isValid: false` — **PASS**.
- `STORAGE 4`: `NODE_ENV=development` без ключей → `MockStorageService` — **PASS**.
- `STORAGE 5`: корректная production R2 конфигурация (non-`-dev` бакеты + CDN URL) → выбирает `R2StorageService` — **PASS**.
- `STORAGE 6`: статическая проверка `vercel.json` (нет `vfs`), `Dockerfile` и `docker-entrypoint.sh` (нет дефолта `s3`) — **PASS**.

---

## 3. Требования ручной настройки на хостинге

В Production runtime env backend необходимо явно задать (выдуманные имена бакетов в код не добавлялись):
- `STORAGE_DRIVER=r2`
- `R2_ENDPOINT` (или `R2_ACCOUNT_ID`)
- `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
- `R2_PATTERN_BUCKET` (приватный production-бакет без суффикса `-dev`)
- `R2_IMAGES_BUCKET` (публичный production-бакет без суффикса `-dev`)
- `R2_PUBLIC_IMAGES_URL` (публичный HTTPS CDN URL)
