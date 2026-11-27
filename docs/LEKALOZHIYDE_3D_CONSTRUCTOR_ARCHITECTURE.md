# LEKALOZHIYDE — 3D CONSTRUCTOR & CLOTH SIMULATION ARCHITECTURE
## TECHNICAL ARCHITECTURE OF WEB-BASED 3D DRAPING & CAD BRIDGE

**Author:** Адилет (`admin@lekalojiide.com`)  
**Project:** LEKALOZHIYDE  
**Branch:** `adilet/site-design`  
**Date:** 2026-11-27  

---

## 1. 3D Architectural Stack

```mermaid
graph TD
    A["2D Pattern Geometries (mm)"] --> B["Triangulation Engine (CDT / Earcut)"]
    B --> C["Pre-Draping Spatial Placement"]
    D["Seam Network (Pairs & Ranges)"] --> E["Constraint Generation"]
    F["Fabric Material Library (GSM, Stretch, Bend)"] --> E
    G["Parametric 3D Avatar (Morphs & Colliders)"] --> H["Collision Pipeline"]
    
    C --> I["PBD Physics Loop (Verlet / WebGL)"]
    E --> I
    H --> I
    
    I --> J["Tension / Strain Analysis Heatmap"]
    I --> K["Khronos glTF / GLB 2.0 Exporter"]
    K --> L["R2 Storage Vault (ProductModel3D)"]
    L --> M["Storefront GarmentModelViewer"]
```

### 1.1. Триангуляция 2D-лекал в 3D-сетку
- Каждый замкнутый контур `PatternPiece` триангулируется с помощью адаптивной триангуляции Делоне с ограничениями (CDT).
- Внутренние линии (вытачки, разрезы) учитываются как фиксированные рёбра.
- Плотность сетки: средняя длина ребра $15\,\text{mm}$ (обеспечивает баланс между точностью драпировки и производительностью в браузере 60 FPS).
- UV-координаты вершин вычисляются автоматически по 2D-координатам в миллиметрах с нормализацией.

### 1.2. Пространственное позиционирование вокруг аватара (Pre-Draping)
Перед включением физики детали позиционируются в 3D относительно центра масс аватара:
- `FRONT_BODICE`, `FRONT_SKIRT`: передняя плоскость ($Z = +140\,\text{mm}$), с лёгким изгибом по цилиндру груди;
- `BACK_BODICE`, `BACK_SKIRT`: задняя плоскость ($Z = -140\,\text{mm}$);
- `SLEEVE_LEFT`, `SLEEVE_RIGHT`: оборачивание вокруг цилиндров рук с радиусом $60\,\text{mm}$;
- `COLLAR`: цилиндрическое оборачивание вокруг шеи;
- `WAISTBAND`: кольцевое оборачивание по уровню талии ($Y = 1050\,\text{mm}$).

### 1.3. Физический движок драпировки ткани (Position-Based Dynamics)
Движок симуляции реализован на WebGL / TypeScript:
- **Интегрирование:** Метод Верле с субшагами $\Delta t = \frac{1}{60 \cdot N_{sub}}$:
  $$\vec{x}_{new} = \vec{x} + (1 - c_{damp}) \cdot (\vec{x} - \vec{x}_{prev}) + \vec{a} \cdot \Delta t^2$$
- **Связи расстояния (Distance Constraints):** сохранение длины ребер треугольников с учётом анизотропной растяжимости ткани (warp / weft stretch factor).
- **Связи изгиба (Bending Constraints):** сопротивление изгибу между смежными треугольниками через угол между нормалями.
- **Стягивание швов (Seam Springs):** пары сшиваемых вершин притягиваются с силой, пропорциональной расстоянию, пока не достигнут контакта ($< 1\,\text{mm}$). После сшивания вершины объединяются или фиксируются твёрдой связью.
- **Коллизии с телом (Avatar Collision):** аватар аппроксимируется набором ограничивающих капсул и сфер (Swept Sphere Volumes) или точной SDF (Signed Distance Field) сеткой тела.

### 1.4. Проверка посадки (Fit Analysis & Heatmap)
Вьюер поддерживает режим цветовой карты напряжений:
- Зелёный ($0.98 \le \lambda \le 1.05$): комфортная посадка, естественное натяжение;
- Жёлтый/Оранжевый ($1.05 < \lambda \le 1.15$): плотное облегание;
- Красный ($\lambda > 1.15$): чрезмерное натяжение (риск разрыва шва или дискомфорта);
- Синий ($\lambda < 0.95$): избыточный припуск, провисание ткани.

### 1.5. Экспорт в GLB 2.0
После стабилизации симуляции сетка ткани фиксируется:
- Вычисляются плавные аналитические нормали;
- Генерируются бинарные буферы `POSITION`, `NORMAL`, `TEXCOORD_0`, `INDICES`;
- Формируется PBR-материал (`metallicFactor: 0.05`, `roughnessFactor: 0.75` для шерсти/хлопка);
- Добавляется заголовок `generator: "LEKALOZHIYDE-CAD-3D-v2.0"`;
- Файл сериализуется в бинарный Khronos GLB 2.0 и отправляется в бакет Cloudflare R2.
