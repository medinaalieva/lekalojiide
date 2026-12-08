# TASK 85 — PRODUCTION DEPLOYMENT STATUS AUDIT (READ-ONLY)

**Проект:** LEKALO ZHIIDE  
**Репозиторий:** `/Users/user/.gemini/antigravity/scratch/lekalojiide` (`https://github.com/medinaalieva/lekalojiide.git`)  
**Дата аудита:** 2026-12-07  
**Режим:** строго read-only (без `git push`, без деплоя, без изменений кода, БД, миграций и платежей)

---

## 1. Аудит Git

| Параметр | Фактическое значение |
|---|---|
| Текущая локальная ветка | `adilet/site-design` |
| Локальный `HEAD` | `4354ef772dd87f9840569e025bccf2dd5e0f2336` (`docs(release): add TASK 84 final completion report, 3D audit, remaining blockers and launch checklist`, `2026-12-06T16:08:55+06:00`) |
| `origin/adilet/site-design` | `a38b310d9c868ce77298d610c6d521ddec15a385` (`feat(constructor): implement parametric skirt drafting and UI integration`, `2026-11-29T23:22:32+06:00`) |
| `origin/main` | `11856e2f6f5c09e1019bb8bea7bc68672e4a0e87` (`fix(homepage): display product cover images correctly`, `2026-11-21T02:07:20+06:00`) |
| Отправлен ли коммит TASK 84 (`4354ef77...`) в remote? | **НЕТ** |
| Незапушенные коммиты (`origin/adilet/site-design..HEAD`) | **29 коммитов** (включая все коммиты TASK 48–84, в том числе 16 коммитов TASK 73–84 от `a9de960e` до `4354ef77`) |
| Отрыв от `origin/main` (`origin/main..HEAD`) | **77 коммитов** (48 в `origin/adilet/site-design` + 29 локально) |
| Незакоммиченные изменения (`git status -s` до создания этого отчёта) | **Отсутствуют** (чистое рабочее дерево) |

---

## 2. Аудит Production

| Параметр | Фактический результат |
|---|---|
| Адрес Production | `https://lekalojiide.vercel.app` *(кастомные домены `lekalo-zhiide.kg` и `lekalozhiyde.kg` на момент проверки не резолвятся / `fetch failed`)* |
| Доступность сайта (`GET /`, `/catalog`, `/checkout`) | **`HTTP 200`** (сервер: `Vercel`, регион `arn1::iad1`) |
| Доступность Backend (`GET /health`) | **`HTTP 200`** — `{"status":"ok","environment":"production","service":"lekalo-zhiide-backend"}` |
| Готовность БД (`GET /health/ready`) | **`HTTP 200`** — `{"status":"ready","database":{"status":"connected","provider":"postgresql"}}` |
| Каталог (`GET /api/v1/catalog/products`) | **`HTTP 200`** — 2 товара (`plat-e-midi-aida-s-zapakhom` и тестовый `sgsgesg`), `hasModel3d: false` |
| Какой коммит реально развёрнут на Production | **Точный SHA и дата последнего деплоя в Vercel недоступны через локальный Vercel CLI** (проект `lekalojiide` размещён в аккаунте `medinaalieva`, а не в локально авторизованной команде `adilet-baktybekovs-projects`; `GitHub /deployments` API вернул `[]`). По живым признакам (отсутствие `/constructor`, отсутствие `/models/palto-cholpon-sample.glb` (`404`), отсутствие `/catalog/palto-oversayz-cholpon` (`404`), отсутствие `CSP`/`X-Frame-Options`, отсутствие чекбокса оферты и FreedomPay/Optima на `/checkout`) Production работает на ветке **`origin/main`** (вероятно `11856e2f6f5c09e1019bb8bea7bc68672e4a0e87` от `2026-11-21`). |
| Дата и статус последнего успешного деплоя | **Статус:** активный рабочий деплой (`HTTP 200` на Frontend, Backend и PostgreSQL). **Точную дату деплоя** необходимо посмотреть в Vercel Dashboard владельца проекта (`medinaalieva`). |
| Присутствие изменений TASK 73–84 на Production | **0% (полностью отсутствуют)** — все 16 коммитов TASK 73–84 находятся только локально и не отправлены в remote. |

### Детализация отсутствующих изменений TASK 73–84 на Production
- **TASK 73 (`a9de960e`):** обязательное юридическое согласие на чекауте и чистые юридические страницы — **отсутствует** (`hasLegalConsentCheckbox: false`).
- **TASK 74 (`e1b167bd`):** унификация бренда и фикс auth refresh с пустым телом — **отсутствует**.
- **TASK 76 (`aa00d18e`):** защита каталога от демо/тестовых товаров (в проде виден `sgsgesg`), заголовки `CSP`/`X-Frame-Options`/`Cache-Control` — **отсутствует** (`csp: absent`, `xfo: null`).
- **TASK 79 (`b4252f90`):** guard каталога, guard R2 PDF, брендирование почты, мобильный h1 privacy — **отсутствует**.
- **TASK 80 (`45d55cb8`):** PDF intake, манифест «Чолпон», фикс бренда FreedomPay — **отсутствует** (`/catalog/palto-oversayz-cholpon` → `404`).
- **TASK 81 (`c7c4b154`):** блокировка `simulatePaymentResult` в production, backend-verified return banners — **отсутствует**.
- **TASK 84 (`135a05c8`, `4354ef77`):** усиление 3D-вьюеров (`GarmentModelViewer`, `ClothSimulationViewer`), `.glb` модель, fail-closed `OptimaBankGateway` — **отсутствует** (`/models/palto-cholpon-sample.glb` → `404`, `hasModel3d: false`).

---

## 3. Сравнительная таблица

| Проверка | Локально (`adilet/site-design`) | Remote (`origin/main` / `origin/adilet/site-design`) | Production (`https://lekalojiide.vercel.app`) |
|---|---|---|---|
| **Commit SHA** | `4354ef77` (TASK 84) | `origin/main`: `11856e2f` (`2026-11-21`)<br>`origin/adilet/site-design`: `a38b310d` (`2026-11-29`) | Точный SHA не виден из локального CLI (чужой Vercel-аккаунт); по признакам соответствует `origin/main` (`11856e2f`), **не `4354ef77`** |
| **TASK 73–84** | **Присутствуют полностью** (16 коммитов, `a9de960e..4354ef77`) | **Отсутствуют** (29 коммитов не запушены) | **Отсутствуют** (0% изменений TASK 73–84) |
| **Backend** | NestJS + Fastify + 11 миграций, CSP/CORS/CSRF, R2 PDF guard, FreedomPay + Optima scaffold | Старая версия без TASK 48–84 (`origin/main` без конструктора и security-правок) | Работает (`GET /health` `200`, `/health/ready` `200`, PostgreSQL `connected`), но **старая версия** без `CSP`/`X-Frame-Options` и без фильтра тестовых товаров (`sgsgesg` в каталоге) |
| **Frontend** | Next.js `34/34` страниц, legal consent, Bundle ALL UI, бренд `LEKALO ZHIIDE` | Старая версия без TASK 48–84 | Работает (`/` `200`, `/catalog` `200`, `/checkout` `200`), но **старая версия** (`/catalog/palto-oversayz-cholpon` → `404`, чекбокса оферты на `/checkout` нет) |
| **3D-вьюер** | `GarmentModelViewer` + `ClothSimulationViewer` с обработкой ошибок WebGL/GLB, zoom/retry, `palto-cholpon-sample.glb` (TASK 84) | Без TASK 84 | **Отсутствует** (`/models/palto-cholpon-sample.glb` → `404`, `hasModel3d: false` в каталоге) |
| **Платежи** | FreedomPay (`pg_sig`, XML Result URL, идемпотентность, запрет mock/simulate в prod) + fail-closed `OptimaBankGateway` (TASK 80, 81, 84) | Без TASK 80, 81, 84 | На `/checkout` нет интеграции FreedomPay / Optima (`hasFreedomPay: false`, `hasOptima: false`) |

---

## 4. Ответы на итоговые вопросы

1. **Работает ли сейчас Production?**  
   **Да.** `https://lekalojiide.vercel.app` отвечает `HTTP 200` на `/`, `/catalog`, `/checkout`, `/health` и `/health/ready` (PostgreSQL `connected`).
2. **На каком коммите он работает?**  
   **Не на TASK 84 (`4354ef77`).** По поведению Production соответствует старой ветке `origin/main` (`11856e2f6f5c09e1019bb8bea7bc68672e4a0e87` от `2026-11-21`). Точный SHA и дату последнего деплоя нужно подтвердить в Vercel Dashboard аккаунта `medinaalieva`.
3. **Есть ли на Production последние изменения TASK 84?**  
   **Нет.** Коммит `4354ef772dd87f9840569e025bccf2dd5e0f2336` даже не отправлен в GitHub remote.
4. **Какие изменения ещё не опубликованы?**  
   - **29 локальных коммитов** не отправлены в `origin/adilet/site-design` (все работы TASK 48–84, включая безопасность, юридическое согласие, защиту каталога от демо/тестовых товаров, FreedomPay, Optima scaffold, PDF intake, 3D-вьюеры и регрессионные тесты).
   - **Всего 77 коммитов** отделяют локальную `adilet/site-design` от `origin/main`.
5. **Безопасно ли планировать следующий деплой?**  
   - **Деплой в Staging — ДА (безопасно после `git push` и настройки Staging-окружения).**
   - **Коммерческий Production Launch — пока NO-GO**, так как сохраняются внешние не-кодовые блокеры из `docs/release/TASK_84_REMAINING_BLOCKERS.md` (17 оригинальных PDF «Чолпон» `B-06`, реквизиты и юридическое утверждение `LEGAL-01/02`, договоры/ключи FreedomPay или Optima `PAY-01..03`, целевая БД/R2/Resend/домен `INFRA-01..05`).
6. **Что нужно сделать перед деплоем?**  
   1. Подтвердить в Vercel Dashboard (`medinaalieva`) текущий Production SHA, дату последнего деплоя, подключённую ветку (`main`) и текущие env-переменные.
   2. Закрыть внешние блокеры (`B-06`, `LEGAL-01/02`, `PAY-01..03`, `INFRA-01..05`) и удалить/скрыть тестовый товар `sgsgesg` в Production БД.
   3. Выполнить `git push` ветки `adilet/site-design` → открыть PR в `main` → проверить Staging deployment (миграции Prisma `migrate deploy`, Restore Drill, FreedomPay Sandbox E2E) → только после прохождения Staging-приёмки выполнять Production deployment.
