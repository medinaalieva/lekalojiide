# LEKALOZHIYDE — STAGE 8.5.2: FULL APPLICATION-LEVEL R2 E2E VERIFICATION REPORT

**Дата проведения:** 27 ноября 2026 г.  
**Рабочая ветка:** `adilet/site-design`  
**Базовый коммит:** `2695fb56c3d3f619cbad25f0706f0c426214b1dc`  
**Ответственный за проект и приёмку:** Адилет (`admin@lekalojiide.com`)  
**Используемый драйвер хранилища:** `STORAGE_DRIVER=r2`  
**Development-бакеты Cloudflare R2:**  
- Приватные лекала: `lekalojiide-pattern-files-dev`  
- Публичные изображения: `lekalojiide-product-images-dev`  
- Публичный CDN URL: `https://pub-23a4d95a96b748a89ae4255af983d047.r2.dev`  

---

## 1. PREFLIGHT & ИНИЦИАЛИЗАЦИЯ

| Параметр | Ожидание | Фактический результат | Статус |
| :--- | :--- | :--- | :--- |
| **Git Branch** | `adilet/site-design` | `adilet/site-design` | **MATCH** |
| **Pre-stage HEAD** | `2695fb5` | `2695fb56c3d3f619cbad25f0706f0c426214b1dc` | **MATCH** |
| **Backend Runtime** | Fastify / NestJS port 4000 | Запущен (PID 60598, `STORAGE_DRIVER=r2`) | **ACTIVE** |
| **Database** | PostgreSQL 16 (Local) | `localhost:5432/lekalo_zhiide` | **HEALTHY** |
| **Единственный администратор** | `admin@lekalojiide.com` | Присутствует, учётная запись сохранена | **CONFIRMED** |
| **Секреты и ключи** | Маскирование в логах | Префиксы `be0e...9e80`, токены и ссылки скрыты | **PROTECTED** |

---

## 2. МАТРИЦА E2E-ТЕСТИРОВАНИЯ И РЕЗУЛЬТАТЫ

Тестовый набор `tests/stage-8-5-2-app-r2-e2e.test.ts` проверил сквозные сценарии взаимодействия прикладных модулей магазина с реальной инфраструктурой Cloudflare R2.

### Сводная таблица сценариев

| № | Модуль / Сценарий | Метод / Endpoint | Ожидаемый код | Фактический код | Статус |
|---|---|---|---|---|:---:|
| **1.1** | Прямой анонимный GET к S3 Endpoint | `GET https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${bucket}/${key}` | `400 InvalidArgument` / `403` | **400 InvalidArgument** | **PASS** |
| **1.2** | GET с фальсифицированной подписью SigV4 | `GET ...&X-Amz-Signature=0000...` | `403 SignatureDoesNotMatch` | **403 Forbidden** | **PASS** |
| **1.3** | Доступ к приватному лекалу через публичный CDN картинок | `GET https://pub-...r2.dev/${patternKey}` | `404 Not Found` | **404 Not Found** | **PASS** |
| **1.4** | Попытка вызвать `getPublicUrl` для приватного бакета | Внутренний метод сервиса | Exception `PUBLIC_ACCESS_FORBIDDEN_FOR_PATTERNS` | **403 Forbidden** | **PASS** |
| **2.1** | Загрузка PDF-выкройки администратором через API | `POST /api/v1/admin/storage/upload-pattern` | `201 Created` | **201 Created** | **PASS** |
| **2.2** | Физическое присутствие PDF в Cloudflare R2 | S3 `HeadObject` в `lekalojiide-pattern-files-dev` | `Content-Type: application/pdf`, совпадение байт | **335 байт, application/pdf** | **PASS** |
| **2.3** | Связка в PostgreSQL (`DigitalFile` / `FileVersion`) | Запись в БД, статус `isVerified=true`, SHA-256 | Запись создана, хеш совпадает | **PASS** |
| **3.1** | Запрос временной ссылки без авторизации | `POST /api/v1/cabinet/files/:id/download-url` | `401 Unauthorized` | **401 Unauthorized** | **PASS** |
| **3.2** | Запрос ссылки на несуществующее право | `POST /api/v1/cabinet/files/0000.../download-url` | `404 Not Found` | **404 Not Found** | **PASS** |
| **3.3** | IDOR-защита (Покупатель 1 запрашивает право Покупателя 2) | `POST /api/v1/cabinet/files/${otherId}/download-url` | `403 Forbidden` / `404 Not Found` | **403 Forbidden** | **PASS** |
| **3.4** | Генерация Presigned URL легитимному покупателю | `POST /api/v1/cabinet/files/:id/download-url` | `200 OK`, `X-Amz-Expires=600`, TTL 600с | **200 OK (TTL 600s)** | **PASS** |
| **3.5** | Реальное скачивание файла из R2 по выданной ссылке | `GET ${downloadUrl}` | `200 OK`, `Content-Disposition: attachment`, SHA-256 | **200 OK (SHA-256 совпал)** | **PASS** |
| **3.6** | Повторное скачивание покупателем | `POST /api/v1/cabinet/files/:id/download-url` | `200 OK` | **200 OK** | **PASS** |
| **3.7** | Аудит скачиваний в `DownloadLog` | PostgreSQL `download_logs` | Фиксация IP, UserAgent, userId | **Запись создана** | **PASS** |
| **3.8** | Запрет скачивания после отзыва права (`REVOKED`) | `POST /api/v1/cabinet/files/:id/download-url` | `403 ENTITLEMENT_REVOKED` | **403 Forbidden** | **PASS** |
| **4.1** | Загрузка изображения товара через API | `POST /api/v1/admin/storage/upload-image` | `201 Created`, привязка к `product_images` | **201 Created** | **PASS** |
| **4.2** | Физическое присутствие изображения в R2 | S3 `HeadObject` в `lekalojiide-product-images-dev` | `Content-Type: image/png`, размер совпадает | **68 байт, image/png** | **PASS** |
| **4.3** | Публичное скачивание через CDN без авторизации | `GET https://pub-...r2.dev/products/...` | `200 OK`, `image/png` | **200 OK** | **PASS** |
| **4.4** | Связка в PostgreSQL (`ProductImage`) | `product_images` запись с `isCover=true` | Запись создана и привязана | **PASS** |
| **5.1** | Запрос отсутствующего объекта из R2 | S3 `GetObject` несуществующего ключа | `FILE_NOT_FOUND` (404/400) | **FILE_NOT_FOUND** | **PASS** |
| **5.2** | Идемпотентность удаления несуществующего ключа | S3 `DeleteObject` несуществующего ключа | Без исключения (`HTTP 204/200`) | **Успешно завершено** | **PASS** |
| **5.3** | Блокировка опасных файлов (`.exe`, `.sh`) | `uploadFile` с расширением `.exe` | `FILE_TYPE_NOT_ALLOWED` | **400 Bad Request** | **PASS** |
| **5.4** | Защита от скрытого отката на mock при неполном `.env` | `validateStartupConfig()` без `R2_ACCESS_KEY_ID` | `R2_CONFIG_INVALID` | **R2_CONFIG_INVALID** | **PASS** |

---

## 3. ПОЛНАЯ РЕГРЕССИОННАЯ ПРОВЕРКА

Выполнен прогон всего набора тестов приложения (`npm test`):
- `tests/auth.test.ts` — **31/31 PASS**
- `tests/health.test.ts` — **3/3 PASS**
- `tests/auth-http.test.ts` — **6/6 PASS**
- `tests/catalog.test.ts` — **6/6 PASS**
- `tests/catalog-e2e.test.ts` — **10/10 PASS**
- `tests/cart-orders.test.ts` — **5/5 PASS**
- `tests/cart-orders-e2e.test.ts` — **15/15 PASS**
- `tests/payment.test.ts` — **5/5 PASS**
- `tests/payment-e2e.test.ts` — **13/13 PASS**
- `tests/cabinet.test.ts` — **8/8 PASS**
- `tests/cabinet-e2e.test.ts` — **16/16 PASS**
- `tests/admin-users-stats.test.ts` — **4/4 PASS**
- `tests/stage-8-5-2-app-r2-e2e.test.ts` — **5/5 PASS**

**Итого:** 127 тестов успешно пройдены, 0 ошибок.

---

## 4. ОЧИСТКА ТЕСТОВОГО ОКРУЖЕНИЯ

В секции `after` тестового набора выполнена полная очистка:
1. **Cloudflare R2:** все тестовые объекты с префиксами `__stage8_5_test__/`, `patterns/`, `products/` удалены из обоих бакетов (`lekalojiide-pattern-files-dev`, `lekalojiide-product-images-dev`).
2. **PostgreSQL:** удалены тестовые записи пользователей (`e2e_buyer_*`), заказов (`ORD-E2E-*`), позиций, прав скачивания, логов аудита, изображений, файлов и товаров.
3. Состояние базы данных и облачных бакетов полностью возвращено к исходному.

---

## 5. ВЫВОДЫ И ОГРАНИЧЕНИЯ

> [!IMPORTANT]
> Настоящее тестирование подтверждает готовность **интеграционного слоя приложения** к работе с Cloudflare R2 в тестовой среде (development buckets). 
> Данный отчёт **НЕ является заявлением о полной готовности к Production Launch**, так как:
> 1. Тестирование проводилось исключительно на development-бакетах (`*-dev`).
> 2. Боевые производственные бакеты (`*-prod`), выделенные DNS-зоны и производственные домены будут настраиваться на соответствующих этапах согласно Master Plan.
> 3. До этапа 14 запрещены любые `git push`, слияния в `main` или production deployment.
