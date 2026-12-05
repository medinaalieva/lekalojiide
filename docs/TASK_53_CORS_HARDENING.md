# TASK 53 — PRODUCTION CORS HARDENING

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Изменённый файл:** `src/config/http.config.ts`  
**Статус:** **`PASS`** (локально подтверждено; финальный production-домен задаётся через `ALLOWED_ORIGINS` в hosting env)

---

## 1. Обнаруженный дефект (из TASK 52)

В `src/config/http.config.ts` массив `DEFAULT_ALLOWED_ORIGINS` безусловно включал `...DEV_ORIGINS` (`http://localhost:3000`, `http://localhost:3001`, `http://localhost:5173`, `http://127.0.0.1:*`), из-за чего `localhost` оставался разрешённым в CORS и CSRF Origin-проверках даже при `NODE_ENV=production`.

---

## 2. Выполненные исправления (`src/config/http.config.ts`)

1. **Исключение `DEV_ORIGINS` из production:**
   - `...DEV_ORIGINS` удалён из `DEFAULT_ALLOWED_ORIGINS`.
   - `DEV_ORIGINS` добавляются строго только при `env.NODE_ENV !== "production"`.
   - Добавлена функция `isLocalhostOrigin(origin)`: в `NODE_ENV=production` любые `localhost`, `127.0.0.1` и `::1` отклоняются fail-closed, даже если случайно переданы в `ALLOWED_ORIGINS`.
2. **Запрет wildcard `*` при `credentials: true`:**
   - `getAllowedOrigins()` отфильтровывает любые значения, содержащие `*`.
   - `isAllowedOrigin()` немедленно возвращает `false` для `*` или шаблонов с `*`.
   - `getCorsOptions()` сохраняет `credentials: true` для работы `HttpOnly` cookie-авторизации.
3. **Сохранение production-доменов и совместимости:**
   - Сохранены существующие production origins (`https://lekalojiide.vercel.app`, `https://lekalo-zhiide.kg`, `https://www.lekalo-zhiide.kg`, `https://admin.lekalo-zhiide.kg`) плюс динамическое чтение `ALLOWED_ORIGINS`, `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_URL`.
   - Новые неподтверждённые домены не выдумывались.

---

## 3. Тестовое покрытие (`tests/task-53-infra-hardening.test.ts`)

- `CORS 1`: `NODE_ENV=production` отклоняет `localhost:3000`, `localhost:3001`, `127.0.0.1:3000`, `127.0.0.1:3001` (даже при наличии в `ALLOWED_ORIGINS`) — **PASS**.
- `CORS 2`: `NODE_ENV=production` отклоняет неизвестные origins (`https://evil.example.com`, поддомен-спуфинг) — **PASS**.
- `CORS 3`: `NODE_ENV=production` принимает настроенные production origins (`https://lekalojiide.vercel.app`, `ALLOWED_ORIGINS`) — **PASS**.
- `CORS 4`: `NODE_ENV=development` принимает `localhost` и `127.0.0.1` — **PASS**.
- `CORS 5`: wildcard `*` отклоняется при `credentials: true` — **PASS**.

---

## 4. Требования ручной настройки на хостинге

- В Production-окружении backend обязательно задать переменную `ALLOWED_ORIGINS` с утверждённым боевым доменом витрины (через запятую, без `*` и без `localhost`).
