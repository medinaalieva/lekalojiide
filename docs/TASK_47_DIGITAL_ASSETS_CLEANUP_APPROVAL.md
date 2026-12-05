# TASK 47 — DIGITAL ASSETS CLEANUP APPROVAL LIST
## Список объектов «Пальто оверсайз „Чолпон“», требующих отдельного разрешения на удаление

**Статус:** НИЧЕГО НЕ УДАЛЕНО. Документ подготовлен для явного согласования владельцем проекта перед выполнением очистки.

---

## 1. Объекты, предложенные к безопасному удалению

| # | Тип объекта | ID в БД | Привязка | Текущее состояние | Связи и зависимости | Побочные эффекты удаления | Способ безопасного удаления |
|---:|---|---|---|---|---|---|---|
| 1 | `DigitalFile` | `2565c725-1da7-40ee-84f7-5c6787858de3` | Вариант `CHOLPON-42-164-170-A4` (`6a400ade...`) | `isActive: false`, `versionsCount: 0`, `currentVersionId: null` | Прямых FK из `OrderItem`/`PurchaseEntitlement` нет (они привязаны к `ProductVariant`, не к `DigitalFile`) | **Нет.** Уберёт мусорный счётчик в `/admin/products` | Удаление пустой записи `DigitalFile` (в транзакции после бэкапа) |
| 2 | `DigitalFile` | `ad090542-4900-4908-8931-441feb7db98e` | Вариант `CHOLPON-42-164-170-A4` (`6a400ade...`) | `isActive: false`, `versionsCount: 0`, `currentVersionId: null` | Прямых FK нет | **Нет.** | То же |
| 3 | `DigitalFile` | `6898bc33-b95c-4ff0-b0ff-c19fbe46fe8b` | Вариант `CHOLPON-42-164-170-A4` (`6a400ade...`) | `isActive: false`, `versionsCount: 0`, `currentVersionId: null` | Прямых FK нет | **Нет.** | То же |
| 4 | `ProductModel3D` | `e5ce8e80-28c9-4b01-b00d-8b7fb76caacd` | Товар «Чолпон» (`eea36d83...`), вариант `CHOLPON-44-170-176-A4` | `[ДЕМО-ОБРАЗЕЦ] Инженерный тест 3D-рендера`, `/models/palto-cholpon-sample.glb` (`992 B`, `isDemo: true`, `isPublished: true`) | Зависимостей в заказах, корзине и правах доступа нет | **Положительный эффект:** исчезнет инженерная пирамида во вкладке `3D-просмотр` на витрине и флаг `DEMO_3D` в `/admin/products` | Штатная кнопка удаления в `/admin/products/eea36d83-a7b8-4466-a855-699b7455aeae/files` (`DELETE /api/v1/admin/storage/models-3d/e5ce8e80-28c9-4b01-b00d-8b7fb76caacd`) |

---

## 2. Не затрагиваемые объекты (остаются в БД без изменений)

- Сам товар `eea36d83-a7b8-4466-a855-699b7455aeae` и все его 16 `ProductVariant`.
- Все 3 фотографии (`palto-oversayz-cholpon-cover.jpg`, `-detail.jpg`, `-tech.jpg`) и 3 записи `ProductTechnicalDrawing`.
- Существующие `OrderItem` и `PurchaseEntitlement` на варианте `6a400ade-75ce-4bd5-a738-7832b39bb161`.

---

## 3. Требуемое решение владельца

- [ ] Разрешить удаление 3 пустых `DigitalFile` (`2565c725...`, `ad090542...`, `6898bc33...`).
- [ ] Разрешить удаление демо-3D-записи `e5ce8e80-28c9-4b01-b00d-8b7fb76caacd` (и локального файла `frontend/public/models/palto-cholpon-sample.glb`).
- [ ] Подтвердить выбор архитектуры для комплекта `ALL` (`1400 KGS` за все 16 вариантов — миграция из `TASK_47_BUNDLE_ALL_TECHNICAL_SPEC.md`, либо временное отключение `hasBundleOption` до релиза).
