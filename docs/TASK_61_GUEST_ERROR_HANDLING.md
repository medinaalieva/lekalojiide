# TASK 61 — Guest 401 & Error Handling Report

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**Ветка:** `adilet/site-design`

---

## 1. Первопричина (Root Cause)

В TASK 60 при заходе гостя на `/` с устаревшим токеном в `localStorage` возникала красная ошибка `console.error("Failed to load user cart:", ApiError: Срок действия токена истек)` и лишний `GET /api/v1/cart -> 401`.

Причина была в гонке инициализации двух контекстов:
1. В `frontend/src/lib/auth-context.tsx` при монтировании сразу вызывалось `setToken(savedToken)` **до** подтверждения валидности токена через `GET /api/v1/auth/me`.
2. В `frontend/src/lib/cart-context.tsx` `CartProvider` реагировал на невалидированный `token` (не дожидаясь `authLoading === false` и `user`), немедленно отправлял `GET /api/v1/cart` с просроченным токеном, получал `401` и выводил `console.error(...)`.

---

## 2. Внесённые исправления

### `frontend/src/lib/auth-context.tsx`
- `savedToken` больше не выставляется в React state (`setToken`) до успешной валидации через `GET /api/v1/auth/me` (или ротации через `POST /api/v1/auth/refresh`).
- Ожидаемый `401` при истёкшем токене + неуспешный `refresh` (`400`/`401`) обрабатываются как штатный переход в гостевой режим: очищается `localStorage.removeItem("lekalo_token")`, `token = null`, `user = null`, без красной ошибки в консоли.
- **Реальные ошибки сохраняются видимыми:** ошибки `5xx`, `403` и сетевые сбои (без HTTP-статуса) по-прежнему логируются через `console.error("Failed to verify user session:", err)` и `console.error("Auth refresh failed:", refreshErr)`.

### `frontend/src/lib/cart-context.tsx`
- `CartProvider` теперь ожидает завершения `authLoading` и наличия одновременно `token && user` перед вызовом `fetchServerCart()`.
- В `fetchServerCart()` ожидаемый `401` переводит корзину на гостевой `localStorage` без `console.error`, тогда как `5xx`, `403` и сетевые ошибки по-прежнему выводят `console.error("Failed to load user cart:", err)`.

---

## 3. Проверка (Автотесты + Browser QA)

- **Автотест (`tests/task-61-ux-isolation-safety.test.ts`, тест #7):** **PASS**.
- **Clean Guest Browser QA (`/` на `1440×900` и `390×844`):** HTTP `200`, `0` console errors, `0` API `4xx/5xx`, `GET /api/v1/cart` и `GET /api/v1/auth/me` не вызываются.
- **Expired-token recovery Browser QA:** просроченная сессия автоматически очистилась при старте, после чего на всех последующих загрузках `0` `console.error`, `0` `4xx/5xx`, и `GET /api/v1/cart` с истёкшим токеном не вызывался.
