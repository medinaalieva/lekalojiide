# TASK 45 — HERO FEATURED RECOMMENDATION
## Аудит и рекомендация по настройке главного блока витрины (Hero Featured)

**Статус:** только аудит и рекомендация. Опубликованная конфигурация Hero Featured НЕ изменялась.

---

## 1. Текущее состояние Hero Featured

- **Таблица `homepage_configs` в БД:** **пуста (`0` записей)**.
- **Что отдаёт `GET /api/v1/catalog/homepage` и `GET /api/v1/admin/homepage`:**
  Из-за отсутствия записи `hero_featured` в БД backend возвращает зашитый дефолт из `CatalogService.getHomepageConfig()`:
  - `productId`: `null`
  - `title`: `Платье миди «Аида» с запахом`
  - `buttonLink`: `/catalog/plate-midi-aida-s-zapakhom`
  - `imageUrl`: `https://susoqzykfmwivajdkvtb.storage.supabase.co/storage/v1/object/public/product-images/products/1cfe5f94-564b-40dc-81ed-f953f5b2239b/...jpg`
  - `basePrice`: `650`, `bundlePrice`: `1290`

## 2. Почему текущий Hero Featured невалиден

Серверная проверка `heroValidation` в `GET /api/v1/admin/homepage` фиксирует 2 критических нарушения:
1. **Товар не найден (`productExists: false`, HTTP 404):** модели со slug `plate-midi-aida-s-zapakhom` нет в текущей БД.
2. **Изображение недоступно (`imageAccessible: false`, HTTP 540):** внешний URL Supabase возвращает ошибку `540`.

*(На публичной витрине `/` с TASK 42 работает защитный fallback в `HomeView.tsx`, который при `product: null` подставляет первый реальный товар с обложкой, но сама конфигурация `hero_featured` в БД остаётся невалидной и подсвечивается предупреждением в `/admin/homepage`.)*

---

## 3. Доступные реальные опубликованные товары с изображениями

На текущий момент в БД существует **только 1 реальный опубликованный товар с подходящими фотографиями**:

- **«Пальто оверсайз „Чолпон“ (Лимитированная серия)»** (`eea36d83-a7b8-4466-a855-699b7455aeae`)
  - Статус публикации: `isActive: true`
  - Ссылка: `/catalog/palto-oversayz-cholpon` (`HTTP 200`)
  - Обложка: `/images/products/palto-oversayz-cholpon-cover.jpg` (`619 KB`, локальный файл, `HTTP 200`, формат `3:4`)
  - Цена: `550 KGS` (комплект ALL: `1400 KGS`)
  - **Важное условие перед коммерческим запуском:** сейчас на этом товаре активен **Purchase Guard (`BLOCKED 0/16`)** из-за отсутствия PDF-файлов и инструкции, а также прикреплена 3D-заглушка (`992 B`).

---

## 4. Рекомендация

1. **Можно и нужно использовать «Пальто оверсайз „Чолпон“»** в качестве флагманского товара Hero Featured — **после** выполнения чек-листа из `TASK_45_CATALOG_CONTENT_CHECKLIST.md` (загрузка проверенных PDF `A4` / `PLOTTER_900` и инструкции, удаление 3D-демо, переход статуса Purchase Guard в **`READY`**).
2. **Как безопасно применить (после одобрения владельца):**
   - Открыть `/admin/homepage` → вкладка «Хит сезона (Флагман)»;
   - Выбрать товар **«Пальто оверсайз „Чолпон“ (Лимитированная серия)»**;
   - Проверить, что `buttonLink = /catalog/palto-oversayz-cholpon` и `imageUrl = /images/products/palto-oversayz-cholpon-cover.jpg`;
   - Нажать «Сохранить» — это создаст валидную запись `hero_featured` в таблице `homepage_configs`, и панель `heroValidation` перейдёт в зелёный статус **«Конфигурация Hero Featured валидна»**.
3. **В будущем:** при появлении новых флагманских платьев/костюмов достаточно будет переключить модель в `/admin/homepage` — встроенная проверка `heroValidation` не позволит незаметно опубликовать битую ссылку или недоступное фото.
