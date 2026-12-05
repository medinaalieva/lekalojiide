# TASK 52 — DOWNLOAD & FILE SECURITY AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Проверенные компоненты:** `src/modules/cabinet/cabinet.controller.ts`, `cabinet.service.ts`, `src/modules/storage/r2-storage.service.ts`, `src/modules/catalog/catalog.service.ts`  
**Итоговый статус компонента:** **`VERIFIED LOCALLY`** (требуется финальная проверка живых R2 Presigned URLs в Production после настройки production-бакетов)

---

## 1. Матрица проверок безопасности файлов и скачиваний

| Область безопасности | Реализация в коде | Проверка | Статус |
| --- | --- | --- | --- |
| Аутентификация | `CabinetController` вызывает `extractAuthUser(req.headers.authorization)` на всех 3 эндпоинтах (`/library`, `/files/:id/download-url`, `/instructions/:id/download-url`) | `cabinet-e2e.test.ts` (#14 → `401`) | **VERIFIED LOCALLY** |
| Ownership / IDOR защита | `CabinetService.getDownloadUrl`: `entitlement.userId !== user.sub && !isStaff` → `403 Forbidden`. `getInstructionDownloadUrl`: проверка активного `PurchaseEntitlement` по `productId` и `userId` → `403 Forbidden` | `cabinet-e2e.test.ts` (#4, #8, #13 → `403`), `bundle-all-e2e.test.ts` (#8 → `403`) | **VERIFIED LOCALLY** |
| Revoked / Expired доступ | Блокируются `EntitlementStatus.REVOKED` (`403 ENTITLEMENT_REVOKED`), `EXPIRED`, `expiresAt < Date.now()`, `downloadCount >= maxDownloads` (`403 DOWNLOAD_LIMIT_EXCEEDED`) | `cabinet-e2e.test.ts` (#9, #10, #11) | **VERIFIED LOCALLY** |
| Presigned URL TTL и истечение | `R2StorageService.generatePresignedGetUrl` ограничивает TTL `[60..900]` сек (дефолт `600` сек), `ResponseContentDisposition: attachment`. `verifyPresignedUrl` проверяет подпись и истечение срока | `storage-admin.test.ts`, `task-27-r2-production-readiness.test.ts` | **VERIFIED LOCALLY** |
| Защита от утечки `s3Key` / `s3Bucket` | `CabinetService` возвращает только `{ downloadUrl, expiresInSeconds, fileName }`; `CatalogService` санитизирует `instructions` и `digitalFiles` | Статический аудит + `catalog-e2e.test.ts` (#8) | **VERIFIED LOCALLY** |
| Целостность версий файлов | Каждая `FileVersion` хранит `checksumSha256`, `fileSizeBytes`, `versionNumber`, `pdfPageCount`; скачивание фиксируется в `DownloadLog` атомарно с инкрементом `downloadCount` ПОСЛЕ успешной генерации presigned URL | `cabinet-e2e.test.ts` (#5, #6, #7) | **VERIFIED LOCALLY** |
| Приватный бакет | `R2StorageService` программно запрещает `isPublic=true` и `getPublicUrl()` для `patternBucket` | `task-50-upload-readiness.test.ts`, `task-27-r2-production-readiness.test.ts` | **VERIFIED LOCALLY** |
| Rate Limiting скачиваний | `InMemoryRateLimiter`: максимум `10` запросов ссылок в минуту на пользователя (`429 Too Many Requests`) | `cabinet-e2e.test.ts` (#15) | **VERIFIED LOCALLY** |

---

## 2. Вывод по IDOR

Пользователь **не может** скачать чужую выкройку или инструкцию путём подмены `entitlementId` или `instructionId` в запросе: сервер валидирует UUID, проверяет `entitlement.userId === user.sub` (для выкроек) и наличие активного `PurchaseEntitlement` по `productId` (для инструкций), возвращая `403 Forbidden` до обращения к хранилищу R2.
