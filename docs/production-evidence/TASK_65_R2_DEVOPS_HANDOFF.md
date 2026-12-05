# TASK 65 — Cloudflare R2 Production DevOps Handoff

**Проект:** LEKALO ZHIIDE  
**Дата подготовки:** 2026-12-05  
**Ветка:** `adilet/site-design`  
**Аудитория:** DevOps / владелец аккаунта Cloudflare R2  
**Режим:** Подготовительная инструкция. Production buckets, токены и переменные окружения в рамках TASK 65 НЕ создавались и НЕ изменялись.

> **ПРАВИЛО БЕЗОПАСНОСТИ:** Никогда не публикуйте и не пересылайте в чат реальные `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, API-токены или connection strings. Настройка выполняется исключительно через защищённый менеджер секретов хостинга Backend.

---

## 1. Требуемые Production Buckets и их назначение

Необходимо создать **два строго разделённых** Production-бакета в Cloudflare R2 (названия **НЕ ДОЛЖНЫ** заканчиваться на `-dev`, иначе Production-валидатор `validateR2Config()` заблокирует старт сервера):

| Бакет (рекомендуемое имя) | Переменная окружения | Режим доступа | Назначение |
|---|---|---|---|
| `lekalojiide-pattern-files` *(без `-dev`)* | `R2_PATTERN_BUCKET` | **Строго PRIVATE** (Public Access = OFF, Custom Domain = OFF, R2.dev = OFF) | Платные цифровые выкройки PDF (A4, PLOTTER_900), PDF-инструкции по пошиву, архивные версии `FileVersion` |
| `lekalojiide-product-images` *(без `-dev`)* | `R2_IMAGES_BUCKET` | **PUBLIC READ через CDN Custom Domain** (запись только по R2 API-токену) | Фотографии моделей, технические рисунки, превью и 3D-модели `.glb` для публичной витрины |

---

## 2. Политика доступа, права R2 API Token и CORS

### 2.1. Минимальные права R2 API Token (Principle of Least Privilege)
Создать отдельный Production API Token в Cloudflare R2 (`Object Read & Write`) со скоупом **только** на 2 Production-бакета:
- `lekalojiide-pattern-files`: `Object Read & Write` (загрузка админом, генерация Presigned GET URL, удаление при очистке/версионировании).
- `lekalojiide-product-images`: `Object Read & Write`.
- Запрещено выдавать права Account Admin, Bucket Create/Delete или доступ к `-dev` бакетам на Production-токен.

### 2.2. Политика приватного и публичного доступа
- **`R2_PATTERN_BUCKET`:**
  - Публичный URL и `r2.dev` subdomain **отключены**.
  - Скачивание возможно **только** через короткоживущие Presigned GET URLs, выдаваемые Backend после проверки `PurchaseEntitlement`, `isActive`, `expiresAt`, `maxDownloads`, `userId` (IDOR) и rate limit (`10 req/min`).
  - TTL Presigned URL в коде: по умолчанию `600 секунд` (жёстко ограничен диапазоном `60..900 сек`).
  - Заголовок ответа: `ResponseCacheControl: "private, no-store, max-age=0"` (запрещает кэширование платных PDF на CDN, прокси и в браузере).
- **`R2_IMAGES_BUCKET`:**
  - Подключён выделенный Custom Domain CDN (например, `https://cdn.lekalojiide.com`), указанный в `R2_PUBLIC_IMAGES_BASE_URL` (обязательный HTTPS без trailing slash).
  - Кэширование на CDN: `Cache-Control: public, max-age=31536000, immutable` для статических изображений с версионированными/уникальными ключами.

### 2.3. Требования к CORS на R2 Buckets
- **`R2_PATTERN_BUCKET`:** CORS не требуется для публичной витрины (скачивание идёт напрямую браузером по подписанной ссылке `GET` с `Content-Disposition: attachment`); при необходимости предпросмотра разрешить **только** `GET`/`HEAD` с боевого домена фронтенда (`https://<prod-frontend-domain>`), без wildcard `*`.
- **`R2_IMAGES_BUCKET`:** разрешить `GET`, `HEAD` с боевого домена фронтенда (необходимо для загрузки 3D `.glb` моделей в `<model-viewer>` / Three.js) с `MaxAgeSeconds: 86400`.

### 2.4. Lifecycle Policy (рекомендация)
- Для обоих бакетов настроить правило **Abort Incomplete Multipart Uploads** через `1 день` (предотвращает накопление незавершённых фрагментов).
- Автоматическое удаление объектов (`Expiration`) на `R2_PATTERN_BUCKET` **НЕ включать**, так как покупатели имеют бессрочный доступ к архивным версиям выкроек.

---

## 3. Необходимые переменные окружения Backend (без значений)

### 3.1. Обязательные Production Variables
| Переменная | Требование в `NODE_ENV=production` |
|---|---|
| `STORAGE_DRIVER` | Строго `r2` (значения `vfs`, `local`, `mock` или пустое значение приводят к fail-closed ошибке старта `STORAGE_DRIVER_INVALID` / `STORAGE_UNCONFIGURED_IN_PRODUCTION`) |
| `R2_ACCOUNT_ID` | ID аккаунта Cloudflare *(обязательно, если не задан `R2_ENDPOINT`)* |
| `R2_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` *(обязательно, если не задан `R2_ACCOUNT_ID`)* |
| `R2_ACCESS_KEY_ID` | Production R2 Access Key ID |
| `R2_SECRET_ACCESS_KEY` | Production R2 Secret Access Key |
| `R2_PATTERN_BUCKET` | Имя приватного Production-бакета (без суффикса `-dev`) |
| `R2_IMAGES_BUCKET` | Имя публичного Production-бакета (без суффикса `-dev`) |
| `R2_PUBLIC_IMAGES_BASE_URL` | Публичный HTTPS CDN URL для `R2_IMAGES_BUCKET` (например, `https://cdn.lekalojiide.com`) |

### 3.2. Необязательные переменные
| Переменная | Назначение |
|---|---|
| `R2_REGION` | По умолчанию в коде `auto` (стандарт Cloudflare R2) |
| `S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Используются **только** при `STORAGE_DRIVER=s3`; при `STORAGE_DRIVER=r2` не требуются |

### 3.3. Локальные Development Variables (НЕ использовать в Production)
- В локальной разработке допускаются `R2_PATTERN_BUCKET` / `R2_IMAGES_BUCKET` с суффиксом `-dev`, отсутствие `R2_PUBLIC_IMAGES_BASE_URL` и fallback на `MockStorageService` при отсутствии ключей. В `NODE_ENV=production` всё это строго заблокировано.

---

## 4. Безопасная процедура проверки соединения (после отдельного разрешения владельца)

1. Задать переменные из раздела 3.1 в защищённом окружении Backend (staging / pre-prod).
2. Проверить успешный старт Backend (`validateR2Config()` проходит без ошибок, `GET /health/ready` возвращает `200`).
3. Выполнить **read-only проверку бакетов** (`HeadBucket` на оба бакета через R2 SDK / AWS CLI с `--endpoint-url`) — подтвердить `200 OK` для обоих бакетов.
4. Подтвердить негативную проверку приватности: прямой анонимный `GET` на `R2_PATTERN_BUCKET` (без подписи) возвращает `403 Forbidden` / `404`.

## 5. Процедура тестовой загрузки и скачивания (только после одобрения владельца)

1. В изолированном тестовом/staging окне (не на реальном товаре каталога) загрузить синтетический 1-страничный тестовый PDF в `R2_PATTERN_BUCKET` под временным префиксом `_smoke/test.pdf`.
2. Сгенерировать Presigned GET URL через `R2StorageService.generatePresignedGetUrl(...)` с TTL `60s`.
3. Выполнить `curl -I "<presigned-url>"` и убедиться, что:
   - статус `200 OK`;
   - заголовок ответа содержит `Cache-Control: private, no-store, max-age=0`;
   - после истечения `60s` повторный запрос возвращает `403 Forbidden`.
4. Удалить синтетический объект `_smoke/test.pdf` сразу после проверки.
5. Зафиксировать факт прохождения в тикете релиза (без публикации ключей и подписанных URL).
