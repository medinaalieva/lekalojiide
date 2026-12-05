# TASK 52 — CLOUDFLARE R2 PRODUCTION AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Режим проверки:** Read-only статический аудит + локальная проверка конфигурации (объекты не загружались и не удалялись, секреты не раскрываются).  
**Итоговый статус компонента:** **`CONFIGURED BUT UNVERIFIED`** (код безопасности — `VERIFIED LOCALLY`; production-бакеты и живое сетевое подключение в Production — `MISSING` / `NOT TESTED`)

---

## 1. Матрица 10 обязательных проверок Cloudflare R2

| # | Проверка | Фактическое состояние в коде и конфигах | Статус |
| --- | --- | --- | --- |
| 1 | Production использует правильный R2 endpoint | `r2.config.ts` читает `R2_ENDPOINT` или строит endpoint из `R2_ACCOUNT_ID`. В локальном `.env` задан dev-контур; в Production env не проверялось | **CONFIGURED BUT UNVERIFIED** |
| 2 | Pattern bucket приватный | `uploadPattern`, `uploadPatternsBulk`, `uploadInstruction` всегда передают `isPublic: false`; `R2StorageService.uploadFile` и `getPublicUrl` бросают `ForbiddenError("PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS")` при попытке публичного доступа к `patternBucket` | **VERIFIED LOCALLY** |
| 3 | Images bucket настроен отдельно | Раздельные `R2_PATTERN_BUCKET` и `R2_IMAGES_BUCKET` + отдельный `R2_PUBLIC_IMAGES_URL` для CDN изображений | **VERIFIED LOCALLY** |
| 4 | Production не использует dev/test buckets | `validateR2Config()` в `NODE_ENV=production` строго запрещает бакеты с суффиксом `-dev` и требует явного задания `R2_PATTERN_BUCKET`, `R2_IMAGES_BUCKET`, `R2_PUBLIC_IMAGES_URL` | **VERIFIED LOCALLY** |
| 5 | Нет случайного fallback на локальное/mock хранилище | `storage.module.ts` в `NODE_ENV=production` запрещает `STORAGE_DRIVER=mock` и бросает ошибку при отсутствии конфигурации. **Однако** `Dockerfile` (стр. 43) и `docker-entrypoint.sh` (стр. 5) по умолчанию задают `STORAGE_DRIVER=s3`, а `vercel.json` (стр. 5) содержит `"STORAGE_DRIVER": "vfs"` (неподдерживаемое значение) | **BLOCKED** (требуется явное `STORAGE_DRIVER=r2` в Production и правка `Dockerfile`/`vercel.json`) |
| 6 | Presigned URLs ограничены по времени | `R2StorageService.generatePresignedGetUrl()` жёстко ограничивает TTL диапазоном `[60..900]` сек (по умолчанию `600` сек = 10 мин) | **VERIFIED LOCALLY** |
| 7 | Download требует `PurchaseEntitlement` | `CabinetService.getDownloadUrl()` и `getInstructionDownloadUrl()` проверяют `PurchaseEntitlement` и `userId` перед вызовом `generatePresignedGetUrl()` | **VERIFIED LOCALLY** |
| 8 | Нет публичной выдачи `s3Key` и `s3Bucket` | Публичные ответы `CatalogService` и `CabinetService` санитизированы и не содержат `s3Key`/`s3Bucket` | **VERIFIED LOCALLY** |
| 9 | Upload не позволяет писать в произвольные buckets | `StorageAdminController` не принимает имя бакета от клиента; бакет определяется сервером через `getR2Config()` (исправлено в TASK 50) | **VERIFIED LOCALLY** |
| 10 | Корректно обрабатываются ошибки R2 | 3 повтора с exponential backoff для `5xx`/`429`/network, затем `InternalServerError("R2_UPLOAD_ERROR")`; ошибки presigned URL → `R2_PRESIGNED_URL_ERROR` | **VERIFIED LOCALLY** |

---

## 2. Необходимые действия до Production-запуска R2

1. Создать и подтвердить в Cloudflare Dashboard отдельные production-бакеты (без суффикса `-dev`), настроить приватный доступ на pattern bucket и публичный CDN на images bucket (`R2_PUBLIC_IMAGES_URL`) с CORS-политикой `R2_CORS_POLICY_PROD`.
2. Убрать `STORAGE_DRIVER=vfs` из `vercel.json` и сменить дефолт `STORAGE_DRIVER=s3` в `Dockerfile` / `docker-entrypoint.sh` на `r2` (отдельной задачей после аудита).
3. Выполнить read-only `HeadObject` проверку из реальной Production-среды после настройки переменных окружения.
