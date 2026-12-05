# TASK 52 — VERCEL FRONTEND & BACKEND HOSTING AUDIT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Режим проверки:** Read-only аудит `vercel.json`, `frontend/next.config.js`, `Dockerfile`, `docker-entrypoint.sh`, `src/main.ts`, `src/config/http.config.ts`, `frontend/src/lib/api.ts`, сканирование `frontend/src/`.  
**Итоговый статус:** Vercel Frontend — **`CONFIGURED BUT UNVERIFIED`**; Backend Hosting — **`BLOCKED`** (несколько критичных расхождений в production-конфигах)

---

## 1. Аудит Vercel и Frontend (`frontend/`)

1. **Конфигурация Next.js (`frontend/next.config.js`):**
   - `output: "standalone"`, `reactStrictMode: true`, `images.unoptimized: true`.
   - Security headers настроены (`HSTS`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`).
   - Rewrites: `/api/v1/:path*` → `${normalizedBackendUrl}/api/v1/:path*` (`INTERNAL_API_URL || NEXT_PUBLIC_API_URL || "http://127.0.0.1:4000"`).
   - Redirects: 1 постоянный редирект исправления опечатки slug (`/catalog/pizharnyj-komplekt-komfort` → `/catalog/pizhamnyj-komplekt-komfort`).
2. **Обращение к `localhost` в Production:**
   - В браузере (`frontend/src/lib/api.ts`) `API_BASE_URL = ""` — клиент всегда обращается к относительному `/api/v1/...` (через Vercel/Next.js rewrites), **не к localhost**.
   - В SSR (`api.ts`, `sitemap.ts`, `catalog/[slug]/page.tsx`) используется `INTERNAL_API_URL || NEXT_PUBLIC_API_URL`, и только при отсутствии **обеих** переменных — fallback `http://127.0.0.1:4000`. Следовательно, в Vercel Production и Preview обязательно задать `INTERNAL_API_URL` / `NEXT_PUBLIC_API_URL` и `NEXT_PUBLIC_SITE_URL`.
3. **Проверка отсутствия секретов в frontend bundle:**
   - Поиск по `frontend/src/` на `R2_SECRET`, `FREEDOMPAY_SECRET`, `JWT_SECRET`, `DATABASE_URL`, `RESEND_API_KEY`: **`0` совпадений** (`VERIFIED LOCALLY`).
   - Используются только безопасные публичные переменные `NEXT_PUBLIC_API_URL` и `NEXT_PUBLIC_SITE_URL`.
4. **Замечания по `vercel.json`:**
   - В `vercel.json` указано `"build": { "env": { "STORAGE_DRIVER": "vfs" } }` — значение `"vfs"` не поддерживается в `StorageModule`.
   - Используется конфигурация multi-service (`services.frontend` + `services.backend` container `Dockerfile`); реальная работоспособность этого деплоя и доменов на Vercel в рамках TASK 52 не проверялась (**NOT TESTED**).

---

## 2. Аудит Backend Hosting (`Dockerfile`, `src/main.ts`, `src/config/http.config.ts`)

1. **Размещение и контейнер (`Dockerfile` + `docker-entrypoint.sh`):**
   - Multi-stage Alpine `node:18-alpine`, non-root пользователь `nestjs` (UID 1001), `EXPOSE 4000`, `HEALTHCHECK` на `http://127.0.0.1:4000/health`.
   - **Проблема (P1):** `ENV STORAGE_DRIVER=s3` в `Dockerfile` и `STORAGE_DRIVER="${STORAGE_DRIVER:-s3}"` в `docker-entrypoint.sh` — по умолчанию включают legacy S3 вместо Cloudflare R2.
2. **Health endpoints & Graceful shutdown:**
   - `GET /health` и `GET /health/ready` выведены вне префикса `/api/v1`.
   - `app.enableShutdownHooks()` включён для корректного завершения по `SIGINT`/`SIGTERM`.
3. **CORS / CSRF allowlist (`src/config/http.config.ts`) — ДЕФЕКТ P1:**
   - `DEFAULT_ALLOWED_ORIGINS` (стр. 18–24) безусловно включает `...DEV_ORIGINS` (`http://localhost:3000`, `http://localhost:3001`, `http://localhost:5173`, `127.0.0.1:*`) **даже при `NODE_ENV=production`**.
   - Кроме того, домен в `r2.config.ts` (`lekalozhiyde.kg`) и в `http.config.ts` (`lekalo-zhiide.kg`) различается — необходимо унифицировать через `ALLOWED_ORIGINS` в Production.
4. **Request Body Limit vs Bulk Upload Limit (`src/main.ts`) — ДЕФЕКТ P1:**
   - В `src/main.ts` задан `bodyLimit: 55 * 1024 * 1024` (`55 МБ`).
   - В `storage-admin.controller.ts` массовая загрузка (`uploadPatternsBulk`) принимает файлы в Base64 JSON до `150 МБ` (что составляет ~`200 МБ` HTTP body). При пакетной загрузке 16 реальных PDF суммарным объёмом > `~40 МБ` Fastify отклонит запрос с `413 Payload Too Large` (рекомендуется загружать по 1–4 файла за раз либо перейти на multipart/presigned PUT в будущей задаче).
5. **Cookie security, Rate limiting, Logging, Timeouts:**
   - Cookies: `HttpOnly`, `SameSite=Lax`, `Secure` в production (подтверждено тестами `auth.test.ts`).
   - Rate limiting: `InMemoryRateLimiter` на логин и скачивание (`10 req/min`); при горизонтальном масштабировании на несколько инстансов потребуется Redis-хранилище.
   - Logging: `FastifyAdapter({ logger: process.env.NODE_ENV === "development" })` — в production HTTP-логи Fastify отключены (остаются только NestJS Logger + ошибки).
   - Явные HTTP timeout настройки (`requestTimeout` / `keepAliveTimeout`) в `FastifyAdapter` не заданы (используются дефолты Node/Fastify).
