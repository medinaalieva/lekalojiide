# LEKALOZHIYDE — MASTER ROADMAP
## Единый генеральный план завершения всей платформы

**Версия документа:** 1.0 (Baseline Audit)  
**Дата аудита:** 1 декабря 2026 г.  
**Репозиторий:** `medinaalieva/lekalojiide`  
**Текущая рабочая ветка:** `adilet/site-design` (`a38b310d9c868ce77298d610c6d521ddec15a385`)  
**Ветка `main` / Production:** `11856e2` (Stage 6.6 — отстаёт на 47 коммитов, не изменялась)  

---

## 1. Принцип единой архитектуры (Non-Negotiable Rules)

Все существующие и будущие этапы развивают **строго одну существующую систему LEKALOZHIYDE** без создания параллельных платформ, дублирующих админок или вторых баз данных:

- **Единая база данных:** PostgreSQL (Neon) + единая схема `prisma/schema.prisma` (36+ моделей).
- **Единый CAD-конструктор:** существующий модуль `src/modules/constructor/` и интерфейс `/admin/constructor/[id]`.
- **Единый профиль мерок:** единая модель `MeasurementProfile` (будет добавлена в Stage 19), используемая и в CAD-конструкторе, и в личном кабинете покупателя.
- **Единый движок геометрии:** `PatternGeometryEngine` + `ParametricDraftingEngine` (единая система координат в мм, единый формат `geometryJson`).
- **Единая система деталей и градации:** `PatternPiece`, `GradingRule`, `GradedPieceRevision`.
- **Единый экспорт:** `PdfPatternGenerator` (A4 tiled 1:1, Plotter 900), `DxfExporter` (ASTM D6673-10 / ANSI AAMA-292A), `GlbGarmentExporter`.
- **Единая система пользователей и прав:** `User`, `Role` (`CUSTOMER`, `CONSTRUCTOR`, `CONTENT_MANAGER`, `ADMIN`), Argon2id + HttpOnly JWT cookies.
- **Один административный интерфейс:** `/admin/*` с единым администратором.

---

## 2. Полный реестр выполненных и начатых этапов (Stages 0 – 17.1)

Статусы присвоены строго по **фактической реализации в коде**, а не по названиям отчётов:
- `COMPLETE` — программно реализовано, протестировано и соответствует цели этапа.
- `PARTIAL` — программное ядро готово, но отсутствуют части функциональности или внешние интеграции.
- `BLOCKED` — код готов, но этап заблокирован внешними данными, физическим отшивом или боевыми ключами.
- `NOT STARTED` — реализация не начиналась.

| Этап | Название и содержание | Статус | Коммит (SHA) | Ключевая документация | Фактическая проверка реализации |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **Stages 0–4.7** | Базовая архитектура, Auth (Argon2id, JWT, Cookies, RBAC), Catalog, Cart, Orders, Cabinet, Admin | **COMPLETE** | `783a95b`..`fa07c1c` | `docs/architecture/*` | 31+ auth, 16 catalog, 20 cart/orders, 21 cabinet, 4 admin тестов PASS. |
| **Stages 5.1–5.33** | Справочники ростовок/форматов, дифференцированные цены, скидки, бандлы ALL, инструкции, Purchase Guard, массовая загрузка PDF, мобильный UX | **COMPLETE** | `c156730` | `FINAL_HANDOVER_PACKAGE.md`, `STAGE_5_33_FINAL_HANDOVER.md` | Все модули и тесты (`stage-5-9`..`stage-5-26`) работают в коде. |
| **Stages 6.0–6.6** | Production Deploy (Vercel/Neon), фиксы навигации, 2-уровневые категории, редактор главной страницы | **COMPLETE** | `e412606`..`11856e2` | `FINAL_STAGE_6_6_COMPLETION_REPORT.md` | Развёрнуто на `main` (`11856e2`). |
| **Stages 7–7.1** | Multi-view CAD Lightbox, 3D viewer (`GarmentModelViewer`), in-browser CAD Annotation Studio | **COMPLETE** | `c0203fa`..`59979f2` | `prisma/migrations/stage_7*.sql` | Компоненты и таблицы БД в наличии. |
| **Stages 8–8.5.2** | Глубокий аудит PDF/GLB, Preflight, Cloudflare R2 (публичный/приватный бакеты, Presigned URLs, Live E2E) | **COMPLETE** | `12f74bf`..`9da7918` | `STAGE_8_2_PRODUCTION_READINESS_REPORT.md`, `STAGE_8_5_2_APPLICATION_R2_E2E_REPORT.md` | `R2StorageService` и `pdf-validator.ts`/`glb-validator.ts` проверены в живом R2. |
| **Stage 9** | Приёмка исходников конструктора для Пальто «Чолпон» (16 вариантов) | **BLOCKED** | `1304db3` | `STAGE_9_CONSTRUCTOR_ASSETS_ACCEPTANCE_REPORT.md`, `CHOLPON_CONSTRUCTOR_HANDOFF_REPORT.md` | Загружено только 4 из 13 лекал (отсутствуют 9 деталей). Заблокировано внешним контентом. |
| **Stages 10–10.2** | Платёжный шлюз Freedom Pay (интеграция, `pg_sig`, Sandbox E2E, защита вебхуков) | **PARTIAL** | `328f16b`..`7b4403a` | `STAGE_10_1_FREEDOM_PAY_SANDBOX_E2E_REPORT.md`, `STAGE_10_2_FREEDOM_PAY_SANDBOX_READINESS.md` | Sandbox E2E пройден; **нет боевых ключей** (`FREEDOM_PAY_TEST_MODE=false`) для Production. |
| **Stage 11** | Клиентская доставка и 7 шаблонов транзакционных писем | **PARTIAL** | `790f3f2` | `src/modules/auth/mail.service.ts` | Шаблоны есть, но активен только `ConsoleMailService`; **нет боевого SMTP/Resend**. |
| **Stages 12–14** | Store QA, юр. страницы, SEO (`robots`/`sitemap`), CI/CD, бэкапы БД, Sandbox Launch | **COMPLETE** | `e2bb314`..`4765f1a` | `LEKALOZHIYDE_FINAL_PROJECT_HANDOVER.md` | Страницы, скрипты бэкапа и тесты песочницы пройдены. |
| **Stages 15.1–15.13.1** | Universal CAD Constructor: ядро геометрии, импорт DXF/SVG (ANSI/ASTM/NURBS), экспорт DXF/PDF/GLB, градация, Production Gatekeeper, 10 категорий BOM, Raw Asset Archive (SHA-256) | **PARTIAL** | `012d15a`..`b8473cd` | `FINAL_LEKALOZHIYDE_COMPLETION_AND_LAUNCH_READINESS_REPORT.md`, `STAGE_15_*` | Backend CAD-ядро и Gatekeeper готовы (137 тестов PASS). **НО:** 2D UI-инструменты редактирования точек не подключены, 3D-симуляция — `DEMO_HEURISTIC` без физики ткани. |
| **Stage 16** | Первый параметрический генератор: классическая прямая женская юбка (Матузова, 1983) + интеграция в CAD UI + фикс DEF-01/02/03 | **COMPLETE** *(программно)* | `a38b310` | `PARAMETRIC_SKIRT_DRAFTING_REPORT.md`, `STAGE_16_PARAMETRIC_SKIRT_COMPLETION_REPORT.md` | 11/11 алгоритмических тестов PASS, браузерная приёмка PASS, 4 детали, точность сопряжений `0.000` мм. |
| **Stages 17–17.1** | Комплект физической проверки юбки (размер 44): PDF A4 (23 листа), DXF, карта раскроя 750×80 мм, инструкция по посадке 5.518 мм, протокол | **BLOCKED** *(ожидает отшива)* | `a38b310` | `STAGE_17_PHYSICAL_VALIDATION_PACKAGE.md` | Файлы и документация верифицированы; **физическая распечатка, замер линейкой и отшив макета №1 ещё не выполнены**. |
| **Stage 19** | Единый профиль индивидуальных мерок (`MeasurementProfile` + `MeasurementProfileHistory`, 7 категорий, пресеты ГОСТ, API, UI в админке и CAD-модалке, интеграция с генератором юбки) | **COMPLETE** *(программно, без commit/push)* | *(рабочая копия)* | `prisma/migrations/stage_19_measurement_profiles.sql`, `tests/stage-19-measurement-profiles.test.ts` | 8/8 новых тестов PASS, 11/11 skirt PASS, 0 ошибок TS, миграция проверена на локальной БД `localhost/lekalo_zhiide`. |
| **Stage 20** | Полноценный интерактивный 2D CAD-редактор (11 инструментов: Select, Move, Point, Line, Curve/Bezier, Seam, Allowance, Notch, Grainline, Measure, Delete; Undo/Redo; ревизии; защита от самопересечений) | **COMPLETE** *(программно, без commit/push)* | *(рабочая копия)* | `frontend/src/lib/cad-editor.ts`, `tests/stage-20-2d-cad-editor.test.ts` | 6/6 новых тестов PASS, 11/11 skirt PASS, 0 ошибок TS, сохранение/восстановление ревизий и PDF/DXF экспорт проверены. |
| **Stage 21** | Автоматическая конструктивная градация 40–54 (не равномерное масштабирование), тесселяция кривых Безье, мультиразмерный CAD-оверлей, мультиразмерный PDF A4 (1:1 + 100×100 мм) и многослойный ASTM DXF | **COMPLETE** *(программно / `ALGORITHMIC_VERIFIED`, без commit/push)* | *(рабочая копия)* | `src/modules/constructor/geometry/auto-grading.engine.ts`, `tests/stage-21-grading.test.ts` | 5/5 новых тестов PASS, монотонность 40–54 PASS, 0 самопересечений; физическая проверка по размерам не выполнялась. |
| **Stage 22** | Универсальная система автоматического конструирования 7 видов одежды (`SKIRT`, `TROUSERS`, `BODICE`, `SLEEVE`, `DRESS`, `JACKET`, `COAT`) по методике ЕМКО СЭВ / ЦНИИШП, единый реестр `GarmentGeneratorRegistry`, API `/generators` и `/draft/garment`, интеграция в CAD UI | **COMPLETE** *(программно / `ALGORITHMIC_VERIFIED`, без commit/push)* | *(рабочая копия)* | `src/modules/constructor/geometry/generators/*`, `tests/stage-22-*.test.ts` | 12/12 новых тестов Stage 22 PASS, 100% совместимость с 2D CAD, Stage 21 градацией 40–54 и PDF/DXF; **физический отшив макетов по новым категориям не выполнялся**. |

---

## 3. Будущие этапы развития платформы (Stages 18 – 26)

Для достижения всех **10 целей полноценного продукта LEKALOZHIYDE** определены **9 крупных этапов**, выстроенных строго по зависимостям.

### STAGE 18 — Физическая валидация первого параметрического изделия (Юбка размер 44)
- **Статус:** `BLOCKED` (требует физического действия мастера/технолога)
- **Зависимости:** Stage 17.1 (`COMPLETE`)
- **Цель:** Пройти полный цикл физического подтверждения первого параметрического алгоритма на реальной ткани.
- **Задачи:**
  1. Распечатать контрольный лист 1 (`skirt_full_tiled_a4.pdf`) в масштабе 100%, замерить квадрат $100 \times 100$ мм линейкой ГОСТ 427-75 ($\pm 0.5$ мм), зарегистрировать акт `PHYSICALLY_VERIFIED` в системе.
  2. Распечатать и склеить все 23 листа, раскроить и отшить макет №1 из бязи/двунитки.
  3. Провести примерку на манекене/фигуре размера 44 (88-68-96 см), заполнить протокол из 18 пунктов.
  4. При выявлении конструктивных замечаний — внести калибровочные поправки в `ParametricDraftingEngine` и повторить тесты.
- **Критерий готовности:** Подписанный протокол физической проверки (18/18 PASS) и перевод проекта юбки в статус `PRODUCTION_READY`.

---

### STAGE 19 — Единый профиль индивидуальных мерок (`MeasurementProfile`)
- **Статус:** `COMPLETE` *(программно реализовано и проверено на локальной БД; ожидает коммита по разрешению)*
- **Зависимости:** Stage 16 (`COMPLETE`)
- **Цель:** Создать централизованную систему хранения и валидации индивидуальных мерок (единую для конструктора и будущих покупателей).
- **Выполненные задачи:**
  1. Добавлены модели `MeasurementProfile` и `MeasurementProfileHistory` (`MeasurementUnit`, `BodyType`) и опциональная связь `GarmentProject.measurementProfileId` в `prisma/schema.prisma` + аддитивная SQL-миграция `prisma/migrations/stage_19_measurement_profiles.sql`.
  2. Реализованы 7 категорий мерок (`SKIRT`, `TROUSERS`, `BODICE`, `SLEEVE`, `DRESS`, `JACKET`, `COAT`), пресеты ГОСТ 17522-72 / 31396-2009 (размеры 42–50), конвертация единиц (`MM` $\leftrightarrow$ `CM`) и антропометрический валидатор по категориям.
  3. Реализован REST API `/api/v1/measurements/*` с версионированием истории, мягкой архивацией и строгой изоляцией RBAC/IDOR.
  4. Подключена обратная совместимость в `ConstructorService.draftSkirtPattern` (`measurementProfileId` опционален, геометрия юбки идентична до `0.000` мм).
  5. Интегрировано в единую админку (`/admin/measurements`) и в существующее модальное окно CAD-конструктора (`/admin/constructor/[id]`).
- **Остаточный пункт (неблокирующий для CAD):** клиентский ввод профиля мерок в личном кабинете `/cabinet` (API уже поддерживает роль `CUSTOMER` со строгой изоляцией; UI для покупателей можно подключить при запуске пользовательских генераторов).

---

### STAGE 20 — Полноценный интерактивный 2D CAD-редактор
- **Статус:** `COMPLETE` *(программно реализовано и проверено; ожидает коммита по разрешению)*
- **Зависимости:** Stage 16 (`COMPLETE`)
- **Цель:** Превратить существующий 2D просмотрщик `/admin/constructor/[id]` в полноценный интерактивный векторный редактор швейных лекал.
- **Выполненные задачи:**
  1. Создан чистый метрический 2D CAD-движок `frontend/src/lib/cad-editor.ts` (точность 0.01 мм, сетка snap `1 мм`/`5 мм`/`OFF`, кривые Безье, проекция на ребро, припуски, детектор самопересечений).
  2. Реализованы все 11 интерактивных инструментов на существующем холсте `/admin/constructor/[id]`: `Select`, `Move`, `Point`, `Line`, `Curve` (Bezier), `Seam` (Layer 14), `Allowance`, `Notch`, `Grainline`, `Measurement`, `Delete`.
  3. Реализован стек `Undo/Redo` (клавиши `Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z`, `Esc`), список операций и 1-click восстановление серверных ревизий (`POST /api/v1/constructor/pieces/:pieceId/restore-revision`).
  4. Усилена серверная защита `PATCH /api/v1/constructor/pieces/:pieceId`: строгая блокировка самопересечений (`GEOMETRY_SELF_INTERSECTION`) и контуров `< 3` точек, автоматический пересчёт `seamPoints`/`areaMm2`/`perimeterMm`, запись `revisionHistory` и инвалидация старых `GradedPieceRevision` (Gatekeeper).
- **Остаточное ограничение:** при экспорте PDF/DXF гладкие Bezier-вершины пока экспортируются по базовым узлам полилинии (тесселяция ручек Безье в плотную полилинию/NURBS при экспорте — улучшение для Stage 21).

---

### STAGE 21 — Автоматическая параметрическая градация и пакетный мультиразмерный экспорт
- **Статус:** `COMPLETE` *(программно реализовано со статусом `ALGORITHMIC_VERIFIED`; физическая проверка размеров ожидает отшива)*
- **Зависимости:** Stage 19 (`COMPLETE`), Stage 20 (`COMPLETE`)
- **Выполненные задачи:**
  1. Реализован конструктивный движок автоградации `AutoGradingEngine` (`src/modules/constructor/geometry/auto-grading.engine.ts`) для ряда **40–54** и расширяемых сеток (`EU_34_48`, `LETTER_XS_XXL`) с индивидуальными правилами по типам деталей (пояс растёт на $+40$ мм по длине при постоянной ширине $60$ мм; бок юбки $+10$ мм при фиксированной оси и шлице).
  2. Добавлена градация ручек Безье (`cpIn`/`cpOut`) и точная миллиметровая тесселяция кривых Безье (`tessellateBezierContour`) в PDF и DXF экспортёрах.
  3. Добавлены API `POST /grading/auto-grade`, `GET /grading/revisions`, `POST /export/multi-size` (один выбранный размер или весь ряд 40–54).
  4. Реализованы мультиразмерный вложенный PDF A4 (1:1 + квадрат 100×100 мм + перекрытия 15 мм) и многослойный ASTM DXF (`SIZE_<sz>_CUT`, `SIZE_<sz>_SEW`).
  5. В 2D CAD-холст `/admin/constructor/[id]` добавлена панель мультиразмерного оверлея (кнопка «Автоградация 40–54», переключатели видимости размеров, кнопки мультиразмерного PDF/DXF).
- **Ограничение:** градация имеет статус `ALGORITHMIC_VERIFIED` и **не является физически подтверждённой** до распечатки и примерки крайних размеров ряда.

---

### STAGE 22 — Расширение параметрических генераторов одежды и конструктора фасонов
- **Статус:** `COMPLETE` *(программно / `ALGORITHMIC_VERIFIED`; физические макеты по новым категориям ожидают отшива)*
- **Зависимости:** Stage 19 (`COMPLETE`), Stage 20 (`COMPLETE`), Stage 21 (`COMPLETE`)
- **Выполненные подэтапы (единая расширяемая архитектура `GarmentGeneratorRegistry`):**
  - **22A Женские брюки (`TrousersGenerator`):** фасоны `STRAIGHT`, `TAPERED`, `WIDE`, посадка `HIGH`/`MEDIUM`/`LOW`, 5 деталей (передняя/задняя половинки с балансом сидения, пояс, мешковина кармана, гульфик).
  - **22B Базовый лиф (`BodiceGenerator`):** фасоны `FITTED`, `SEMI_FITTED`, `STRAIGHT`, полочка/спинка, баланс $Д_{тп} - Д_{тс}$, нагрудная и талиевые вытачки, расчёт дуги проймы $Д_{пр}$.
  - **22C Платья (`DressGenerator`):** фасоны `STRAIGHT`, `FITTED`, `LOOSE`, `WAIST_SEAM` (варианты юбочной части: `STRAIGHT_SKIRT`, `A_LINE_SKIRT`, `FLARED_SKIRT`) + опциональный втачной рукав.
  - **22D Втачной рукав (`SleeveGenerator`):** фасоны `BASIC`, `NARROW`, `WIDE`, длина `LONG`/`SHORT`, конструктивное согласование дуги оката $Д_{ок}$ с проймой $Д_{пр}$.
  - **22E Жакеты и пальто (`OuterwearGenerator`):** `JACKET` и `COAT`, `SINGLE_BREASTED`/`DOUBLE_BREASTED`, 8 деталей (полочка с бортом и лацканом, спинка, рукав, отложной воротник, подборт + отдельная 3-детальная система подкладки со складкой на свободу спинки $+20$ мм).
- **Ограничение:** все новые генераторы имеют статус `ALGORITHMIC_VERIFIED` и требуют физической проверки (печать 1:1 и отшив макетов) перед коммерческой публикацией.

---

### STAGE 23 — Реалистичная 3D-примерка с физикой ткани (Real 3D Cloth Simulation)
- **Статус:** `COMPLETE` *(Stage 23: Digital XPBD Engine — `isRealPhysics: true`)*
- **Зависимости:** Stage 19, Stage 20
- **Цель:** Заменить заглушку `DEMO_HEURISTIC` (`isRealPhysics: false`) на полноценную физическую 3D-симуляцию драпировки ткани на параметрическом аватаре.
- **Выполнено:**
  1. `ParametricAvatarEngine` — параметрический 3D женский аватар по индивидуальным меркам `MeasurementProfile` + аналитический коллайдер тела и конечностей.
  2. `ClothMeshBuilder` — 2D→3D триангуляция деталей с контролем качества (`LOW`/`MEDIUM`/`HIGH`), анатомической обёрткой и генерацией швов (`seamConstraints`).
  3. `XpbdClothSolver` — собственный XPBD-решатель физики ткани (гравитация `-9.81 m/s²`, stretch/shear/bend compliance, сшивание швов, коллизии с аватаром + трение, spatial-hash самопересечения, Fit Diagnostics и Strain Heatmap `COLOR_0`).
  4. `FABRIC_MATERIAL_PRESETS` — 6 физических пресетов тканей (Хлопок, Трикотаж, Деним, Шёлк, Шерсть, Пальтовая).
  5. `GlbGarmentExporter.generateSceneGlb` + интерактивный WebGL 3D-вьюпорт `ClothSimulationViewer` во вкладке `3D` конструктора + тесты `tests/stage-23-3d-cloth-simulation.test.ts` (6/6 PASS).
  6. **Честное ограничение:** цифровая 3D-симуляция не заменяет физический отшив (`PHYSICALLY_VERIFIED`).

---

### STAGE 24 — Автоматический Tech Pack (PDF) и коммерческий мост «Конструктор $\rightarrow$ Магазин»
- **Статус:** `COMPLETE` *(Stage 24: Tech Pack PDF, BOM, Production Statuses & Constructor→Store Bridge)*
- **Зависимости:** Stage 21, Stage 23
- **Цель:** Автоматически формировать производственную документацию и публиковать проверенные выкройки напрямую в существующий каталог магазина без дублирования.
- **Выполнено:**
  1. `TechPackPdfGenerator` (`src/modules/constructor/tech-pack/tech-pack-pdf.generator.ts`) — 5-страничный печатный Tech Pack PDF (титул, векторные эскизы перед/спинка, детали кроя, мерки, прибавки, сетка 40–54, BOM, фурнитура, швы, технология пошива, ОТК, аудит, цифровая XPBD и физическая валидация).
  2. `TechPackService` (`src/modules/constructor/tech-pack/tech-pack.service.ts`) — BOM из 9 типов компонентов (без выдумывания расхода и цен), экспорт размерной сетки 40–54 в CSV, строгий жизненный цикл (`DRAFT` → `ALGORITHMIC_VERIFIED` → `DIGITALLY_SIMULATED` → `PHYSICALLY_VERIFIED` → `PRODUCTION_APPROVED`), мост в `Product` / `ProductVariant` / `ProductImage` с защитой от дублирования и проверкой Production Gatekeeper.
  3. UI-панель `TechPackAndPublishPanel` во вкладке `Tech Pack` существующего `/admin/constructor/[id]`.
  4. Тесты `tests/stage-24-tech-pack-and-store-bridge.test.ts` (4/4 PASS).
  5. **Ограничение:** загрузка бинарных файлов в Cloudflare R2 выполняется в рамках Stage 25 при подключении production-кредов R2.

---

### STAGE 25 — Production-инфраструктура, боевой эквайринг и почта
- **Статус:** `CODE READY / BLOCKED ON LIVE CREDENTIALS` *(программная подготовка, аудит, безопасность и 6 runbook-документов завершены; требуются боевые реквизиты владельца)*
- **Зависимости:** Stage 10.2, Stage 11, Stage 14 (все программно готовы)
- **Выполнено в Stage 25:**
  - HTTP Security Headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`) в `src/main.ts`.
  - Magic-byte валидация файлов (`%PDF-`, `glTF`, PNG/JPEG/WebP, DXF) в `R2StorageService`.
  - `ResendMailService` с ретраями (3 попытки), PII-маскировкой, шаблонами и `createMailService()` в `AuthModule`.
  - Fail-closed защита `FreedomPayGateway` в `NODE_ENV=production` без боевых ключей.
  - Расширенный `/health/ready` с задержкой БД и несекретными флагами инфраструктуры.
  - Обновлён `.github/workflows/ci.yml`, проверен production `next build` (33/33 маршрутов).
  - Созданы 6 документов (`STAGE_25_PRODUCTION_READINESS_AUDIT.md`, `STAGE_25_DEPLOYMENT_RUNBOOK.md`, `STAGE_25_DATABASE_MIGRATION_PLAN.md`, `STAGE_25_SECURITY_CHECKLIST.md`, `STAGE_25_ENVIRONMENT_VARIABLES.md`, `STAGE_25_ROLLBACK_PLAN.md`) и `tests/stage-25-production-infrastructure.test.ts` (4/4 PASS).
- **Остаётся (требуются действия владельца):** боевые ключи Freedom Pay, Resend + DNS SPF/DKIM, production бакеты R2, разрешение на миграцию Neon Production.
- **Цель:** Перевести платформу с sandbox/console заглушек на боевые внешние сервисы и синхронизировать `main` с `adilet/site-design`.
- **Задачи:**
  1. Подключить боевые реквизиты Freedom Pay (`FREEDOM_PAY_MERCHANT_ID`, `FREEDOM_PAY_SECRET_KEY`, `FREEDOM_PAY_TEST_MODE=false`) и проверить боевой webhook.
  2. Реализовать `SmtpMailService` / `ResendMailService` поверх `IMailService`, настроить DKIM/SPF/DMARC для домена и заменить `ConsoleMailService` в production.
  3. Провести аудит и подготовить единую Prisma-миграцию для разницы схем между `main` (Stage 6.6) и `adilet/site-design` (Stage 17+).
  4. Выполнить ревью, merge `adilet/site-design` $\rightarrow$ `main` (только по отдельному разрешению владельца) и Production Deploy (Vercel + Neon + Cloudflare R2).
- **Критерий готовности:** Production работает на актуальной кодовой базе с боевым R2, боевым Freedom Pay и реальной доставкой email.

---

### STAGE 26 — Финальная приёмка и готовность к коммерческому запуску (Final Acceptance & Commercial Launch Readiness)
- **Статус:** `ACCEPTANCE COMPLETE / LAUNCH BLOCKED ON EXTERNAL ACTIONS` *(программная приёмка, полный E2E, аудит 7 генераторов, 3D XPBD и Gatekeeper завершены на 100% PASS; коммерческий запуск ожидает боевых ключей, миграции Neon Production и физического отшива первого товара)*
- **Выполнено в Stage 26:**
  - Полный E2E тест `tests/stage-26-final-acceptance-e2e.test.ts` (5/5 PASS): клиентский путь (каталог → регистрация → RBAC → Purchase Guard → корзина → checkout), админка (просмотр заказа + управление товаром), все 7 генераторов (`SKIRT`..`COAT` → CAD → градация 40–54 → PDF/DXF → Tech Pack), XPBD 3D и блокировка публикации Gatekeeper.
  - Созданы 5 документов финальной приёмки: `STAGE_26_FINAL_ACCEPTANCE_REPORT.md`, `STAGE_26_E2E_TEST_REPORT.md`, `STAGE_26_PHYSICAL_VALIDATION_PLAN.md`, `STAGE_26_BLOCKERS_AND_ACTIONS.md`, `STAGE_26_COMMERCIAL_LAUNCH_CHECKLIST.md`.
- **Остаётся для реального старта продаж (вне кода):** боевые ключи (Freedom Pay, Resend, R2), разрешение на commit/merge/deploy и Neon migration, физический отшив юбки 44 и боевая контрольная покупка.

---

## 4. Граф зависимостей этапов

```mermaid
flowchart TD
    S16["Stage 16: Skirt Engine + CAD UI (COMPLETE)"]
    S17["Stage 17/17.1: Physical Package (BLOCKED: Print/Sew)"]
    S18["Stage 18: Physical Skirt Validation & Fitting"]
    S19["Stage 19: Unified MeasurementProfile"]
    S20["Stage 20: Interactive 2D CAD Editor"]
    S21["Stage 21: Parametric Grading & Multi-Size Export"]
    S22["Stage 22: Garment Engines (Bodice, Trousers, Dress, Coat)"]
    S23["Stage 23: Real 3D Cloth Physics Simulation"]
    S24["Stage 24: Tech Pack PDF & Store Bridge"]
    S25["Stage 25: Prod Infra (Freedom Pay, SMTP, Merge to main)"]
    S26["Stage 26: Commercial Launch & Live QA"]

    S16 --> S17
    S17 --> S18
    S16 --> S19
    S16 --> S20
    S18 --> S21
    S19 --> S21
    S18 --> S22
    S19 --> S22
    S21 --> S22
    S19 --> S23
    S20 --> S23
    S21 --> S24
    S23 --> S24
    S24 --> S26
    S25 --> S26
```

---

## 5. Разделение уровней контроля качества

На каждом этапе строго разделяются три независимых вида верификации:
1. **Программная проверка (Software QA):** `npx tsc --noEmit` (backend & frontend), unit/E2E тесты, RBAC/безопасность, отсутствие регрессий, браузерная проверка UI.
2. **Алгоритмическая проверка (Algorithmic CAD QA):** математический баланс по методике (ЦНИИШП/ЕМКО СЭВ), точность сопряжения срезов и вытачек ($\le 0.001$ мм), замкнутость контуров, отсутствие самопересечений, соответствие слоёв ASTM D6673-10 и ISO 32000-1.
3. **Физическая проверка (Physical Garment QA):** распечатка 1:1, замер калибровочного квадрата линейкой ГОСТ 427-75 ($\pm 0.5$ мм), отшив реального макета из ткани, примерка на манекене/фигуре и подписание протокола по ГОСТ 25295-2003.

---

## 6. Ключевые риски и технические ограничения

| Риск / Ограничение | Влияние | Митигация |
| :--- | :---: | :--- |
| **Расхождение веток (47 коммитов на `adilet/site-design` против `main`)** | Высокое | Перед Stage 25 провести аккуратный аудит Prisma-миграций и тестовый dry-run на staging Neon branch. |
| **Отсутствие физического отшива макета №1** | Высокое | Не переходить к массовому тиражированию генераторов до физической калибровки первого алгоритма юбки (Stage 18). |
| **Сложность реальной 3D-физики ткани** | Высокое | Вынести физический solver в асинхронный worker/очередь (не блокировать HTTP event loop NestJS), начать с XPBD/Blender headless. |
| **Внешние бизнес-блокеры (Freedom Pay, SMTP, контент 22 моделей)** | Среднее | Программные этапы 19–24 выполняются независимо от коммерческих договоров, но финальный запуск (Stage 26) невозможен без них. |
| **Отсутствие автоматической раскладки (Nesting) на ткани** | Низкое | На первом этапе используется технологическая схема раскладки в Tech Pack; алгоритм автоматического нестинга — пост-релизная оптимизация. |
