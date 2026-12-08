# TASK 91 — PREVIEW BROWSER QA REPORT (LEKALO ZHIIDE)

**Проект:** LEKALO ZHIIDE (`https://github.com/medinaalieva/lekalojiide`)  
**Ветка:** `adilet/site-design` (`c5c054857a358bcc4be65d45f4768eb2b38120b5` / `4354ef772dd87f9840569e025bccf2dd5e0f2336`)  
**Preview URL:** `https://lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app`  
**Дата проверки:** 2026-12-07  
**Общий статус:** **BLOCKED (Vercel Deployment Protection / `AUTH_REQUIRED`)**

---

## 1. Фактический результат проверки в браузере

При переходе на Preview URL `https://lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app` Vercel автоматически перенаправляет браузер на страницу авторизации:

- **Редирект:** `https://vercel.com/login?next=%2Fsso-api%3Furl%3Dhttps%253A%252F%252Flekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app%252F...`
- **Заголовок страницы:** `Login – Vercel` (`Log in to Vercel`)
- **Скриншот-доказательство:** `/Users/user/.gemini/antigravity/brain/eee7b5d1-1852-4407-9768-985bd59fc87e/browser_evidence/22a313b2-2543-466c-b788-55d72e376b42/final_step_2.png`
- **Причина блокировки:** в проекте `medinaalievait-1908/lekalojiide` включена **Vercel Deployment Protection (Vercel Authentication)** для Preview-деплоев, а локальная сессия не авторизована в аккаунте владелицы `medinaalievait-1908`.

Согласно ограничениям, обход защиты не предпринимался, Production (`https://lekalojiide.vercel.app`) для подмены не использовался, данные/миграции/деплои не запускались.

---

## 2. Матрица проверок (PASS / FAIL / BLOCKED)

| Раздел QA | Desktop (`1440×900`) | Mobile (`390×844`) | Статус | Причина |
|---|---|---|---|---|
| Главная страница (`/`) | Не достигнута | Не достигнута | **BLOCKED** | Vercel Deployment Protection (`vercel.com/login`) |
| Каталог и карточки товаров (`/catalog`, `/catalog/<slug>`) | Не достигнуты | Не достигнуты | **BLOCKED** | Vercel Deployment Protection (`vercel.com/login`) |
| Адаптивность (Desktop / Mobile) | Не проверена | Не проверена | **BLOCKED** | Vercel Deployment Protection (`vercel.com/login`) |
| 3D-конструктор и просмотрщик моделей (`/constructor`, `<model-viewer>`) | Не достигнуты | Не достигнуты | **BLOCKED** | Vercel Deployment Protection (`vercel.com/login`) |
| Навигация | Не проверена | Не проверена | **BLOCKED** | Vercel Deployment Protection (`vercel.com/login`) |
| Корзина и чекаут до оплаты (`/cart`, `/checkout`) | Не достигнуты | Не достигнуты | **BLOCKED** | Vercel Deployment Protection (`vercel.com/login`) |
| Личный кабинет (`/cabinet`, `/login`) | Не достигнуты | Не достигнуты | **BLOCKED** | Vercel Deployment Protection (`vercel.com/login`) |
| Ошибки интерфейса и JavaScript | Не проверены | Не проверены | **BLOCKED** | Vercel Deployment Protection (`vercel.com/login`) |

---

## 3. Как безопасно разблокировать Preview Browser QA

Выберите один из двух штатных способов (без отключения безопасности Production):

1. **Авторизоваться в Vercel (`medinaalievait-1908`)** в открытой панели браузера — после входа я сразу продолжу QA в той же вкладке.
2. **Или создать Shareable Preview Link** в Vercel Dashboard (`medinaalievait-1908/lekalojiide` → Preview Deployment `3r8dTaG7q5awNhNLzzVoYedYaJ4U` → **Share**) и передать ссылку — она даёт доступ только к этому Preview-деплою без открытия аккаунта.
