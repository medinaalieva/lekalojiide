# TASK 27 — Cloudflare R2 Final Setup Preparation Report (LEKALO ZHIIDE)

> **Дата:** 2026-12-03 | **Ветка:** `adilet/site-design`  
> **Статус интеграции:** **CODE READY / BLOCKED ON LIVE CREDENTIALS** (программная часть полностью готова к production; запуск ожидает создания бакетов и внесения реальных ключей владельцем).

---

## 1. Что уже работает
- **Драйвер `R2StorageService`** (`src/modules/storage/r2-storage.service.ts`):
  - S3-совместимый клиент AWS SDK v3 (`region: "auto"`, `forcePathStyle: true`).
  - Загрузка (`uploadFile`), чтение (`getObject`), метаданные (`headObject`, `objectExists`), удаление (`deleteFile`), генерация подписанных ссылок (`generatePresignedGetUrl`) и их верификация (`verifyPresignedUrl`).
  - Расчёт `SHA-256` и запись в `Metadata["sha256-checksum"]`.
  - Лимиты размеров: изображения — **10 МБ**, PDF — **30 МБ**, 3D GLB — **50 МБ**.
  - Повторные попытки (3 попытки с exponential backoff) на временные сетевые/5xx/429 ошибки.
  - Маскировка секретов (`maskSecret`) в логах.
- **Fail-closed выбор хранилища (`StorageModule`, `src/modules/storage/storage.module.ts`):**
  - В `NODE_ENV=production` запрещён `STORAGE_DRIVER=mock` и запрещён тихий откат на `MockStorageService` при отсутствии ключей R2.
- **Админ-контроллер (`StorageAdminController`):**
  - Загрузка фото, PDF-выкроек (одиночная и пакетная до 50 файлов / 150 МБ), инструкций, технических рисунков, 3D-моделей с проверкой RBAC, Origin/CSRF, `validatePdfBuffer` и `validateGlbBuffer`.

---

## 2. Что исправлено в Task 27
1. **Запрет `-dev` бакетов в production** (`src/config/r2.config.ts`): `validateR2Config()` при `NODE_ENV=production` теперь требует явного задания `R2_PATTERN_BUCKET`, `R2_IMAGES_BUCKET` и `R2_PUBLIC_IMAGES_URL`, и отклоняет имена бакетов, оканчивающиеся на `-dev`.
2. **Устранение риска Stored XSS через SVG** (`src/config/r2.config.ts`): `image/svg+xml` удалён из `ALLOWED_IMAGE_MIME_TYPES` (оставлены `image/jpeg`, `image/png`, `image/webp`, `image/avif`).
3. **Строгая проверка MIME ↔ расширение** (`src/config/r2.config.ts`, `src/modules/storage/r2-storage.service.ts`): добавлена таблица `ALLOWED_MIME_BY_EXTENSION` — загрузка файла с несовпадающим `Content-Type` (например, `.pdf` с `image/png`) отклоняется с `INVALID_MIME_TYPE`.
4. **Двойная защита приватного бакета** (`src/modules/storage/r2-storage.service.ts`): `uploadFile()` теперь отклоняет `isPublic: true` для `patternBucket` ДО отправки в R2 (в дополнение к запрету в `getPublicUrl()`), а TTL presigned URL жёстко ограничен диапазоном `[60..900]` секунд (по умолчанию `600` с).
5. **Production CORS политика** (`src/config/r2.config.ts`): добавлена `R2_CORS_POLICY_PROD` для доменов `https://lekalojiide.vercel.app`, `https://lekalozhiyde.kg`, `https://www.lekalozhiyde.kg`.

---

## 3. Результаты тестов и сборок
- `npm run build` (`tsc -p tsconfig.build.json`) — **exit 0 (`PASS`)**
- `tests/task-27-r2-production-readiness.test.ts` — **4/4 `PASS` (exit 0)**:
  1. Fail-closed проверка production `validateR2Config` (отсутствие ключей, `-dev` бакеты, отсутствие CDN URL).
  2. Запрет публичного URL и `isPublic: true` загрузки в приватный `patternBucket`.
  3. Запрет исполняемых файлов, SVG XSS, несоответствия MIME расширению и поддельных magic bytes.
  4. Лимиты размера (10/30/50 МБ), проверка просроченных/повреждённых presigned URL, маскировка секретов, `R2_CORS_POLICY_PROD`.
- `tests/stage-25-production-infrastructure.test.ts` — **4/4 `PASS` (exit 0)**.

---

## 4. Точный список переменных окружения и куда их добавлять

Все 7 переменных добавляются **только в секреты Backend-хостинга (Render / Railway / VPS)** — **НЕ в Frontend/Vercel и НЕ в Git**:

| Переменная | Обязательна в Prod | Куда добавить | Назначение |
|---|---|---|---|
| `STORAGE_DRIVER` | Да | Backend Env | Установить значение `r2` |
| `R2_ENDPOINT` | Да | Backend Env | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `R2_ACCESS_KEY_ID` | Да | Backend Env (Secret) | Access Key ID токена R2 |
| `R2_SECRET_ACCESS_KEY` | Да | Backend Env (Secret) | Secret Access Key токена R2 |
| `R2_PATTERN_BUCKET` | Да | Backend Env | Имя приватного бакета (например `lekalojiide-pattern-files-prod`, без `-dev`) |
| `R2_IMAGES_BUCKET` | Да | Backend Env | Имя публичного бакета (например `lekalojiide-product-images-prod`, без `-dev`) |
| `R2_PUBLIC_IMAGES_URL` | Да | Backend Env | Публичный HTTPS CDN URL бакета изображений (например `https://cdn.lekalozhiyde.kg`) |

---

## 5. Настройки, которые должен выполнить владелец в Cloudflare Dashboard
1. Создать **2 отдельных R2-бакета** (регион `auto`):
   - `lekalojiide-pattern-files-prod` — **Public Access строго ВЫКЛЮЧЕН (Private)**. Доступ покупателей только через Presigned GET URL (TTL 600 с).
   - `lekalojiide-product-images-prod` — подключить кастомный домен (например `cdn.lekalozhiyde.kg`) для публичной раздачи фото и 3D-моделей.
2. Применить CORS-политику `R2_CORS_POLICY_PROD` (из `src/config/r2.config.ts`) к бакету изображений (методы `GET`, `HEAD`, доверенные домены витрины).
3. Создать R2 API Token с минимальными правами **Object Read & Write** строго на эти 2 бакета.
4. Добавить 7 переменных окружения в Backend Production Env и проверить `GET /health/ready` → `infrastructure.storageDriver: "r2"`, `infrastructure.r2Configured: true`.

---

## 6. Отсутствующие credentials и итоговая готовность
- **Отсутствуют (ждут владельца):** боевые `R2_ENDPOINT` (Account ID), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, созданные production-бакеты и кастомный CDN URL `R2_PUBLIC_IMAGES_URL`.
- **Готовность интеграции к production:** **КОД ГОТОВ (`PASS`)** — после создания бакетов и ввода 7 переменных окружения интеграция готова к немедленной работе в production без дополнительных правок кода.
