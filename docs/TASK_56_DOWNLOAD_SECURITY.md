# TASK 56 — DOWNLOAD SECURITY AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Статус:** **`PASS WITH WARNINGS`** (вся логика `PurchaseEntitlement`/IDOR/TTL/private bucket проверена локально; отмечено некритичное улучшение по `ResponseCacheControl`)

---

## Матрица проверок безопасности скачивания

| Контроль | Реализация в коде | Проверка | Статус |
| --- | --- | --- | --- |
| `PurchaseEntitlement` & Ownership | `CabinetService.getDownloadUrl` проверяет `entitlement.userId === user.sub` (для выкроек); `getInstructionDownloadUrl` проверяет активный `PurchaseEntitlement` по `productId` | `cabinet-e2e.test.ts` (`16/16`), `bundle-all-e2e.test.ts` (`11/11`) | **VERIFIED LOCALLY** |
| IDOR protection | Подмена `entitlementId` или `instructionId` чужого пользователя возвращает `403 Forbidden` до обращения к R2 | `cabinet-e2e.test.ts` (#4, #8, #13), `bundle-all-e2e.test.ts` (#8) | **VERIFIED LOCALLY** |
| Single purchase & Bundle ALL | Single выдаёт `1` право, Bundle ALL — ровно `16` прав (все 16 доступны в библиотеке и защищены индивидуально) | `bundle-all-e2e.test.ts` (#5, #7, #9) | **VERIFIED LOCALLY** |
| Presigned URL TTL (`60..900` сек) | `Math.max(60, Math.min(900, rawExpires))`, дефолт `600` сек, `ResponseContentDisposition: attachment` | `task-27-r2-production-readiness.test.ts`, `storage-admin.test.ts` | **VERIFIED LOCALLY** |
| Private bucket | `getPublicUrl()` и `isPublic=true` для `patternBucket` запрещены (`403 PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS`) | `task-27-r2-production-readiness.test.ts`, `task-50-upload-readiness.test.ts` | **VERIFIED LOCALLY** |
| Revoked / Expired / Limit | `REVOKED` → `403 ENTITLEMENT_REVOKED`, `EXPIRED`/`expiresAt` → `403 ENTITLEMENT_EXPIRED`, `maxDownloads` → `403 DOWNLOAD_LIMIT_EXCEEDED`, rate limit `10 req/min` → `429` | `cabinet-e2e.test.ts` (#9–#11, #15) | **VERIFIED LOCALLY** |
| Отсутствие утечки `s3Key` / `s3Bucket` | Ни `CabinetService`, ни публичный `CatalogService` не возвращают `s3Key`/`s3Bucket` клиенту | Статический аудит + `catalog-e2e.test.ts` | **VERIFIED LOCALLY** |
| `Cache-Control` на Presigned GET URL | `GetObjectCommand` в `R2StorageService.generatePresignedGetUrl()` сейчас **не** задаёт `ResponseCacheControl: "private, no-store, max-age=0"` | `grep CacheControl` | **WARNING** (рекомендуется добавить в будущей задаче полировки) |
