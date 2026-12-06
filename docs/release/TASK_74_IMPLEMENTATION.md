# TASK 74 — Global Brand Unification & Auth Refresh Empty-Body 400 Fix Implementation

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**Ветка:** `adilet/site-design` | **HEAD:** `7fe74929c6f377826b48c3444cfab42261dc2960` *(все изменения оставлены незакоммиченными)*

---

## 1. Унификация названия бренда (`LEGAL_CONFIG.brandName` = `LEKALO ZHIIDE`)

Проведён полный поиск всех вхождений `LEKALOZHIYDE` и вариантов написания по `frontend/src/`. Заменены все публичные UI-компоненты и метаданные на единый источник `LEGAL_CONFIG.brandName` (`LEKALO ZHIIDE`), без изменения юридических текстов и без затрагивания внутренних ключей `localStorage`:

1. `frontend/src/components/ui/Logo.tsx` — обновлён общий логотип (wordmark + `aria-label`), используемый в `Navbar.tsx` и `Footer.tsx`.
2. `frontend/src/app/layout.tsx` — обновлены `title.default`, `title.template`, `description`, `keywords`, `authors`, `creator`, `publisher`, `openGraph`, `twitter`.
3. `frontend/src/app/page.tsx` — обновлены `metadata` главной страницы (`title.absolute`, `description`, `openGraph`).
4. `frontend/src/app/catalog/page.tsx` — обновлены `metadata` каталога (`description`, `openGraph`).
5. `frontend/src/app/catalog/[slug]/page.tsx` — обновлены динамические `metadata` карточки товара (`title`, `description`, `openGraph`, fallback title).
6. `frontend/src/app/payment/mock/[idempotencyKey]/page.tsx` — заголовок `LEKALO ZHIIDE PAY`.
7. `frontend/src/app/admin/layout.tsx`, `frontend/src/app/admin/page.tsx`, `frontend/src/app/admin/measurements/page.tsx`, `frontend/src/app/admin/constructor/[id]/page.tsx` — унифицированы подписи административных разделов.

---

## 2. Исправление `POST /api/v1/auth/refresh` и `/api/v1/auth/logout` с пустым телом

В `frontend/src/lib/auth-context.tsx`:
- `api.post("/api/v1/auth/refresh")` → `api.post("/api/v1/auth/refresh", {})`
- `api.post("/api/v1/auth/logout")` → `api.post("/api/v1/auth/logout", {})`

**Причина:** `api.ts` всегда выставляет заголовок `Content-Type: application/json`, из-за чего Fastify возвращал `400 Bad Request` (`"Body cannot be empty when content-type is set to 'application/json'"`) при вызове без тела. Передача `{}` сериализуется в `"{}"`, устраняя `400`, при сохранении однократной попытки обновления токена (без циклов ретраев), штатной очистки просроченного токена и видимости реальных `5xx`/сетевых ошибок.

---

## 3. Добавленные тесты

- `tests/task-74-brand-and-auth-refresh.test.ts` (**5/5 PASS**):
  1. Полное отсутствие `LEKALOZHIYDE` в `frontend/src/app` и `frontend/src/components`.
  2. Использование `LEGAL_CONFIG.brandName` в `Logo.tsx`, `layout.tsx`, `page.tsx`, `catalog/page.tsx`, `catalog/[slug]/page.tsx` и 5 правовых страницах.
  3. Передача `{}` в `/api/v1/auth/refresh` и `/api/v1/auth/logout`.
  4. Однократный вызов refresh без циклов + сохранение видимости `5xx` ошибок.
  5. Сериализация `{}` в `api.ts`.
