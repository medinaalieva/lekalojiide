# Инструкция для владелицы (Медины): проверка и безопасный Production Deploy LEKALO ZHIIDE

**Проект:** LEKALO ZHIIDE (`https://lekalojiide.vercel.app`)  
**GitHub-репозиторий:** `https://github.com/medinaalieva/lekalojiide`  
**Vercel-проект:** `medinaalievait-1908/lekalojiide`  
**Дата:** 2026-12-08

---

## СТОП: Текущий статус Production — `NO-GO` (НЕ публиковать прямо сейчас!)

По результатам проверки TASK 106–107 **обновлять рабочий сайт (Production) прямо сейчас НЕЛЬЗЯ** — новый код остановит рабочий сервер (`500 FUNCTION_INVOCATION_FAILED`), пока не закрыты **4 обязательных условия**:

1. **B1 — Тестовая проверка миграций и отката БД:** создать в Neon ветку `preview-db` от `main`, проверить тариф/глубину PITR, подключить `DATABASE_URL` и `DIRECT_URL` от `preview-db` **только в Vercel `Preview`** → прогнать 11 миграций на `preview-db`.
2. **B2 — Cloudflare R2 в Vercel `Production`:** подтвердить наличие 7 R2-переменных (с именами бакетов **без `-dev`**) и `DIRECT_URL` в Vercel `Production`.
3. **B3 — Оплата (только Optima Bank, FreedomPay НЕ подключать):** либо дождаться официальной API-документации и Sandbox от **Optima Bank**, либо отдельно согласовать с разработчиком безопасный режим витрины (`PAYMENT_GATEWAY=DISABLED`, без фиктивных оплат).
4. **B4 — Финальная проверка Preview с БД:** после B1 проверить вход/выход в `/admin`, каталог, 3D-модели и чекаут на Preview.

> Используйте эту инструкцию **для проверки настроек сейчас**, а шаг публикации (Раздел 6) выполняйте **ТОЛЬКО после закрытия B1–B4 и явного статуса `GO`**.

---

## 1. Как открыть проект Vercel `lekalojiide`

1. Откройте [https://vercel.com](https://vercel.com) и войдите в свой аккаунт (`medinaalievait-1908` / `medialieva04@gmail.com`).
2. На главной странице нажмите на проект **`lekalojiide`**.

---

## 2. Как проверить выбранную GitHub-ветку

1. Внутри проекта `lekalojiide` откройте **Settings → Git**.
2. В разделе **Production Branch** должна стоять ветка **`main`** (это гарантирует, что тестовые правки в `adilet/site-design` никогда не попадут на рабочий сайт случайно).
3. **Не переключайте** Production Branch на `adilet/site-design` вручную!

---

## 3. Как увидеть последний Preview

1. Откройте вкладку **Deployments** в проекте `lekalojiide`.
2. В списке деплоев найдите строки со значком **`Preview`** и веткой **`adilet/site-design`** (самая верхняя строка — последний коммит из GitHub).
3. Нажмите на этот Preview-деплой → кнопка **Visit** (для просмотра под вашим аккаунтом) или **Share** (чтобы создать/отключить ссылку для просмотра без входа в Vercel).

---

## 4. Какие Production Environment Variables должны быть проверены

Откройте **Settings → Environment Variables** и выберите фильтр **`Production`**. Значения никому в чат отправлять **не нужно** — проверьте только наличие правильных имён:

| Группа | Обязательные имена переменных (фильтр `Production`) | Важное условие |
|---|---|---|
| **База данных (Neon)** | `DATABASE_URL`, `DIRECT_URL` | Указывают на основную ветку Neon **`main`** (НЕ `preview-db`!) |
| **Безопасность** | `JWT_SECRET`, `ALLOWED_ORIGINS` | `JWT_SECRET` ≥ 32 символа; `ALLOWED_ORIGINS` без `localhost` |
| **Cloudflare R2 (обязательно, fail-closed)** | `STORAGE_DRIVER` (`r2`), `R2_ENDPOINT` (или `R2_ACCOUNT_ID`), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PATTERN_BUCKET`, `R2_IMAGES_BUCKET`, `R2_PUBLIC_IMAGES_URL` | Имена бакетов **НЕ должны заканчиваться на `-dev`**; `R2_PUBLIC_IMAGES_URL` — рабочий HTTPS CDN |
| **Оплата (только Optima Bank)** | `PAYMENT_GATEWAY=OPTIMA_BANK` + ключи Optima *(после получения официальной API-документации и Sandbox)* | **FreedomPay не подключать!** Без настроенного шлюза (или согласованного режима витрины) Production Backend не запустится |
| **Почта (Resend)** | `RESEND_API_KEY`, `MAIL_FROM` | Проверенный домен в Resend (если нужны письма восстановления пароля и чеки) |

---

## 5. Как убедиться, что используется правильная Production DB

1. В Vercel откройте вкладку **Storage** → подключённая база **Neon** → **Open in Neon**.
2. В Neon Console откройте **Branches**:
   - Основная рабочая база — ветка **`main`** (со значком **Default / Primary**).
   - Тестовая база для Preview — отдельная ветка **`preview-db`**.
3. В **Settings → Restore** проверьте, что включена история восстановления (**PITR**), и зафиксируйте глубину (например, 24 часа / 7 дней).
4. Убедитесь, что в Vercel для **`Production`** указан адрес хоста от **`main`**, а для **`Preview`** — от **`preview-db`**.

---

## 6. Как выполнить Production Deploy из GitHub (ТОЛЬКО после закрытия B1–B4 и статуса `GO`)

1. Убедитесь, что перед публикацией снят свежий backup / проверен Neon PITR.
2. В GitHub (`https://github.com/medinaalieva/lekalojiide`) откройте **Pull Requests** → создайте Pull Request из ветки **`adilet/site-design`** в **`main`**.
3. Дождитесь зелёных проверок CI и подтверждения разработчика, что 11 миграций Prisma готовы к применению на Production БД через `DIRECT_URL`.
4. Нажмите **Merge pull request** в `main` — Vercel автоматически соберёт и опубликует новую версию на `https://lekalojiide.vercel.app`.
5. Выполните применение миграций Prisma (по согласованному окну с разработчиком).

---

## 7. Как проверить сайт после публикации (5-минутный чек-лист)

1. Откройте `https://lekalojiide.vercel.app/health` — должно вернуть `{"status":"ok",...}`.
2. Откройте `https://lekalojiide.vercel.app/health/ready` — должно вернуть `"status":"ready"` и `"database":{"status":"connected"}`.
3. Откройте главную `/` и `/catalog` с компьютера и телефона — фото и карточки загружаются, тестовых товаров (`sgsgesg`) нет.
4. Откройте `/admin` без входа — должен быть экран «Доступ ограничен».
5. Войдите через `/login?redirect=%2Fadmin` под своим аккаунтом администратора — админка открывается, выход работает.

---

## 8. Как откатить деплой при проблемах (за 30 секунд)

### Откат сайта (Vercel Instant Rollback)
1. В Vercel (`medinaalievait-1908/lekalojiide`) откройте вкладку **Deployments**.
2. Найдите предыдущий рабочий Production-деплой (со статусом `Ready`, который работал до обновления).
3. Нажмите **`⋯` (три точки)** справа от него → **Instant Rollback** → подтвердите.
4. Через 10–30 секунд сайт вернётся на предыдущую рабочую версию.

### Откат базы данных (если применялись миграции)
1. Откройте **Neon Console** → проект `lekalojiide` → ветка **`main`** → **Restore**.
2. Выберите точку времени **до начала обновления** (через PITR) и восстановите состояние базы.
