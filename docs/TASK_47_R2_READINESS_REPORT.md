# TASK 47 — CLOUDFLARE R2 READINESS REPORT
## Аудит готовности объектного хранилища Cloudflare R2

**Статус:** read-only аудит конфигурации и кода. Секретные значения не выводились и не копировались. Реальные загрузки/удаления файлов не выполнялись.

---

## 1. Проверка переменных окружения (локальный `.env` vs кодовая база)

| Переменная | Используется в коде (`r2.config.ts` / `storage.module.ts`) | Статус в локальном `.env` | Назначение |
|---|---|---|---|
| `STORAGE_DRIVER` | ✅ Да (`storage.module.ts:16`) | **SET** | Выбор драйвера (`r2` / `s3` / `mock`). В production `mock` запрещён fail-closed. |
| `R2_ENDPOINT` | ✅ Да (`r2.config.ts:44`) | **SET** | S3-совместимый endpoint Cloudflare R2 (`https://<account_id>.r2.cloudflarestorage.com`). |
| `R2_ACCESS_KEY_ID` | ✅ Да (`r2.config.ts:40`) | **SET** | Ключ доступа R2 API Token. |
| `R2_SECRET_ACCESS_KEY` | ✅ Да (`r2.config.ts:41`) | **SET** | Секретный ключ R2 API Token. |
| `R2_PATTERN_BUCKET` | ✅ Да (`r2.config.ts:49`) | **SET** | Приватный бакет для PDF-выкроек и инструкций (прямой публичный доступ закрыт). |
| `R2_IMAGES_BUCKET` | ✅ Да (`r2.config.ts:50`) | **SET** | Бакет для публичных изображений товаров и техрисунков. |
| `R2_PUBLIC_IMAGES_URL` | ✅ Да (`r2.config.ts:51`) | **SET** | Публичный CDN/custom domain URL для отдачи изображений. |

---

## 2. Проверка защитных механизмов в коде

1. **Fail-Closed в Production (`src/modules/storage/storage.module.ts` & `src/config/r2.config.ts`):**
   - При `NODE_ENV=production` драйвер `mock` жёстко запрещён (`STORAGE_MOCK_FORBIDDEN_IN_PRODUCTION`).
   - При `STORAGE_DRIVER=r2` метод `R2StorageService.validateStartupConfig()` проверяет все обязательные переменные при старте и выбрасывает `R2_CONFIG_INVALID` при отсутствии любой из них.
   - В `NODE_ENV=production` встроен запрет на использование dev-бакетов (`*-dev`) для `R2_PATTERN_BUCKET` и `R2_IMAGES_BUCKET`.
2. **Приватность PDF-выкроек (`src/modules/storage/r2-storage.service.ts`):**
   - PDF-выкройки и инструкции загружаются в приватный бакет `R2_PATTERN_BUCKET`.
   - Скачивание покупателем возможно только через одноразовые/временные **Presigned GET URL** (AWS SDK S3 SigV4, регион `"auto"`, `forcePathStyle: true`) со строгим ограничением TTL **`60–900` секунд** (по умолчанию `600 с` = 10 минут) и заголовком `Content-Disposition: attachment`.
3. **Обработка ошибок и лимиты:**
   - Лимиты: изображения `10 МБ`, PDF `30 МБ`, 3D GLB `50 МБ`, запрещены опасные расширения (`FORBIDDEN_FILE_EXTENSIONS`).
   - Ошибки обернуты в типизированные исключения (`R2_CONFIG_INVALID`, `R2_PRESIGNED_URL_ERROR`, `R2_UPLOAD_ERROR`) без утечки секретов (в логах ключи маскируются через `maskSecret`).

---

## 3. Инструкция настройки Cloudflare R2 в Production Hosting Environment Settings

Перед загрузкой реальных 17 PDF «Чолпон» в production администратор проекта должен проверить в панели хостинга (Railway / Render / Vercel):

1. **Создать 2 отдельных production-бакета в Cloudflare R2** (НЕ использовать суффикс `-dev`!):
   - Приватный бакет для выкроек (например, `lekalojiide-pattern-files-prod`) — **Public Access: OFF**.
   - Публичный бакет для изображений (например, `lekalojiide-product-images-prod`) — подключить Custom Domain / Public R2 URL.
2. **Настроить CORS-политику** для бакетов согласно `R2_CORS_POLICY_PROD` в [src/config/r2.config.ts](file:///Users/user/.gemini/antigravity/scratch/lekalojiide/src/config/r2.config.ts#L182) (разрешить origin production-домена и методы `GET`, `HEAD`, `PUT`).
3. **Выпустить R2 API Token** с правами `Object Read & Write` только для этих 2 бакетов.
4. **Задать переменные окружения в Hosting Environment Settings** (Backend):
   - `STORAGE_DRIVER=r2`
   - `R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com`
   - `R2_ACCESS_KEY_ID=<token_access_key>`
   - `R2_SECRET_ACCESS_KEY=<token_secret_key>`
   - `R2_PATTERN_BUCKET=lekalojiide-pattern-files-prod`
   - `R2_IMAGES_BUCKET=lekalojiide-product-images-prod`
   - `R2_PUBLIC_IMAGES_URL=https://<public_images_domain>`
5. **Перезапустить backend и убедиться**, что в логах старта нет `R2_CONFIG_INVALID` и `STORAGE_MOCK_FORBIDDEN_IN_PRODUCTION`, а `GET /api/v1/health/ready` возвращает `200 OK`.
