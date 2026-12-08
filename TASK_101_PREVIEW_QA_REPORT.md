# TASK 101 — PREVIEW ACCESS & VISUAL QA REPORT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design` (HEAD `7b8f2d25312883d5437c1cf1203f68974bc4b0fc`)  
**Preview URL:** `https://lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app`  
**Дата:** 2026-12-07

---

## 1. Проверка доступа к Preview

- При открытии `https://lekalojiide-git-adilet-site-design-medinaalievait-1908.vercel.app` браузер перенаправляется на страницу входа **`https://vercel.com/login`** (`Login – Vercel`).
- **Подтверждённый скриншот:** `/Users/user/.gemini/antigravity/brain/eee7b5d1-1852-4407-9768-985bd59fc87e/browser_evidence/22a313b2-2543-4407-9768-985bd59fc87e/final_step_8.png`.
- **Причина:** в проекте `medinaalievait-1908/lekalojiide` включена **Vercel Deployment Protection** для Preview-деплоев.
- Обход защиты не выполнялся; Production (`https://lekalojiide.vercel.app`) для подмены не использовался; изменений кода, деплоя и миграций не выполнялось.

---

## 2. Короткая инструкция для владелицы: как безопасно дать временный доступ к Preview

*(Без передачи пароля от Vercel и без изменения настроек Production.)*

### Вариант 1 (самый простой и безопасный — 1 минута): Shareable Preview Link
1. Откройте [https://vercel.com](https://vercel.com) и войдите в аккаунт (`medinaalievait-1908`).
2. Откройте проект **`lekalojiide`** → вкладка **Deployments**.
3. Найдите последний Preview-деплой ветки **`adilet/site-design`** (коммит `7b8f2d2`).
4. Откройте его и нажмите кнопку **Share** (Поделиться) в правом верхнем углу.
5. Включите **Anyone with the link can view** (или скопируйте сгенерированную временную ссылку с токеном доступа) и отправьте эту ссылку разработчику.
   - Ссылка открывает **только** этот Preview-деплой и не даёт доступа к аккаунту Vercel или к настройкам Production.
   - После проверки QA доступ по ссылке можно выключить одной кнопкой в том же окне **Share**.

### Вариант 2 (если удобнее войти на месте): Вход в Vercel в окне браузера
- Войти в свой аккаунт Vercel (`medinaalievait-1908`) в уже открытой вкладке `Login – Vercel`, после чего разработчик/агент сразу выполнит визуальную проверку всех 7 разделов (главная, каталог, карточки, мобильная версия, навигация, корзина/чекаут, личный кабинет, 3D-модели).

---

## 3. Итоги TASK 101

- **PREVIEW ACCESS:** `BLOCKED` (Vercel Deployment Protection → `https://vercel.com/login`)
- **VISUAL QA:** `BLOCKED` (интерфейс Preview не открылся из-за авторизации Vercel)
- **Найденные проблемы:** визуальные и функциональные ошибки интерфейса не выявлены, так как Preview недоступен без авторизации; единственный блокер на этом этапе — закрытый доступ к Preview в Vercel.
- **Что исправлено:** ничего (изменения кода не требовались и не вносились).
- **Что требуется от владелицы:**
  1. Для **Preview Visual QA (TASK 101):** создать **Shareable Preview Link** для последнего Preview ветки `adilet/site-design` (коммит `7b8f2d2`) в Vercel Dashboard **или** войти в Vercel в открытом окне браузера.
  2. Параллельно для **Database Restore Drill (TASK 97–100):** создать ветку `restore-drill-task97` в Neon Console и передать временный доступ через одноразовый защищённый канал + сообщить тариф и глубину PITR.
- **Следующий шаг к Production:** после получения Shareable Preview Link выполнить полную визуальную проверку Preview (Desktop + Mobile + 3D + корзина/чекаут/кабинет), параллельно завершить Neon Restore Drill + тестовый `prisma migrate deploy` на `restore-drill-task97`, и только после прохождения обоих этапов и проверки Production R2 env-переменных планировать релиз в `main`.
