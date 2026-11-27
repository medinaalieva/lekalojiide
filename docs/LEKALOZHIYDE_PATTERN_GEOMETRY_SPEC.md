# LEKALOZHIYDE — 2D PATTERN GEOMETRY SPECIFICATION
## MATHEMATICAL KERNEL & PATTERN OBJECT MODEL

**Author:** Адилет (`admin@lekalojiide.com`)  
**Project:** LEKALOZHIYDE  
**Date:** 2026-11-27  

---

## 1. Metric Coordinate System

- **Базовая единица измерения:** Миллиметр ($\text{mm}$).
- **Ось X:** горизонталь (вправо $+X$, ширина детали).
- **Ось Y:** вертикаль (вверх $+Y$, длина детали / рост).
- **Точность:** $10^{-4}\,\text{mm}$ (float64 при расчётах, округление до $0.01\,\text{mm}$ при экспорте).

## 2. Geometric Primitives

### 2.1. Point Definition
```typescript
interface PatternPoint {
  id: string;
  x: number; // mm
  y: number; // mm
  type: "CORNER" | "SMOOTH" | "CONTROL";
}
```

### 2.2. Segment Definition
```typescript
interface PatternSegment {
  id: string;
  type: "LINE" | "BEZIER_CUBIC" | "ARC";
  p1Id: string;
  p2Id: string;
  // Для кубической кривой Безье
  cp1?: { x: number; y: number };
  cp2?: { x: number; y: number };
  // Для дуги
  arcRadius?: number;
  arcCenter?: { x: number; y: number };
  arcClockwise?: boolean;
}
```

### 2.3. Seam Allowance (Эквидистантный припуск)
Эквидистанта строится по нормалям к каждому сегменту:
$$\vec{n}(t) = \left( -\frac{y'(t)}{\|\vec{r}'(t)\|}, \frac{x'(t)}{\|\vec{r}'(t)\|} \right)$$
Контур припуска отступает на расстояние $w$:
$$\vec{r}_{seam}(t) = \vec{r}(t) + w \cdot \vec{n}(t)$$
На стыках двух сегментов применяется:
- `MITER`: пересечение касательных (для углов $> 60^\circ$);
- `BEVEL`: фаска (для острых углов $< 60^\circ$);
- `SQUARE`: перпендикулярный подрез по линии шва (для низа рукавов и подгибки полочки).

## 3. Structural Pattern Entities

1. **`PatternDart` (Вытачка):**
   - Вершина (Apex) $P_0$;
   - Левая сторона $P_0 \to P_1$;
   - Правая сторона $P_0 \to P_2$;
   - Раствор вытачки (угол $\theta$ или длина хорды $d$ в мм);
   - Линия сгиба (биссектриса угла);
   - Корректировка среза (оформление «домика» вытачки в припуске).

2. **`PatternNotch` (Надсечка):**
   - Расположение: точка на контуре $P$ и параметр $t \in [0, 1]$ сегмента;
   - Направление: внутрь детали по нормали $\vec{n}$;
   - Длина: стандартно $5\,\text{mm}$;
   - Тип: одинарная (передний шов, вершина оката), двойная (локтевой перекат, швы спинки), T-образная (контрольная совместная точка).

3. **`GrainLine` (Долевая нить):**
   - Отрезок $(x_1, y_1) \to (x_2, y_2)$ со стрелкой направления;
   - Задаёт угол раскроя относительно кромки полотна ткани (по умолчанию $90^\circ$ к линии низа).

4. **`InternalLine` (Внутренние линии):**
   - Линии совмещения карманов, отделочных строчек, кокеток, линий талии и сгиба лацкана.
