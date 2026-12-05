# TASK 39 — VERCEL READINESS AUDIT (LEKALO ZHIIDE)

> **Режим:** Read-Only аудит локальной конфигурации (`vercel.json`, `frontend/next.config.js`). Новый deployment НЕ запускался.

## 1. Проверенная конфигурация (`vercel.json`)
- **Архитектура сервисов:**
  - `frontend`: `root: "frontend"`, `framework: "nextjs"`, binding `INTERNAL_API_URL` → сервис `backend`.
  - `backend`: `root: "."`, `runtime: "container"`, `entrypoint: "Dockerfile"`.
- **Rewrites:**
  - `/api/v1/(.*)` → `backend`
  - `/health`, `/health/ready` → `backend`
  - `/(.*)` → `frontend`
- **Build command (Next.js):** `npm run build` (`next build`, подтверждён локально: **33/33 маршрутов, exit 0**).

## 2. Обнаруженное замечание в `vercel.json`
- В `vercel.json` (строки 3–7) указано `"build": { "env": { "STORAGE_DRIVER": "vfs" } }`.
- При этом `StorageModule` в `NODE_ENV=production` ожидает `STORAGE_DRIVER=r2` + боевые `R2_*` переменные (иначе работает fail-closed).
- **Рекомендация:** перед production deploy обязательно задать `STORAGE_DRIVER=r2` и все 6 переменных `R2_*` в **Vercel Runtime Environment Variables** (разделы Preview / Production).

## 3. Параметры в панели Vercel (проверяются владельцем)
- **Production branch, существующие deployments, Preview deployment settings, Runtime Env:** **`UNKNOWN`** локально (нет Vercel CLI токена; проверяется в Vercel Dashboard → Project Settings).
- **Preview Deployment для `adilet/site-design`:** станет доступен автоматически **после** отдельного разрешения на `git push origin adilet/site-design` и открытия PR.
