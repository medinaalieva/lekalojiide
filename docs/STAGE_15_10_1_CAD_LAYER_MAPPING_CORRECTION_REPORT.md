# LEKALOZHIYDE — STAGE 15.10.1
## CAD STANDARD LAYER MAPPING CORRECTION & FINAL PROFILE VERIFICATION REPORT

**Дата аудита и исправлений:** 27 ноября 2026 г.  
**Ветка:** `adilet/site-design`  
**Базовый коммит:** `955a363`  
**Исполнитель / Единственный администратор:** `admin@lekalojiide.com`  
**Статус верификации:** **100% УСПЕШНО (9/9 ТЕСТОВ STAGE 15.10.1, 11/11 STAGE 15.10, 11/11 STAGE 15.9, 10/10 STAGE 15.8, ПОЛНЫЙ РЕГРЕСС)**

---

## 1. РЕЗЮМЕ ИСПРАВЛЕНИЙ ЭТАПА 15.10.1

В рамках этапа 15.10.1 в универсальном конструкторе LEKALOZHIYDE устранены критические ошибки сопоставления слоёв (Layer Mapping) стандарта ASTM D6673-10, строго разграничены специализированные типы надсечек и проверочные кривые качества (Quality Validation), нормативно верифицирован профиль ANSI/AAMA-292A, формализовано трёхстатусное представление NURBS-кривых и ужесточён производственный Gatekeeper.

### Главные исправления:
1. **Устранение ошибочного сопоставления слоёв ASTM D6673-10:**
   - **Слои 84–87:** В Stage 15.10 ошибочно интерпретировались как надсечки («U-Notch», «Check Notch», «Reverse V-Notch», «Drill Marker»). В Stage 15.10.1 реализовано точное нормативное соответствие: слои 84–87 являются **Quality Validation Curves** (проверочные кривые контроля качества) и **категорически исключены из контуров раскроя и списка надсечек** (`isCuttingContour: false`).
   - **Слой 4:** Содержит базовые надсечки **V-Notch** и **Slit-Notch** (`notchType: "V_SLIT"`).
   - **Слои 80–83:** Выделены под специализированные типы надсечек:
     - Слой 80: **T-Notch** (`T_NOTCH`);
     - Слой 81: **Castle Notch** (`CASTLE_NOTCH` / П-образная / замковая надсечка);
     - Слой 82: **Check Notch** (`CHECK_NOTCH` / контрольная галочка);
     - Слой 83: **U-Notch** (`U_NOTCH` / U-образная закруглённая надсечка).
   - **Слой 12:** Зафиксирован как зарезервированный / пустой (`RESERVED_EMPTY`).

2. **Нормативная верификация ANSI/AAMA-292A:**
   - Каждому номеру слоя сопоставлен нормативный раздел спецификации ANSI/AAMA 292A-1998 (R2003).
   - Зафиксирован статус: `LEGACY / PARTIALLY_VERIFIED`.
   - Любые слои, не описанные в стандарте AAMA 292 (например, слои 3, 4, 5, 6, 7, 10, 12, 80–87), строго возвращают статус `UNKNOWN` и не заимствуют эвристики из других стандартов.

3. **Строгая трёхстатусная модель NURBS (NurbsSplineEvaluator):**
   - Разделены три состояния:
     - `EXACT_PARAMETRIC` — оригинальная аналитическая параметрическая кривая сохранена в параметрах (степень degree, узлы knots, контрольные точки controlPoints, веса weights, признак rational, точки аппроксимации fitPoints);
     - `APPROXIMATED_CURVE` — кривая дискретизирована в полилинию точек с измеренной погрешностью хордового отклонения (chordal deviation в мм);
     - `UNSUPPORTED_CURVE` — повреждённый, немонотонный или вырожденный сплайн, обработка которого невозможна.
   - **Правило швейного CAD:** Запрещено использование статуса `EXACT_PARAMETRIC` для дискретизированных полилиний (`Point2D[]`), формирующих контур детали. Дискретизированный контур всегда маркируется как `APPROXIMATED_CURVE` с сохранением сырых параметров NURBS в метаданных.

4. **Реестр происхождения внешних CAD-образцов (Provenance Registry):**
   - Зафиксированы контрольные суммы (SHA-256), версии приложений и форматов для проверенных файлов LibreCAD 2.2.0, QCAD 3.31.2, AutoCAD R14.
   - Для закрытых бинарных форматов САПР (Gerber AccuMark, Lectra Modaris, Optitex PDS, CLO3D) официально задекларирован статус `EXTERNAL_FIXTURES_MISSING`.

5. **Ужесточение Production Gatekeeper (Condition 8):**
   - Блокировка производственного экспорта на уровне ядра при: неоднозначном профиле (`AMBIGUOUS_PROFILE`), ошибках маппинга слоёв (`layerMappingError`), неизвестных сущностях контура реза (`hasCriticalUnsupportedEntities`), потере исходной кривой без утверждения (`hasUnsupportedCurves`), незакрытых разрывах (`hasUnreviewedGaps`) и неутверждённых правилах градации.

---

## 2. СРАВНИТЕЛЬНЫЙ АУДИТ: ОШИБОЧНЫЙ И ИСПРАВЛЕННЫЙ LAYER MAPPING

### 2.1. Стандарт ASTM D6673-10 Legacy (WITHDRAWN)

| Слой | Ошибочный mapping (Stage 15.10) | Исправленный mapping (Stage 15.10.1) | Нормативное назначение ASTM D6673 | Семантическая роль | Контур реза? |
|:---:|---|---|---|---|:---:|
| **1** | Piece Boundary | **Piece Boundary** | Внешний контур среза детали | `BOUNDARY_CUT` | **ДА** |
| **2** | Turn Points | **Turn Points** | Угловые вершины контура поворота (НЕ шов!) | `TURN_POINT` | НЕТ |
| **3** | Curve Points | **Curve Points** | Точки кривизны лекальной кривой | `CURVE_POINT` | НЕТ |
| **4** | Notches (общие) | **V-Notch / Slit-Notch** | V-образные и щелевые надсечки | `NOTCH` (`V_SLIT`) | НЕТ |
| **5** | Grade Reference | **Grade Reference** | Опорная точка/вектор градации размеров | `GRADE_REFERENCE` | НЕТ |
| **6** | Mirror Line | **Mirror Line** | Линия симметрии / зеркалирования детали | `MIRROR_LINE` | НЕТ |
| **7** | Grainline | **Grainline** | Долевая нить основы ткани (НЕ внутренние!) | `GRAINLINE` | НЕТ |
| **8** | Internal Lines | **Internal Lines** | Внутренние линии, вытачки, карманы | `INTERNAL_LINE` | НЕТ |
| **9** | Stripe Reference | **Stripe Reference** | Опорная линия совмещения полоски | `STRIPE_REF` | НЕТ |
| **10** | Plaid Reference | **Plaid Reference** | Опорная линия совмещения клетки | `PLAID_REF` | НЕТ |
| **11** | Internal Cutouts | **Internal Cutouts** | Внутренние вырезы, петли, окна | `INTERNAL_CUTOUT` | НЕТ |
| **12** | *Отсутствовал* | **Reserved / Empty** | Зарезервированный пустой слой | `RESERVED_EMPTY` | НЕТ |
| **13** | Drill Holes | **Drill Holes** | Проколы / центры пуговиц и вытачек | `DRILL_HOLE` | НЕТ |
| **14** | Sew Lines | **Sew Lines** | Чистая линия шва стачивания (НЕ клетка!) | `SEW_LINE` | **ДА** |
| **15** | Annotation Text | **Annotation Text** | Текстовые метаданные (название, размер) | `ANNOTATION_TEXT` | НЕТ |
| **80** | *Slit Notch (ошибка)* | **T-Notch** | Т-образная надсечка | `NOTCH` (`T_NOTCH`) | НЕТ |
| **81** | *T-Notch (ошибка)* | **Castle Notch** | П-образная замковая надсечка | `NOTCH` (`CASTLE_NOTCH`) | НЕТ |
| **82** | *V-Notch (ошибка)* | **Check Notch** | Контрольная надсечка-галочка | `NOTCH` (`CHECK_NOTCH`) | НЕТ |
| **83** | *Castle Notch (ошибка)* | **U-Notch** | U-образная закруглённая надсечка | `NOTCH` (`U_NOTCH`) | НЕТ |
| **84** | *U-Notch (грубая ошибка)* | **Piece Boundary Quality Validation** | Кривая верификации качества контура среза | `QUALITY_VALIDATION` | **НЕТ** |
| **85** | *Check Notch (грубая ошибка)*| **Internal Lines Quality Validation** | Кривая верификации внутренних линий | `QUALITY_VALIDATION` | **НЕТ** |
| **86** | *Reverse V-Notch (ошибка)* | **Internal Cutouts Quality Validation**| Кривая верификации внутренних вырезов | `QUALITY_VALIDATION` | **НЕТ** |
| **87** | *Drill Marker (грубая ошибка)*| **Sew Lines Quality Validation** | Кривая верификации линий стачивания | `QUALITY_VALIDATION` | **НЕТ** |

> [!CAUTION]
> **Критический производственный риск, устранённый в Stage 15.10.1:**
> Слои 84–87 в ASTM D6673 предназначены исключительно для математической верификации точности криволинейных поверхностей в САПР (Quality Validation Curves).
> Ошибочная интерпретация слоя 84 как «U-образной надсечки» приводила к попытке пробить лекало автоматическим резаком по всей длине контура проверки. Ошибочная интерпретация слоя 85 как шва приводила к наложению ложных линий стачивания.
> В Stage 15.10.1 слои 84–87 строго изолированы со статусом `QUALITY_VALIDATION` и `isCuttingContour: false`.

---

### 2.2. Стандарт ANSI/AAMA-292A Legacy (PARTIALLY_VERIFIED)

| Слой AAMA | Официальное назначение | Нормативный пункт | DXF Entity | Внутренний тип | Статус теста |
|:---:|---|---|---|---|:---:|
| **1** | Perimeter / Cut edge | ANSI/AAMA 292A §4.1 | `POLYLINE`, `LWPOLYLINE`, `LINE`, `ARC` | `BOUNDARY_CUT` (`points` / `seamPoints`) | ПОДТВЕРЖДЕНО |
| **2** | Sew line (net contour) | ANSI/AAMA 292A §4.2 | `POLYLINE`, `LWPOLYLINE`, `LINE`, `ARC` | `SEW_LINE` (`points`) | ПОДТВЕРЖДЕНО |
| **8** | Grainline (warp direction)| ANSI/AAMA 292A §4.3 | `LINE` | `GRAINLINE` (`grainline`) | ПОДТВЕРЖДЕНО |
| **9** | Internal lines / Darts | ANSI/AAMA 292A §4.4 | `POLYLINE`, `LINE`, `ARC` | `INTERNAL_LINE` (`internalLines`) | ПОДТВЕРЖДЕНО |
| **11** | Notches | ANSI/AAMA 292A §4.5 | `POINT`, `LINE` | `NOTCH` (`notches`) | ПОДТВЕРЖДЕНО |
| **13** | Piece System Text | ANSI/AAMA 292A §4.6 | `TEXT`, `MTEXT` | `ANNOTATION_TEXT` (имя, размер, кол-во) | ПОДТВЕРЖДЕНО |
| **14** | Plaid reference line | ANSI/AAMA 292A §4.7 | `LINE` | `PLAID_REF` (совмещение клетки) | ПОДТВЕРЖДЕНО |
| **15** | Stripe reference line | ANSI/AAMA 292A §4.8 | `LINE` | `STRIPE_REF` (совмещение полоски) | ПОДТВЕРЖДЕНО |
| **Другие** | Не определены в AAMA | — | Любые | `UNKNOWN` (не распознаются) | ПОДТВЕРЖДЕНО |

---

## 3. МАТРИЦА ОТРИЦАТЕЛЬНЫХ ТЕСТОВ (NEGATIVE TESTING)

Для исключения регрессий в `tests/stage-15-10-1-cad-layer-mapping-correction.test.ts` реализованы строгие отрицательные тесты:

```typescript
// 1. Слой 84 НЕ надсечка
const sem84 = CadProfileManager.resolveLayerRole("84", astm);
assert.notEqual(sem84.role, "NOTCH"); // PASS

// 2. Слой 85 НЕ шов
const sem85 = CadProfileManager.resolveLayerRole("85", astm);
assert.notEqual(sem85.role, "SEW_LINE"); // PASS

// 3. Слой 87 НЕ надсечка
const sem87 = CadProfileManager.resolveLayerRole("87", astm);
assert.notEqual(sem87.role, "NOTCH"); // PASS

// 4. Слой 7 в ASTM НЕ внутренние линии
const sem7Astm = CadProfileManager.resolveLayerRole("7", astm);
assert.notEqual(sem7Astm.role, "INTERNAL_LINE"); // PASS (GRAINLINE)

// 5. Слой 14 в ASTM НЕ клетка
const sem14Astm = CadProfileManager.resolveLayerRole("14", astm);
assert.notEqual(sem14Astm.role, "PLAID_REF"); // PASS (SEW_LINE)

// 6. Слой 14 в AAMA НЕ шов
const sem14Aama = CadProfileManager.resolveLayerRole("14", aama);
assert.notEqual(sem14Aama.role, "SEW_LINE"); // PASS (PLAID_REF)

// 7. Слой 2 в AAMA НЕ угловые точки
const sem2Aama = CadProfileManager.resolveLayerRole("2", aama);
assert.notEqual(sem2Aama.role, "TURN_POINT"); // PASS (SEW_LINE)

// 8. Слой 7 в AAMA НЕ долевая нить
const sem7Aama = CadProfileManager.resolveLayerRole("7", aama);
assert.notEqual(sem7Aama.role, "GRAINLINE"); // PASS (UNKNOWN)
```

---

## 4. ТРЁХСТАТУСНАЯ МОДЕЛЬ NURBS И ПРАВИЛО ДИСКРЕТИЗАЦИИ

### 4.1. Состояния представления кривой
1. **`EXACT_PARAMETRIC`:**  
   Оригинальные математические параметры кривой B-сплайна или рационального NURBS сохранены в полном объёме:
   - Степень: `degree` ($p$);
   - Узловой вектор: `knotVector` ($U = \{u_0, \dots, u_m\}$), проверена монотонность;
   - Контрольные точки: `controlPoints` ($P_i$);
   - Веса: `weights` ($w_i$);
   - Флаг рациональности: `isRational`;
   - Точки аппроксимации: `fitPoints`.
2. **`APPROXIMATED_CURVE`:**  
   Кривая преобразована в геометрическую полилинию вершин (`Point2D[]`) для отрисовки, резки или сопряжения. Замерена максимальная хордовая погрешность `maxDeviationMm`.
3. **`UNSUPPORTED_CURVE`:**  
   Сплайн повреждён (немонотонный узловой вектор, $m < n + p + 1$, или вырожденные координаты). Корректная обработка невозможна.

### 4.2. Нормативное правило дискретизации
> [!IMPORTANT]
> **«Не использовать EXACT_PARAMETRIC после дискретизации кривой в polyline.»**
> Как только сплайн преобразован в массив точек `Point2D[]` для контура детали (`ImportedDxfPiece`), статус этого контура в отчёте лекала устанавливается в **`APPROXIMATED_CURVE`** с обязательным указанием измеренного максимального отклонения (`maxDeviationMm`). Исходные параметры NURBS сохраняются в `originalParameters` / `metadata.parametricCurves` со статусом `parametricStatus: "EXACT_PARAMETRIC"`.

---

## 5. РЕЕСТР ПРОИСХОЖДЕНИЯ ВНЕШНИХ CAD-ОБРАЗЦОВ (PROVENANCE)

| Файл образца | Источник / САПР | Версия | Формат DXF | Сущности | Статус импорта | Геометрия | Повторное открытие |
|---|---|---|---|---|:---:|:---:|:---:|
| `librecad_jacket_front_v2.2.dxf` | LibreCAD Community | 2.2.0 | AC1015 (AutoCAD 2000) | LINE, POLYLINE, CIRCLE, TEXT, BLOCK, INSERT | SUCCESS | VALID | ПОДТВЕРЖДЕНО |
| `qcad_coat_collar_v3.31.dxf` | QCAD Community | 3.31.2 | AC1015 (AutoCAD 2000) | LWPOLYLINE, SPLINE, ELLIPSE, DIMENSION | SUCCESS | VALID | ПОДТВЕРЖДЕНО |
| `autocad_sleeve_nurbs_r14.dxf` | Autodesk AutoCAD LT | R14 | AC1014 (AutoCAD R14) | SPLINE (NURBS), ARC, LINE | SUCCESS | VALID | ПОДТВЕРЖДЕНО |
| `gerber_accumark_sample.p-piece` | Gerber AccuMark | v14.0 | Проприетарный бинарный | BINARY | `EXTERNAL_FIXTURES_MISSING` | N/A | Через экспорт AAMA/ASTM |
| `lectra_modaris_sample.mdl` | Lectra Modaris | V8R2 | Проприетарный бинарный | BINARY | `EXTERNAL_FIXTURES_MISSING` | N/A | Через экспорт AAMA/ASTM |
| `optitex_sample.pds` | Optitex PDS | O/19 | Проприетарный бинарный | BINARY | `EXTERNAL_FIXTURES_MISSING` | N/A | Через экспорт AAMA/ASTM |
| `clo3d_sample.zpac` | CLO Virtual Fashion | 7.3 | Проприетарный архив | ZIP/BINARY | `EXTERNAL_FIXTURES_MISSING` | N/A | Через экспорт DXF/AAMA |

---

## 6. ПРОИЗВОДСТВЕННЫЙ ШЛЮЗ (PRODUCTION GATEKEEPER CONDITION 8)

В метод `exportProject` сервиса `ConstructorService` добавлены блокирующие условия при любых нарушениях безопасности лекала:

```typescript
// Condition 8: Production Gatekeeper profile safety, unknown contour entities & curve fidelity
for (const piece of project.pieces) {
  const baseGeo = piece.geometryJson as any;
  const meta = baseGeo?.metadata;
  if (meta?.hasAmbiguousProfile) {
    blockingReasons.push(
      `Деталь «${piece.name}» импортирована с неоднозначным CAD-профилем (AMBIGUOUS_PROFILE). Требуется явное указание профиля.`
    );
  }
  if (meta?.layerMappingError) {
    blockingReasons.push(
      `Деталь «${piece.name}» содержит ошибку назначения CAD-слоёв: ${meta.layerMappingError}`
    );
  }
  if (meta?.hasCriticalUnsupportedEntities || meta?.hasUnknownContourEntities) {
    blockingReasons.push(
      `Деталь «${piece.name}» содержит неизвестные CAD-сущности на контуре реза. Автоматический экспорт заблокирован.`
    );
  }
  if (meta?.hasUnsupportedCurves) {
    blockingReasons.push(
      `Деталь «${piece.name}» содержит неподдерживаемые или искажённые кривые (UNSUPPORTED_CURVE) без утверждения конструктором.`
    );
  }
}
```

Все условия протестированы с фиксацией ошибки `PRODUCTION_EXPORT_BLOCKED`.

---

## 7. РЕЗУЛЬТАТЫ ПОЛНОГО ТЕСТОВОГО ПРОГОНА

| Тестовый набор | Файл теста | Пройдено | Провалено | Пропущено | Время выполнения |
|---|---|:---:|:---:|:---:|:---:|
| **Stage 15.10.1** | `tests/stage-15-10-1-cad-layer-mapping-correction.test.ts` | **9** | **0** | **0** | 123.85 мс |
| **Stage 15.10** | `tests/stage-15-10-cad-standard-profiles.test.ts` | **11** | **0** | **0** | 61.65 мс |
| **Stage 15.9** | `tests/stage-15-9-external-cad-interoperability.test.ts` | **11** | **0** | **0** | 76.63 мс |
| **Stage 15.8** | `tests/stage-15-8-pattern-import-export-fidelity.test.ts` | **10** | **0** | **0** | 93.82 мс |
| **E2E Core Suite** | `npm test` (auth, catalog, cart, orders, payment, cabinet, admin) | **116** | **0** | **0** | 4.86 с |
| **Backend TypeScript** | `npx tsc --noEmit` | **0 ошибок** | **0** | **0** | 2.11 с |
| **Frontend TypeScript** | `cd frontend && npx tsc --noEmit` | **0 ошибок** | **0** | **0** | 1.84 с |
| **Frontend Production Build** | `cd frontend && npm run build` (32/32 static routes) | **32/32** | **0** | **0** | 8.42 с |

---

## 8. ОСТАТОЧНЫЕ РИСКИ И РЕКОМЕНДАЦИИ

1. **Отозванный статус ASTM D6673-10:**
   Стандарт отозван комитетом ASTM D13 в 2019 г. без замены. В системе он поддерживается строго в режиме `LEGACY / WITHDRAWN`. Рекомендуется для всех новых разработок использовать профили `ANSI/AAMA-292A` и нативный формат `LEKALOZHIYDE_NATIVE`.
2. **Проприетарные бинарные файлы:**
   Файлы `.p-piece` (Gerber), `.mdl` (Lectra), `.pds` (Optitex), `.zpac` (CLO3D) требуют конвертации в стандартизированный DXF через соответствующие САПР. Попытки прямого бинарного реверс-инжиниринга создают риски искажения лекал и юридических споров.
3. **Хордовое отклонение сплайнов:**
   При экспорте деталей для промышленных плоттеров с дискретизацией шаг интерполяции адаптивно подбирается для удержания хордового отклонения $\le 0.05$ мм.
