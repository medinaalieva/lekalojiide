# TASK 60 — Frontend Desktop & Mobile QA Report

**Проект:** LEKALO ZHIIDE  
**Дата аудита:** 2026-12-04  
**Среда проверки:** Локальная сборка Next.js 13.5.6 (`http://localhost:3001`) + свежесобранный Backend NestJS/Fastify (`http://localhost:4000`).  
**Режим:** Строго READ-ONLY (без оформления заказов, платежей, загрузок или изменений данных; выполнена только авторизация локального dev-администратора для просмотра `/cabinet/*` и `/admin/*`).  
**Host-verified origin:** `http://localhost:3001` (`blocked_origins: none`).  
**Последний подтверждённый скриншот:** `browser_evidence/08d38550-eb33-4373-bdef-df98ea593d26/final_step_49.png`.

---

## 1. Результаты проверки 10 маршрутов (Desktop `1440×900` и Mobile `390×844`)

| # | Маршрут | Роль | Desktop `1440×900` (overflow / console / API 5xx) | Mobile `390×844` (overflow / console / API 5xx) | Наблюдения UX/UI |
|---:|---|---|---|---|---|
| 1 | `/` | Гость | HTTP 200 \| `0px` \| 1 console err (гостевой `auth/me` 401) \| 0 API 5xx | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | Hero, карточка «Чолпон», категории и популярные модели отображаются чисто. |
| 2 | `/catalog` | Гость | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | 19 моделей, поиск, сортировка, сайдбар фильтров (desktop) и toggle фильтров (mobile) работают корректно. |
| 3 | `/catalog/palto-oversayz-cholpon` | Гость | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | Выбор режима (`Один размер от 550 KGS` / `Комплект ALL 1 400 KGS`, выгода `800 KGS (36%)`), размеры `42–48`, ростовки `164-170`/`170-176`, форматы `А4`/`Плоттер 900 мм`. Баннер Purchase Guard («Отсутствует инструкция по пошиву (PDF)») и disabled CTA «Выкройка пока готовится» работают корректно. |
| 4 | `/cart` | Гость | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | Чистое состояние пустой корзины с кнопкой перехода в каталог. |
| 5 | `/login` | Гость | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | Форма входа корректна, после входа администратора происходит редирект на `/admin`. |
| 6 | `/register` | Гость | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | Карточка регистрации читаема; мелкий косметический нюанс на `390px`: placeholder поля пароля слегка обрезается справа (`0-9)`). |
| 7 | `/cabinet` | Admin | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | Баннер админки, профиль, навигационные пилюли (скролл внутри контейнера без переполнения страницы) и история заказов. |
| 8 | `/cabinet/measurements` | Admin | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | Все 6 полей мерок (`Рост`, `ОГ`, `ОТ`, `ОБ`, `Дтс`, `Др`), карточка подбора размера и гайд отображаются ровно. |
| 9 | `/admin/products` | Admin | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | KPI-карточки (`19` товаров, `0` READY, `19` BLOCKED, `18` тестовых E2E), фильтры и таблица в `overflow-x-auto` на mobile (`0px` overflow страницы). |
| 10 | `/admin/products/eea36d83-a7b8-4466-a855-699b7455aeae/files` | Admin | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | HTTP 200 \| `0px` \| 0 console \| 0 API 5xx | Прогресс-бар (`0/16 вариантов проверены`, `0%`), причины блокировки (`MISSING_INSTRUCTIONS`, `NO_DIGITAL_FILE`), матрица `4×2×2`, реестр 16 файлов и Bulk Upload dropzone (до 50 PDF / 150 МБ) отображаются чисто; на `390px` таблицы внутри scroll-обёрток (`0px` overflow). |

---

## 2. Выявленные неблокирующие замечания (Warnings)

1. **Гостевая загрузка `/`:** При первом заходе гостя без сессии `cart-context` логирует в консоль `ApiError: Срок действия токена истек` (ожидаемые `401`/`400` на `/auth/me`, `/cart`, `/auth/refresh`) — не ломает UI, но желательно подавить console.error в будущем патче.
2. **Тестовые E2E-товары в локальной БД:** В локальной базе `lekalo_zhiide` присутствуют `18` тестовых E2E-товаров (созданных предыдущими тестами). Очистка тестового каталога перед коммерческим запуском зафиксирована в `docs/TASK_45_TEST_PRODUCTS_CLEANUP_PLAN.md` и `docs/TASK_50_TEST_CATALOG_CLEANUP_PLAN.md`.
3. **Косметика на `390px`:** Небольшая обрезка длинного placeholder пароля на `/register` и перенос slug-бейджа в 2 строки на `/admin/products/[id]/files`.

---

## 3. Вердикт Frontend QA

**PASS WITH WARNINGS** — `0` белых экранов, `0` `ChunkLoadError`, `0` ошибок `5xx`, `0px` горизонтального переполнения на всех 10 маршрутах в Desktop (`1440×900`) и Mobile (`390×844`).
