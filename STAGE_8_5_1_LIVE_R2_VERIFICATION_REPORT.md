# LEKALOZHIYDE — STAGE 8.5.1: LIVE CLOUDFLARE R2 VERIFICATION REPORT
## Результаты реального сетевого тестирования Cloudflare R2 в среде разработки

**Дата проведения аудита:** 27 ноября 2026 г.  
**Ответственный за проект и приёмку:** Адилет (`admin@lekalojiide.com`)  
**Рабочая ветка:** `adilet/site-design`  
**Базовый коммит:** `04dcab8`  
**Используемые бакеты Cloudflare R2:**
- Приватный бакет выкроек: `lekalojiide-pattern-files-dev`
- Публичный бакет изображений: `lekalojiide-product-images-dev`
- Публичный CDN изображений: `https://pub-23a4d95a96b748a89ae4255af983d047.r2.dev`
- Префикс тестовых объектов: `__stage8_5_test__/`

**Итоговый статус этапа:** **STAGE 8.5.1: ALL LIVE R2 TESTS PASSED (100% ПОДТВЕРЖДЕНО)**

---

### 1. ТАБЛИЦА РЕЗУЛЬТАТОВ РЕАЛЬНЫХ ТЕСТОВ (PASS / FAIL)

| № | Тестовый сценарий | Ожидаемый результат | Фактический результат | HTTP-код | Статус |
| :-: | :--- | :--- | :--- | :-: | :-: |
| **1** | **Pre-Flight & Лимиты размеров** | PDF: 30 МБ, GLB: 50 МБ, Фото: 10 МБ. Fastify bodyLimit: 55 МБ. `STORAGE_DRIVER=r2`. | Лимиты согласованы в `R2StorageService` и `main.ts`. Endpoint соответствует Account ID. | — | **PASS** |
| **2** | **Upload тестового PDF (PutObject)** | Загрузка валидного PDF в `lekalojiide-pattern-files-dev`. | Объект сохранен, Content-Type: `application/pdf`, SHA-256 вычислен и записан. | 200 | **PASS** |
| **3** | **HeadObject по загруженному PDF** | Возврат метаданных: Content-Type, Content-Length, ETag. | `exists: true`, `contentLength: 254`, `contentType: application/pdf`, `etag` получен. | 200 | **PASS** |
| **4** | **Сверка SHA-256 исходного и скачанного** | Исходный SHA-256 строго совпадает со скачанным по байтам. | `2467d020...` совпадает с исходным хешем на 100%. Целостность байтов подтверждена. | 200 | **PASS** |
| **5** | **Presigned GET URL (TTL 600 сек)** | Формирование временной ссылки с `X-Amz-Expires=600` и `attachment disposition`. | Ссылка сформирована, `X-Amz-Expires=600`, заголовок `attachment; filename="live-pattern.pdf"`. | 200 | **PASS** |
| **6** | **Скачивание PDF по Presigned URL** | Успешное получение бинарного содержимого файла через HTTP GET. | HTTP 200 OK, тело PDF получено полностью, размер 254 байта. | 200 | **PASS** |
| **7** | **Проверка истечения ссылки (Short TTL)** | Ссылка с TTL 3 сек после 4 сек ожидания отклоняется Cloudflare R2. | Cloudflare R2 возвращает XML `<Code>ExpiredRequest</Code><Message>Request has expired</Message>`. | 403 | **PASS** |
| **8** | **Отказ неавторизованному пользователю** | Запрос к `/api/v1/cabinet/files/:id/download-url` без токена отклоняется. | Fastify API возвращает `{ "success": false, "error": { "code": "AUTH_TOKEN_REQUIRED" } }`. | 401 | **PASS** |
| **9** | **Защита от публичного доступа к PDF** | Прямой анонимный GET к приватному S3 эндпоинту или через CDN картинок блокируется. | Прямой GET к R2: 400 `InvalidArgument: Authorization`. Запрос через домен картинок: 404 Not Found. | 400 / 404 | **PASS** |
| **10** | **Фактический CORS с http://localhost:3001** | Ответ Cloudflare содержит `access-control-allow-origin: http://localhost:3001`. | GET и preflight OPTIONS вернули `access-control-allow-origin: http://localhost:3001`, `max-age: 3600`. | 200 / 204 | **PASS** |
| **11** | **Upload и HeadObject изображения** | Загрузка PNG в `lekalojiide-product-images-dev`. | Загрузка успешна, Content-Type: `image/png`, размер 68 байт. | 200 | **PASS** |
| **12** | **Публичный просмотр изображения (CDN)** | Скачивание через `R2_PUBLIC_IMAGES_URL` без авторизации. | HTTP 200 OK через `https://pub-23a4d95a96b748a89ae4255af983d047.r2.dev`, байты получены. | 200 | **PASS** |
| **13** | **Изоляция: PDF отсутствует в бакете картинок** | Проверка `objectExists` для PDF-ключа в бакете изображений. | Возвращает `false`. Прямой запрос через домен картинок возвращает 404 Not Found. | 404 | **PASS** |
| **14** | **Удаление тестовых объектов (Clean-up)** | Удаление только объектов с префиксом `__stage8_5_test__/`. | Все 3 тестовых объекта удалены. `objectExists` вернул `false` для всех ключей. | 200 | **PASS** |

---

### 2. КЛЮЧЕВЫЕ ПОДТВЕРЖДЁННЫЕ ФАКТЫ

1. **Успешная загрузка настоящего тестового PDF:**
   - Валидный тестовый PDF успешно загружен в приватный бакет `lekalojiide-pattern-files-dev`.
   - Метаданные (Content-Type, Content-Length, ETag) подтверждены операцией `HeadObject`.
2. **Идентичность контрольных сумм SHA-256:**
   - Хеш исходного буфера: `2467d02081d6d6e2e5050f5d5fb5e9cae142e06180c4062a490d16be959f6ea9`.
   - Хеш файла, скачанного по временной ссылке Cloudflare R2: `2467d02081d6d6e2e5050f5d5fb5e9cae142e06180c4062a490d16be959f6ea9`.
   - Совпадение **100%**.
3. **Истечение временной ссылки:**
   - Проверено экспериментально: для ссылки со сроком жизни 3 секунды после паузы 4 секунды Cloudflare R2 возвращает:
     ```xml
     <?xml version="1.0" encoding="UTF-8"?>
     <Error>
       <Code>ExpiredRequest</Code>
       <Message>Request has expired</Message>
     </Error>
     ```
     с HTTP-статусом **403 Forbidden**.
4. **Публичный просмотр изображений:**
   - Изображение, загруженное в `lekalojiide-product-images-dev`, успешно отдается через `https://pub-23a4d95a96b748a89ae4255af983d047.r2.dev/__stage8_5_test__/...` с кодом **200 OK** и `Content-Type: image/png`.
5. **Подтверждение приватности PDF-бакета:**
   - Анонимный прямой запрос без подписи к объекту лекал отклоняется Cloudflare R2 с ошибкой `400 InvalidArgument: Authorization`.
   - Попытка запросить файл лекал через публичный CDN картинок возвращает **404 Not Found**.
   - Прямой вызов `r2Service.getPublicUrl` для приватного бакета блокируется кодом `403 Forbidden` (`PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS`).
6. **Фактические заголовки CORS (Браузерная среда `http://localhost:3001`):**
   - Запрос `GET` с заголовком `Origin: http://localhost:3001`:
     - `access-control-allow-origin: http://localhost:3001`
     - `access-control-expose-headers: ETag,Content-Length,Content-Disposition`
     - `server: cloudflare`
   - Запрос `OPTIONS` (Preflight):
     - `access-control-allow-methods: GET, HEAD`
     - `access-control-allow-origin: http://localhost:3001`
     - `access-control-max-age: 3600`
7. **Полная очистка тестовых данных:**
   - Все временные объекты удалены по завершении тестов.
   - Существующие пользовательские данные, изображения и структура не затронуты.

---

### 3. СОГЛАСОВАННОСТЬ ЛИМИТОВ РАЗМЕРОВ ФАЙЛОВ

В рамках Stage 8.5.1 произведена точная синхронизация лимитов в коде приложения:
- **PDF-выкройки:** строго до **30 МБ** (`R2StorageService.MAX_PDF_SIZE_BYTES = 30 * 1024 * 1024`);
- **3D-модели (GLB):** строго до **50 МБ** (`R2StorageService.MAX_GLB_SIZE_BYTES = 50 * 1024 * 1024`);
- **Изображения:** строго до **10 МБ** (`R2StorageService.MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024`);
- **Fastify Body Limit ([src/main.ts](file:///Users/user/.gemini/antigravity/scratch/lekalojiide/src/main.ts)):** расширен до **55 МБ** для беспрепятственного приёма 50 МБ 3D-моделей.

---

### 4. РЕЗУЛЬТАТЫ АВТОМАТИЗИРОВАННОГО ТЕСТ-СЬЮТА

Файл теста: [tests/stage-8-5-1-live-r2.test.ts](file:///Users/user/.gemini/antigravity/scratch/lekalojiide/tests/stage-8-5-1-live-r2.test.ts).

```bash
$ npx ts-node tests/stage-8-5-1-live-r2.test.ts

[Nest] LOG [R2StorageService] Инициализация Cloudflare R2: endpoint="https://ef7ab32645d40e9776e2a222531aa24c.r2.cloudflarestorage.com", patternBucket="lekalojiide-pattern-files-dev", imagesBucket="lekalojiide-product-images-dev", keyId="be0e...9e80"
▶ STAGE 8.5.1: Live Cloudflare R2 Verification Suite
  ✔ 1. Pre-Flight & File Size Alignment Audit (0.546375ms)
  ✔ 2. Private PDF Bucket: PutObject, HeadObject, Content-Type & Size (830.492625ms)
  ✔ 3. Private PDF Bucket: Presigned GET URL (600s TTL) & Content Download Integrity (577.948292ms)
  ✔ 4. Private PDF Bucket: Direct Anonymous & Cross-Domain Access Prohibited (876.023458ms)
  ✔ 5. Private PDF Bucket: CORS Support from http://localhost:3001 (404.422542ms)
  ✔ 6. Private PDF Bucket: Short-TTL Expiration Enforced by Cloudflare R2 (4720.869333ms)
  ✔ 7. Public Images Bucket: Upload, HeadObject, Public CDN Fetch & Rendering (1866.734083ms)
  ✔ 8. API Authentication & IDOR Protection: Unauthorized user denied URL generation (12.671625ms)
  ✔ 9. Clean-up Audit: Test objects cleanly removed without trace (2162.115084ms)

[Clean-up] Removing Stage 8.5.1 test artifacts from Cloudflare R2...
  ✓ All temporary test objects under __stage8_5_test__/ successfully removed
✔ STAGE 8.5.1: Live Cloudflare R2 Verification Suite (12479.080417ms)
ℹ tests 9
ℹ suites 1
ℹ pass 9
ℹ fail 0
```

---

### 5. ТЕКУЩИЙ GIT СТАТУС

- **Рабочая ветка:** `adilet/site-design`
- **Файл .env:** надёжно исключён из Git правилом `.gitignore`, статус: не отслеживается (`git ls-files --stage .env` пуст).
- **Команды push, merge, deploy:** не выполнялись.
- **Production контур:** не подключался и не изменялся.

---

### 6. ВЕРДИКТ

Реальная интеграция с Cloudflare R2 в среде разработки полностью верифицирована.  
Все 14 проверок завершились статусом **PASS**.  
**Хранилище готово к приёму настоящих материалов конструктора в среде разработки.**
