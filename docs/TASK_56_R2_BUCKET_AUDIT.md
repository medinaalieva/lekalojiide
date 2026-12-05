# TASK 56 — CLOUDFLARE R2 BUCKET AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Режим проверки:** Read-Only Audit (бакеты не создавались, не изменялись и не удалялись).

---

## 1. Архитектура бакетов Cloudflare R2

| Бакет (env-переменная) | Назначение | Уровень доступа | Защита в коде |
| --- | --- | --- | --- |
| `R2_PATTERN_BUCKET` | PDF-выкройки (`patterns/{productId}/{sku}/...`), PDF-инструкции (`instructions/{productId}/...`) | **STRICTLY PRIVATE** (выдача только через Presigned GET URL с TTL `60..900` с) | `R2StorageService.uploadFile()` и `getPublicUrl()` бросают `ForbiddenError("PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS")` при попытке публичного доступа; `validateR2Config()` в `NODE_ENV=production` запрещает суффикс `-dev` |
| `R2_IMAGES_BUCKET` | Фотографии товаров (`products/{productId}/...`), технические чертежи, публичные 3D-модели/превью | **PUBLIC CDN** через `R2_PUBLIC_IMAGES_URL` | Отдельный бакет; `image/svg+xml` исключён (защита от Stored XSS); `validateR2Config()` в `NODE_ENV=production` запрещает `-dev` и требует `R2_PUBLIC_IMAGES_URL` |

---

## 2. Проверка изоляции и невозможности подмены бакета

1. **Нет fallback между бакетами:** `StorageAdminController` резолвит `getPatternBucket()` и `getImagesBucket()` строго через `getR2Config()` (выровнено в TASK 50).
2. **Клиент не может передать произвольный bucket:** все upload DTO (`UploadPatternSchema`, `UploadPatternsBulkSchema`, `UploadInstructionSchema`, `UploadImageSchema`) не принимают имя бакета от клиента.
3. **После TASK 53:** из `vercel.json` удалено `"STORAGE_DRIVER": "vfs"`, из `Dockerfile` и `docker-entrypoint.sh` удалены дефолты `STORAGE_DRIVER=s3`; `resolveStorageService()` в `NODE_ENV=production` работает строго fail-closed (`STORAGE_DRIVER_INVALID`, `STORAGE_UNCONFIGURED_IN_PRODUCTION`, `STORAGE_MOCK_FORBIDDEN_IN_PRODUCTION`).
4. **Статус реальных Production buckets в Cloudflare Dashboard:** **`NOT VERIFIED`** (требуют ручного создания и подтверждения без суффикса `-dev`).
