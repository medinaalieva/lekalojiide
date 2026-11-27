# LEKALOZHIYDE — SEAM TOPOLOGY & SIMULATION SPECIFICATION
## SEWING NETWORK, FABRIC PHYSICS AND FIT VERIFICATION

**Author:** Адилет (`admin@lekalojiide.com`)  
**Project:** LEKALOZHIYDE  
**Date:** 2026-11-27  

---

## 1. Seam Network Architecture

Каждое швейное соединение `SeamConnection` связывает два граничных участка выкроек:
```typescript
interface SeamConnection {
  id: string;
  projectId: string;
  name: string; // "Боковой шов", "Плечевой шов", "Втачивание рукава"
  pieceAId: string;
  segmentAId: string;
  rangeA: [number, number]; // [0.0, 1.0]
  pieceBId: string;
  segmentBId: string;
  rangeB: [number, number]; // [0.0, 1.0]
  direction: "SAME" | "REVERSED";
  seamType: "STANDARD" | "FRENCH" | "OVERLOCK" | "FLATLOCK" | "PIPING";
  easeToleranceMm: number; // Допустимая посадка (по умолчанию 10 мм)
}
```

### Проверка совместимости длин швов (Seam Length Audit):
1. Вычисляется аналитическая длина дуги первого участка $L_A = \int_{t_0}^{t_1} \|\vec{r}_A'(t)\| \, dt$.
2. Вычисляется длина второго участка $L_B = \int_{t_0}^{t_1} \|\vec{r}_B'(t)\| \, dt$.
3. Разность $\Delta L = |L_A - L_B|$.
4. Процент посадки: $\eta = \frac{\Delta L}{\min(L_A, L_B)} \times 100\%$.
   - $\eta \le 3\%$: Швы полностью согласованы (PASS);
   - $3\% < \eta \le 6\%$: Конструктивная посадка оката/полочки (WARNING, требует надсечек припосаживания);
   - $\eta > 6\%$: Ошибка сопряжения швов (BLOCKING ERROR, блокирует производственное утверждение).

---

## 2. Параметры физики ткани (Fabric Material Model)

| Параметр | Единица измерения | Физический смысл | Значение для Пальто Чолпон (Шерсть) | Значение для Платья (Шёлк/Вискоза) |
| :--- | :---: | :--- | :---: | :---: |
| **GSM (Плотность)** | $\text{g/m}^2$ | Масса квадратного метра | $450\,\text{g/m}^2$ | $130\,\text{g/m}^2$ |
| **Толщина** | $\text{mm}$ | Физическая толщина слоя | $2.2\,\text{mm}$ | $0.4\,\text{mm}$ |
| **Warp Stretch** | $N/\text{m}$ | Жесткость на растяжение по долевой | $1200\,N/\text{m}$ | $350\,N/\text{m}$ |
| **Weft Stretch** | $N/\text{m}$ | Жесткость на растяжение по утку | $850\,N/\text{m}$ | $280\,N/\text{m}$ |
| **Bending Rigidity** | $\mu N \cdot \text{m}$ | Жесткость на изгиб (драпируемость) | $45.0\,\mu N \cdot \text{m}$ | $3.5\,\mu N \cdot \text{m}$ |
| **Shear Stiffness** | $N/\text{m}$ | Сопротивление сдвигу волокон | $320\,N/\text{m}$ | $60\,N/\text{m}$ |
| **Friction (Трение)** | коэффициент | Трение ткань-тело и ткань-ткань | $0.65$ | $0.35$ |

---

## 3. Режимы симуляции и проверка посадки

1. **Pre-Drape (Раскладка деталей в пространстве):** Детали ориентируются вокруг манекена с зазором $30\,\text{mm}$.
2. **Sewing Phase (Стягивание швов):** Швейные пружины плавно стягивают края (2-3 секунды).
3. **Gravity & Settle (Осаживание под силой тяжести):** Ткань драпируется с учётом массы и изгибной жесткости до достижения кинетического затухания ($E_{kin} < \epsilon$).
4. **Strain / Tension Map (Анализ посадки):**
   - Расчёт локального коэффициента деформации $\lambda = \frac{L_{deformed}}{L_{rest}}$ для каждого ребра сетки;
   - Цветовая шкала:
     - Зелёный ($\lambda \approx 1.0$): комфорт;
     - Жёлтый ($\lambda \approx 1.08$): плотное прилегание;
     - Красный ($\lambda > 1.15$): сдавливание/перетяжка;
     - Синий ($\lambda < 0.95$): избыточные фалды/провисание.
