# LEKALOZHIYDE — FINAL SMOKE TEST REPORT (PAYMENTS EXCLUDED)

> **Дата:** 2026-12-03 | **Ветка:** `adilet/site-design` | **Оплата:** не тестировалась и не изменялась.

## 1. Живой аудит сайта в браузере (`http://localhost:3001`)
- **Desktop (`1440×900`):**
  - `/`, `/catalog`, `/catalog/palto-oversayz-cholpon`, `/cart`, `/login`, `/register` — все **HTTP 200 OK**, **0 ошибок в консоли браузера**.
  - Галерея товара (4 фото + переключение), селекторы размера (`42`→`44`), роста (`164-170`→`170-176`) и формата (`A4`→`Plotter 900`) работают интерактивно.
  - Purchase Guard корректно блокирует кнопку покупки чернового товара («Выкройка пока готовится»).
  - **Выявлено и исправлено:** на главной странице fallback hero-изображения указывал на устаревший недоступный URL `storage.supabase.co` (HTTP 540). Заменено на локальный `/images/products/palto-oversayz-cholpon-cover.jpg` в `HomeView.tsx` и `admin/homepage/page.tsx`.
- **Mobile (`390×844`):**
  - **0 горизонтального переполнения** (`body` 384px на экране 390px) на всех страницах.
  - Мобильное меню («Меню» 36×36) открывается и закрывается корректно, все ссылки читаемы и кликабельны; drawer фильтров в `/catalog` работает.

## 2. Автоматические проверки, сборки и E2E (exit codes)
- `npx prisma validate` — **exit 0 (PASS)**
- Backend `npm run build` (`tsc -p tsconfig.build.json`) — **exit 0 (PASS)**
- Frontend `npx tsc --noEmit` — **exit 0 (PASS)**
- Frontend production `npm run build` (`next build`) — **exit 0 (PASS, 33/33 маршрутов)**
- Полный `npm test` (12 наборов) — **exit 0 (PASS)**
- `stage-19` (8/8), `stage-20` (6/6), `stage-21` (5/5), `stage-22` (12/12), `stage-23` (6/6), `stage-24` (4/4), `stage-25` (4/4), `stage-26` (5/5) — **50/50 PASS (exit 0)**
