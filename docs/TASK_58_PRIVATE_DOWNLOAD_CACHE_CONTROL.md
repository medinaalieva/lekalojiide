# TASK 58 — PRIVATE DOWNLOAD CACHE-CONTROL HARDENING (TASK 56 WARNING)

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Изменённые файлы:** `src/modules/storage/r2-storage.service.ts`, `src/modules/storage/s3-storage.service.ts`, `tests/task-58-private-cache-control.test.ts`  
**Статус:** **`PASS`**

---

## 1. Выполненное исправление

В TASK 56 было отмечено, что `GetObjectCommand` внутри `generatePresignedGetUrl()` задавал `ResponseContentDisposition: attachment`, но не задавал заголовок `ResponseCacheControl`.

- SDK `@aws-sdk/client-s3` нативно поддерживает параметр `ResponseCacheControl` в `GetObjectCommand` (подписывается в SigV4 как query-параметр `response-cache-control`, совместим с Cloudflare R2 и S3).
- В `R2StorageService.generatePresignedGetUrl()` и `S3StorageService.generatePresignedGetUrl()` добавлено:
  - `ResponseCacheControl: "private, no-store, max-age=0"`
- Это запрещает публичным CDN, корпоративным прокси и общим браузерам кэшировать приватные PDF-выкройки и инструкции.

---

## 2. Тестовое подтверждение (`tests/task-58-private-cache-control.test.ts`)

- `R2StorageService.generatePresignedGetUrl`: подтверждено наличие `response-cache-control=private, no-store, max-age=0`, `response-content-disposition=attachment; ...`, TTL `600` сек и `verifyPresignedUrl → valid: true` — **PASS**.
- `S3StorageService.generatePresignedGetUrl`: подтверждено наличие `response-cache-control=private, no-store, max-age=0` и `verifyPresignedUrl → valid: true` — **PASS**.
- Реальные загрузки/скачивания в Production R2 не выполнялись.
