# TASK 56 — UPLOAD SECURITY AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Статус:** **`PASS`** (подтверждено локально тестами `storage-admin.test.ts`, `task-50`, `task-51`, `task-53`)

---

## Матрица проверок безопасности загрузки

| Контроль безопасности | Реализация | Статус |
| --- | --- | --- |
| Ограничение размера | Изображения `<= 10 MB`, PDF `<= 30 MB`, GLB `<= 50 MB`; Bulk: `<= 50` файлов, `<= 150 MB` суммарно | **VERIFIED LOCALLY** |
| Совместимость с TASK 53 Bulk Upload | Глобальный Fastify `bodyLimit = 55 MB`; frontend `handleStartBulkUpload` автоматически режет партии на последовательные чанки `<= 35 MB` raw (`<= ~47 MB` Base64 JSON < `55 MB`) | **VERIFIED LOCALLY** |
| MIME & Extension & Magic Bytes | Проверка `ALLOWED_MIME_BY_EXTENSION`, запрет `FORBIDDEN_FILE_EXTENSIONS`, проверка magic bytes (`%PDF-`, PNG, JPEG, WebP, GLB) + ISO 32000-1 (`validatePdfBuffer`) + формат слота (`A4` vs `PLOTTER_900`) | **VERIFIED LOCALLY** |
| Bucket selection | Строго на сервере через `getR2Config()` (`patternBucket` с `isPublic: false`, `imagesBucket` с `isPublic: true`) | **VERIFIED LOCALLY** |
| Object key & Filename sanitization | Префиксы `patterns/{productId}/{safeSku}/{ts}-{rand}.pdf` и `instructions/{productId}/...`, очистка небезопасных символов, строгое соответствие каноническому имени `{slug}-{size}-{height}-{format}.pdf` | **VERIFIED LOCALLY** |
| Duplicate upload & Version management | В bulk upload дубликаты в партии → `DUPLICATE`, существующий вариант без `allowOverwrite` → `ALREADY_EXISTS`; при обновлении создаётся `versionNumber + 1` с сохранением истории `FileVersion` и SHA-256 | **VERIFIED LOCALLY** |
| Verification state & Demo rejection | Принудительное `isVerified: false` при любой загрузке; demo/stub файлы (`< 1 КБ` или ключевые слова) блокируются Purchase Guard | **VERIFIED LOCALLY** |
| Admin RBAC & CSRF | `StorageAdminController.authenticateAdmin()` проверяет `Origin` через `isAllowedOrigin()` (без `localhost` и `*` в production) и роль `Role.ADMIN` | **VERIFIED LOCALLY** |
