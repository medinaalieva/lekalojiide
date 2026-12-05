# TASK 50 — CLOUDFLARE R2 STORAGE AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Примечание по безопасности:** Значения секретных ключей, account ID, endpoint URL и содержимого `.env` не выводятся и не сохраняются в отчёт.

---

## 1. Состояние конфигурации локального окружения (только наличие / имена бакетов)

| Переменная | Статус в локальном `.env` | Назначение |
| --- | --- | --- |
| `NODE_ENV` | `development` | Локальный режим разработки |
| `STORAGE_DRIVER` | `r2` | Явный выбор драйвера Cloudflare R2 |
| `R2_ACCOUNT_ID` | `[SET]` | Идентификатор аккаунта Cloudflare |
| `R2_ENDPOINT` | `[SET]` | S3-совместимый endpoint R2 |
| `R2_ACCESS_KEY_ID` | `[SET]` | Ключ доступа R2 (маскируется в логах `maskSecret`) |
| `R2_SECRET_ACCESS_KEY` | `[SET]` | Секретный ключ R2 |
| `R2_PATTERN_BUCKET` | `lekalojiide-pattern-files-dev` | Приватный dev-бакет выкроек и инструкций |
| `R2_IMAGES_BUCKET` | `lekalojiide-product-images-dev` | Публичный dev-бакет изображений |
| `R2_PUBLIC_IMAGES_URL` | `[SET]` | Публичный CDN URL изображений |

---

## 2. Аудит механизмов безопасности и выбора драйвера

1. **Выбор storage driver (`src/modules/storage/storage.module.ts`):**
   - При `STORAGE_DRIVER=r2` вызывается `r2Storage.validateStartupConfig()` (fail-closed: при нехватке переменных приложение не стартует, скрытый откат на `MockStorageService` исключён).
   - В `NODE_ENV=production` драйвер `mock` и отсутствие конфигурации хранилища строго запрещены (`STORAGE_MOCK_FORBIDDEN_IN_PRODUCTION` / `STORAGE_UNCONFIGURED_IN_PRODUCTION`).
2. **Определение production bucket и защита от записи в dev-бакет (`src/config/r2.config.ts`):**
   - При `NODE_ENV=production` функция `validateR2Config()` **обязывает** явно задать `R2_PATTERN_BUCKET`, `R2_IMAGES_BUCKET` и `R2_PUBLIC_IMAGES_URL` и **блокирует** любые бакеты, заканчивающиеся на `-dev`.
   - Подтверждено локальной проверкой: при симуляции `NODE_ENV=production` с текущими dev-бакетами `validateR2Config` возвращает `isValid: false` с ошибками `R2_PATTERN_BUCKET (dev-бакет запрещён в production)` и `R2_IMAGES_BUCKET (dev-бакет запрещён в production)`.
3. **Найденный и исправленный локально дефект (TASK 50 — Bucket Fallback Alignment):**
   - *Проблема:* `StorageAdminController.getPatternBucket()` и `getImagesBucket()` имели fallback `"pattern-files"` / `"product-images"`, тогда как `r2.config.ts` использует `"lekalojiide-pattern-files-dev"` / `"lekalojiide-product-images-dev"`. При отсутствии явного `R2_PATTERN_BUCKET` в dev контроллер мог передать несовпадающее имя бакета и обойти проверку `params.bucket === this.config.patternBucket` в `R2StorageService`.
   - *Исправление:* При активном R2 контроллер теперь резолвит бакеты напрямую через `getR2Config()`. Подтверждено тестом `tests/task-50-upload-readiness.test.ts`.
4. **Приватный бакет для выкроек:**
   - Все PDF-выкройки (`uploadPattern`, `uploadPatternsBulk`) и инструкции (`uploadInstruction`) загружаются в `patternBucket` с флагом `isPublic: false`.
   - `R2StorageService.uploadFile()` бросает `ForbiddenError("PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS")` при попытке загрузить в `patternBucket` с `isPublic: true`.
   - `R2StorageService.getPublicUrl()` бросает `ForbiddenError("PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS")` при попытке получить публичный URL для `patternBucket`.
5. **Presigned download URLs и проверка `PurchaseEntitlement` (`src/modules/cabinet/cabinet.service.ts`):**
   - `generatePresignedGetUrl()` ограничивает TTL строго диапазоном `[60..900]` секунд (по умолчанию `600` с = 10 минут) и выставляет `ResponseContentDisposition: attachment`.
   - Перед выдачей ссылки на выкройку `CabinetService.getDownloadUrl()` проверяет: rate limit (`10 req/min`), существование `PurchaseEntitlement`, владение (`entitlement.userId === user.sub`), статус (`ACTIVE`, не `REVOKED`/`EXPIRED`), `expiresAt`, `maxDownloads`, активность `DigitalFile`.
   - Перед выдачей ссылки на инструкцию `CabinetService.getInstructionDownloadUrl()` проверяет наличие активного `PurchaseEntitlement` по любому варианту данного товара.
6. **Отсутствие утечки внутренних storage keys клиенту:**
   - `CabinetService.getLibrary()`, `getDownloadUrl()` и `getInstructionDownloadUrl()` **не возвращают** `s3Key` или `s3Bucket` клиенту — возвращаются только `downloadUrl`, `expiresInSeconds` и безопасное имя файла `fileName`.
7. **Обработка ошибок загрузки и скачивания:**
   - `R2StorageService.uploadFile()` выполняет до 3 попыток с экспоненциальной задержкой для transient ошибок (`5xx` / `429` / network), затем логирует и бросает `InternalServerError("R2_UPLOAD_ERROR")`.
   - Ошибки генерации presigned URL перехватываются с `InternalServerError("R2_PRESIGNED_URL_ERROR")`; `CabinetService` генерирует presigned URL ДО записи в `DownloadLog` и инкремента `downloadCount`.

---

## 3. Read-Only проверка доступности R2 (без записи файлов)

- **Локальная генерация и верификация SigV4 Presigned URL (`R2StorageService`):** **PASS** (`expiresInSeconds: 600`, `verifyPresignedUrl → { valid: true }`).
- **Read-only `HeadObject` запрос к внешнему Cloudflare R2 endpoint из локальной песочницы:** `ENOTFOUND` (в изолированном локальном окружении нет исходящего DNS/доступа к внешнему R2).
- **Production R2 (живое подключение и реальные production-бакеты):** **NOT TESTED** (запрещено правилами TASK 50; перед боевой загрузкой 17 PDF необходимо подтвердить в Production-среде наличие production-бакетов без суффикса `-dev` и выполнить read-only `HeadObject` проверку).
