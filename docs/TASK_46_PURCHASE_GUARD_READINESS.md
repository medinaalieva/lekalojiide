# TASK 46 — PURCHASE GUARD READINESS MATRIX
## Точная матрица условий получения статуса `READY` для «Пальто оверсайз „Чолпон“»

**Реализация Purchase Guard:**
- Вариантный уровень: [src/utils/pattern-availability.ts](file:///Users/user/.gemini/antigravity/scratch/lekalojiide/src/utils/pattern-availability.ts) (`checkSingleVariantFile`, `checkPatternAvailability`)
- Уровень карточки товара: [src/utils/product-readiness.ts](file:///Users/user/.gemini/antigravity/scratch/lekalojiide/src/utils/product-readiness.ts) (`recalculateProductReadiness`)
- Административный срез: [src/modules/catalog/catalog.service.ts](file:///Users/user/.gemini/antigravity/scratch/lekalojiide/src/modules/catalog/catalog.service.ts) (`getProductsForAdmin`)

> Требования Purchase Guard в рамках TASK 46 **не ослаблялись и не изменялись**.

---

## 1. Обязательные условия для получения `isAvailable: true` на каждом из 16 вариантов

Каждый из 16 вариантов (8 `A4` + 8 `PLOTTER_900`) допускается к покупке только при одновременном выполнении **всех 8 условий**:

| # | Условие Purchase Guard | Текущее состояние «Чолпон» | Причина блокировки при невыполнении |
|---:|---|---|---|
| 1 | Товар опубликован (`product.isActive === true`) и вариант активен (`variant.isActive === true`) | ✅ Выполнено (16/16 активны) | `UNPUBLISHED` |
| 2 | У варианта есть активный `DigitalFile` (`isActive !== false`, `fileType === "PATTERN"`) | ❌ 0 из 16 | `NO_DIGITAL_FILE` |
| 3 | У `DigitalFile` есть актуальная `FileVersion` (`currentVersion` или макс. `versionNumber`) | ❌ 0 из 16 | `NO_CURRENT_VERSION` |
| 4 | `mimeType === "application/pdf"` и непустой `s3Key` | ❌ 0 из 16 | `INVALID_MIME_TYPE` / `INVALID_STORAGE_KEY` |
| 5 | `fileSizeBytes >= 1024 B` (минимум 1 КБ) и отсутствие демо-маркеров (`demo`, `stub`, `dummy`, `fake`, `заглушка`, `демо`, `фиктивн`, `образец`) в имени файла, `s3Key` и `changelog` | ❌ 0 из 16 | `DEMO_OR_TEST_STUB` |
| 6 | Файл прошёл структурную проверку ISO 32000-1 и проверку соответствия формату слота (`A4` vs `PLOTTER_900`, без `/Encrypt`) | ❌ Не загружены | Отклоняется на этапе загрузки (`400 Bad Request`) |
| 7 | Версия верифицирована конструктором (`isVerified !== false`) после физической проверки 1:1 и макета | ❌ 0 из 16 | `UNVERIFIED_PATTERN_FILE` |
| 8 | Файл и версия не в статусе черновика (`status !== "DRAFT"`) | ❌ 0 из 16 | `DRAFT_PATTERN_FILE` |

---

## 2. Дополнительные коммерческие критерии полной готовности карточки «Чолпон»

Для того чтобы карточка считалась **полностью готовой к коммерческой продаже (без предупреждений в `/admin/products`)**, кроме разблокировки всех 16 вариантов требуются:

| Критерий | Текущее состояние | Целевое состояние |
|---|---|---|
| **100% вариантов `A4` готовы** | ❌ `0 / 8` (`MISSING_A4`) | ✅ `8 / 8` верифицированы |
| **100% вариантов `PLOTTER_900` готовы** | ❌ `0 / 8` (`MISSING_PLOTTER`) | ✅ `8 / 8` верифицированы |
| **Активная PDF-инструкция по пошиву** | ❌ `0` (`MISSING_INSTRUCTIONS`) | ✅ `1` активная PDF-инструкция |
| **Отсутствие тестовых заглушек** | ✅ Нет заглушек (но есть 3 пустые оболочки) | ✅ 3 пустые оболочки очищены |
| **Отсутствие демо-3D-примитива** | ❌ Прикреплён `palto-cholpon-sample.glb` (`DEMO_3D`) | ✅ Демо-3D удалён (или заменён реальным CLO3D `.glb`) |
| **Статус товара `readinessStatus`** | ❌ `NO_FILES` | ✅ `PUBLISHED` (`16/16`) |
| **Физическая проверка (вне софта)** | ❌ Не подтверждена | ✅ Контрольная печать 1:1 (`100×100 мм ± 1 мм`) + отшив макета подтверждены конструктором |
| **Решение по комплекту `ALL` (`1400 KGS`)** | ⚠️ `bundlePrice = 1400`, но `0` вариантов `ALL` | ✅ Либо добавлены и укомплектованы варианты `ALL`, либо `hasBundleOption = false` |

---

## 3. Итоговый вывод по готовности «Чолпон»

- **Техническая готовность платформы (карточка, 16 вариантов, загрузчик, PDF-валидатор, Purchase Guard):** **100% ГОТОВО**.
- **Контентная готовность товара к получению `READY`:** **ОЖИДАЕТ РЕАЛЬНЫЕ ФАЙЛЫ** (16 проверенных PDF + 1 инструкция + удаление демо-3D). После загрузки и ручной верификации конструктором Purchase Guard автоматически переведёт товар в `READY (16/16)` и разблокирует кнопку «Добавить в корзину».
