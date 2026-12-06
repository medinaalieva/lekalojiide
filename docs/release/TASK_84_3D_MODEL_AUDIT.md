# TASK 84 — 3D Model Audit & Viewer Hardening (LEKALO ZHIIDE)

**Дата аудита:** 2026-12-06  
**Статус 3D-движка и UI:** **PASS (Desktop `1440×900` + Mobile `390×844`)**  
**Статус боевых 3D-ассетов:** **BLOCKED (внешний блокер `3D-01` — отсутствуют реальные production `.glb` файлы изделий от владельца)**

---

## 1. Найденная реализация 3D-моделей в проекте

- **Витринный 3D-вьюер:** `frontend/src/components/catalog/GarmentModelViewer.tsx` (`@google/model-viewer`).
- **CAD / симуляционный 3D-вьюер (админка):** `frontend/src/components/constructor/ClothSimulationViewer.tsx`.
- **Записи в БД (`ProductModel3D`):** `1` запись (`palto-oversayz-cholpon`, `/models/palto-cholpon-sample.glb`, `992` байта, `isPublished: true`, `isDemo: true`, название `[ДЕМО-ОБРАЗЕЦ] Инженерный тест 3D-рендера`).
- **Production-изоляция:** в `NODE_ENV=production` `buildPublicModels3dWhere` автоматически скрывает `isDemo: true` модели с публичной витрины, оставляя их доступными администратору.

---

## 2. Выполненные исправления и улучшения 3D-вьюеров

1. **`GarmentModelViewer.tsx`:**
   - Добавлена явная обработка ошибок инициализации WebGL (`viewerInitError`) и загрузки `.glb` файла (`modelLoadError`) с кнопкой повторной загрузки (`handleRetryLoad`) — без подмены 3D-модели статической картинкой.
   - Добавлены явные кнопки масштабирования (`adjustZoom`, `zoomPercent` 50–200%), синхронизация пресетов камеры (`Спереди`, `Сбоку`, `Сзади`), `Авто-вращение`, `Сбросить ракурс` и полноэкранный режим.
   - Добавлен `touch-action="pan-y"` для сохранения вертикальной прокрутки страницы на мобильных устройствах.
   - Исправлено форматирование размера файла (`formatModelSize` корректно выводит Б / КБ / МБ вместо `0.00 МБ` для малых тестовых файлов).
2. **`ClothSimulationViewer.tsx`:**
   - Добавлена обработка ошибок инициализации WebGL и повреждённого base64 GLB (`viewerError`).
   - Добавлены `touch-action="pan-y"` и границы орбиты камеры (`min-camera-orbit` / `max-camera-orbit`).

---

## 3. Фактическая проверка в браузере (Desktop `1440×900` & Mobile `390×844`)

- Маршрут: `http://localhost:3001/catalog/palto-oversayz-cholpon` → вкладка `3D-просмотр`.
- `<model-viewer>` смонтировался без ошибок, `GET /models/palto-cholpon-sample.glb` → `HTTP 200`.
- Отображается честный бейдж **`ДЕМО-ОБРАЗЕЦ`**.
- Проверены вживую: `Спереди`, `Сбоку`, `Сзади`, `+` / `−` масштаб, `Авто-вращение` (`false` ↔ `true`), `Сбросить ракурс` и вращение мышью/касанием — `0` ошибок консоли, `0px` горизонтального скролла (`350px` вьюер в `384px` мобильном viewport).
- Host-verified скриншот: `/Users/user/.gemini/antigravity/brain/1fd77f7b-ad5f-4ee8-b4f0-9fcaeea2a10a/browser_evidence/22e71762-9896-4a9e-ab2f-44e18d25b000/final_step_14.png`.

---

## 4. Внешний блокер по 3D (`3D-01`)

- В репозитории и БД присутствует **только** инженерный демо-образец (`992` байта, `isDemo: true`).
- Настоящие производственные 3D-модели изделий (`.glb` из CLO3D/Marvelous Designer с реальной посадкой ткани) отсутствуют и должны быть переданы владельцем (опционально для запуска продаж, так как `isDemo: true` автоматически скрывается в Production и не блокирует продажу PDF-выкроек, если владелец решит запускаться сначала с фото + CAD-техрисунками).
