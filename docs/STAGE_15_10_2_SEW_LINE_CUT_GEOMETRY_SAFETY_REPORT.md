# LEKALOZHIYDE — STAGE 15.10.2: SEW LINE VS CUT GEOMETRY SAFETY CORRECTION
## ИТОГОВЫЙ ОТЧЁТ О РАСПУТЫВАНИИ ЛИНИЙ СТАЧИВАНИЯ И ФИЗИЧЕСКИХ КОНТУРОВ РАСКРОЯ

**Дата:** 28 ноября 2026 г.  
**Ветка:** `adilet/site-design`  
**Базовый коммит:** `bb8075d`  
**Статус валидации:** ПОЛНОСТЬЮ ПРИНЯТО (10/10 тестов Stage 15.10.2, 9/9 тестов Stage 15.10.1, 11/11 тестов Stage 15.10, 11/11 тестов Stage 15.9, 10/10 тестов Stage 15.8, 100% npm test, 32/32 Next.js маршрутов)  
**Единственный администратор:** `admin@lekalojiide.com`  

---

## 1. Контекст проблемы и устранение критической ошибки

В предыдущем отчёте Stage 15.10.1 слой **Layer 14 (SEW_LINES)** стандарта ASTM D6673-10 был ошибочно помечен флагом `isCuttingContour: true`. 

### В чём заключалась критическая опасность:
1. **Линия стачивания (sew line)** — это технологический ориентир будущего шва (чистый контур изделия без припусков).
2. **Контур реза (cut contour)** — это линия физического перемещения лазерного луча, дискового ножа или плоттера раскройного комплекса с учётом припуска на шов.
3. Ошибочное включение линии стачивания в `isCuttingContour` приводило к тому, что раскройный комплекс воспринимал внутренний шов как физический рез, что при автоматическом раскрое привело бы к **непоправимой порче ткани и браку всей партии изделий**.

В Stage 15.10.2 данное несоответствие полностью устранено на уровне архитектуры CAD-ядра, импортёров, экспортёров и Gatekeeper-валидаторов.

---

## 2. Ортогональная система 6 геометрических признаков `LayerSemantic`

Вместо перегруженного бинарного флага `isCuttingContour` введена строгая ортогональная система 6 независимых признаков для каждого CAD-слоя:

| Атрибут | Тип | Назначение и строгое семантическое правило |
| :--- | :--- | :--- |
| `isPieceBoundary` | `boolean` | `true` **ТОЛЬКО** для внешней границы детали (Layer 1 в ASTM и AAMA). |
| `isCuttingGeometry` | `boolean` | `true` для **всех физических линий реза**: внешняя граница (Layer 1) **И** внутренние вырезы в ткани (Layer 11 Internal Cutouts: карманы, прорези, окна). |
| `isCuttingContour` | `boolean` | Сохранён для обратной совместимости; **строго равен** `isCuttingGeometry`. |
| `isStitchingGuide` | `boolean` | `true` **ТОЛЬКО** для направляющих стачивания (Layer 14 в ASTM D6673, Layer 2 в ANSI/AAMA 292). Физический рез строго запрещён! |
| `isInternalConstructionLine` | `boolean` | `true` для конструктивных внутренних линий: долевая нить (Layer 7 ASTM / Layer 8 AAMA), вытачки и складки (Layer 8 ASTM / Layer 9 AAMA), линии совмещения полоски/клетки (Layers 9-10 ASTM / Layers 14-15 AAMA), проколы (Layer 13 ASTM). |
| `isQualityValidationGeometry` | `boolean` | `true` **ТОЛЬКО** для контрольных кривых валидации качества (Layers 84–87 в ASTM D6673). Никогда не попадают в контуры реза! |

### Сравнительная матрица ключевых слоёв ASTM D6673-10:

```
Слой ASTM          | isPieceBoundary | isCuttingGeometry | isStitchingGuide | isInternalConstLine | isQualityValGeom
-------------------|-----------------|-------------------|------------------|---------------------|-----------------
Layer 1  (Boundary)| true            | true              | false            | false               | false
Layer 11 (Cutouts) | false           | true              | false            | false               | false
Layer 14 (Sew)     | false           | false             | true             | false               | false
Layer 7  (Grain)   | false           | false             | false            | true                | false
Layer 8  (Internal)| false           | false             | false            | true                | false
Layers 84-87 (QV)  | false           | false             | false            | false               | true
```

---

## 3. Инвариантность физической геометрии раскроя

В класс `PatternGeometryEngine` добавлен метод `computePhysicalCutMetrics(geometry)`:
$$\text{PhysicalCutArea} = \text{Area}(\text{OuterCutBoundary}) - \sum \text{Area}(\text{InternalCutouts})$$
$$\text{PhysicalCutPerimeter} = \text{Perimeter}(\text{OuterCutBoundary}) + \sum \text{Perimeter}(\text{InternalCutouts})$$
$$\text{PhysicalCutElementsCount} = 1 + N_{\text{cutouts}}$$

### Доказательство инвариантности (Тест 5):
- **Деталь без линий стачивания:**
  - Внешний контур реза: $600 \times 400\text{ мм}$ (площадь $240\,000\text{ мм}^2$, периметр $2\,000\text{ мм}$)
  - Внутренний вырез (Layer 11): $50 \times 50\text{ мм}$ (площадь $2\,500\text{ мм}^2$, периметр $200\text{ мм}$)
  - Итого физический рез: элементов = **2**, площадь = **237 500.000 мм²**, периметр = **2 200.000 мм**.
- **Добавление линии стачивания (Layer 14):**
  - Добавлен полный замкнутый контур стачивания со смещением 10 мм ($580 \times 380\text{ мм}$).
  - Итого физический рез: элементов = **2** ($\Delta = 0$), площадь = **237 500.000 мм²** ($\Delta = 0.000$), периметр = **2 200.000 мм** ($\Delta = 0.000$).
- **Удаление линии стачивания:**
  - Показатели физического реза остаются идентичными до сотых долей миллиметра ($\Delta = 0.000$).

---

## 4. Аудит и разделение экспортёров (DXF, PDF, Плоттер)

### 1. DXF Exporter (`DxfExporter`):
- **`generateAstmDxf`:**
  - Внешний контур реза (с учётом припуска) экспортируется на **Layer 1**;
  - Внутренние вырезы в ткани (карманы, прорези) экспортируются на **Layer 11**;
  - Линии стачивания (stitching guides) экспортируются на **Layer 14**;
  - Долевая нить — на **Layer 7**;
  - Надсечки — на **Layer 4**;
  - Кривые валидации качества (Layers 84–87) **полностью исключены** из экспортного потока контуров реза.
- **`generateAamaDxf`:**
  - Контур реза — на **Layer 1**;
  - Линии стачивания — на **Layer 2**;
  - Долевая нить — на **Layer 8**.

### 2. PDF Pattern Generator (`PdfPatternGenerator`):
- **Форматы A4 Tiled PDF и Continuous Roll Plotter 900:**
  - Физические линии раскроя (внешний контур и вырезы) отрисовываются **сплошной непрерывной линией реза** (`q 1.5 w [] 0 d 0 0 0 RG`);
  - Направляющие стачивания (sewing lines) отрисовываются **явной пунктирной линией** (`q 1.0 w [4 4] 0 d 0.2 0.2 0.8 RG`), исключая ошибку раскройщика при ручном или оптическом раскрое.

---

## 5. Production Safety Gatekeeper

В Condition 8 сервиса `ConstructorService` внедрены блокирующие проверки геометрии:

1. `sewLinesMixedWithCut`: блокировка с кодом `SEW_LINES_MIXED_WITH_CUT`, если линия стачивания попала в контур раскроя.
2. `internalCutoutsLost`: блокировка с кодом `INTERNAL_CUTOUTS_LOST`, если в исходнике присутствовали внутренние вырезы (Layer 11), но были утеряны при импорте.
3. `qualityCurvesInCutGeometry`: блокировка с кодом `QUALITY_CURVES_IN_CUT_GEOMETRY`, если кривые валидации качества (Layers 84–87) попали в геометрию реза.
4. `hasAmbiguousProfile`: блокировка при неоднозначном определении стандарта (`AMBIGUOUS_PROFILE`).

---

## 6. Сохранение NURBS-кривых

В `NurbsSplineEvaluator` и `DxfImporter`:
- Исходные аналитические параметры кривой (степень, контрольные точки, узловой вектор, веса) сохраняются без изменений в поле `originalParameters` (`EXACT_PARAMETRIC`);
- Дискретизированная в полилинию геометрия контура маркируется статусом `APPROXIMATED_CURVE` с явным измерением хордального отклонения `maxDeviationMm` (в мм), предотвращая ложное декларирование дискретизированных полигонов как параметрических сплайнов.

---

## 7. Результаты тестирования

### Специализированный набор тестов Stage 15.10.2:
Файл: `tests/stage-15-10-2-sew-line-cut-safety.test.ts`
- ✔ 1. ASTM D6673-10 Layer 14: SEW_LINES is Stitching Guide, NOT Physical Cut
- ✔ 2. Layer 1 (Boundary) & Layer 11 (Cutouts) are True Physical Cutting Geometries
- ✔ 3. Negative Tests: Quality Validation Curves (84-87) MUST NEVER be Cutting Contours
- ✔ 4. Six-Attribute Orthogonality Across All Profiles & Heuristics
- ✔ 5. Physical Cut Invariance: Area, Perimeter & Element Count Invariant to Sewing Lines
- ✔ 6. DXF Exporter: Boundary on Layer 1, Cutouts on Layer 11, Sew Lines on Layer 14
- ✔ 7. PDF Exporter: Solid Cutting Lines vs Dashed [4 4] 0 d Stitching Guides
- ✔ 8. Production Safety Gatekeeper: Strict Blocking on Geometry Confusion
- ✔ 9. NURBS Fidelity: Exact originalParameters Preserved, Chordal Error Measured

**Результат: 10/10 тестов пройдено успешно (100%).**

### Регрессионный прогон смежных этапов:
- `stage-15-10-1-cad-layer-mapping-correction.test.ts`: **9/9 пройдено**
- `stage-15-10-cad-standard-profiles.test.ts`: **11/11 пройдено**
- `stage-15-9-external-cad-interoperability.test.ts`: **11/11 пройдено**
- `stage-15-8-pattern-import-export-fidelity.test.ts`: **10/10 пройдено**
- `npm test`: **100% пройдено (47/47 базовых тестов)**
- Сборка фронтенда: **32/32 статических маршрута сгенерированы без ошибок**
