# TASK 46 — DIGITAL ASSETS AUDIT
## Аудит 3 пустых оболочек `DigitalFile` и демо-3D-файла у «Пальто оверсайз „Чолпон“»

**Статус:** read-only аудит. Ни одна запись не удалялась и не изменялась.

---

## 1. Аудит 3 пустых оболочек `DigitalFile` (`versionsCount: 0`)

Все 3 записи привязаны к одному варианту: **`CHOLPON-42-164-170-A4`** (`variantId: 6a400ade-75ce-4bd5-a738-7832b39bb161`).

| # | `DigitalFile.id` | `variantId` | `fileType` | `isActive` | `currentVersionId` | Версий (`versions`) | Создан |
|---:|---|---|---|---|---|---:|---|
| 1 | `2565c725-1da7-40ee-84f7-5c6787858de3` | `6a400ade-75ce-4bd5-a738-7832b39bb161` | `PATTERN` | `false` | `null` | `0` | `2026-11-27T09:04:11Z` |
| 2 | `ad090542-4900-4908-8931-441feb7db98e` | `6a400ade-75ce-4bd5-a738-7832b39bb161` | `PATTERN` | `false` | `null` | `0` | `2026-11-27T09:11:34Z` |
| 3 | `6898bc33-b95c-4ff0-b0ff-c19fbe46fe8b` | `6a400ade-75ce-4bd5-a738-7832b39bb161` | `PATTERN` | `false` | `null` | `0` | `2026-11-28T14:05:58Z` |

### Анализ использования и зависимостей:
- **Происхождение:** пустые контейнеры, оставшиеся после тестовых загрузок и последующего удаления версий в ходе ранней отладки.
- **Где используются:** нигде на витрине (`isActive: false`, `versions: []`). Purchase Guard их игнорирует (ищет `isActive !== false`), но они засоряют счётчик `digitalFilesCount: 3` в административной панели.
- **Зависимости:** у родительского `ProductVariant` (`6a400ade...`) есть `orderItems: 1` и `purchaseEntitlements: 1`, но `OrderItem` и `PurchaseEntitlement` ссылаются на `ProductVariant`, а не на эти неактивные `DigitalFile` без версий.
- **Безопасность удаления:** **ДА, безопасно удалить** все 3 пустые оболочки (после разрешения владельца). На карточку товара, существующие заказы и Purchase Guard удаление не повлияет; новая загрузка реального PDF для `CHOLPON-42-164-170-A4` создаст чистую активную запись `DigitalFile` с `versionNumber: 1`.

---

## 2. Аудит демо-3D-модели `palto-cholpon-sample.glb`

- **`ProductModel3D.id`:** `e5ce8e80-28c9-4b01-b00d-8b7fb76caacd`
- **`productId`:** `eea36d83-a7b8-4466-a855-699b7455aeae`
- **`variantId`:** `da3a65c7-754d-485e-8751-965a6036e9d9` (`CHOLPON-44-170-176-A4`)
- **`title`:** `[ДЕМО-ОБРАЗЕЦ] Инженерный тест 3D-рендера`
- **`modelUrl`:** `/models/palto-cholpon-sample.glb` (файл на диске `frontend/public/models/palto-cholpon-sample.glb`, размер **`992 B`**, примитив пирамиды)
- **`isPublished`:** `true` | **`isDemo`:** `true`

### Анализ использования и зависимостей:
- **Где используется:** отображается публично во вкладке **`3D-просмотр`** на странице `/catalog/palto-oversayz-cholpon` (что создаёт впечатление незавершённой разработки для покупателя) и вызывает предупреждение `DEMO_3D` в `/admin/products`.
- **Зависимости:** на `ProductModel3D` нет внешних ключей из заказов, корзины или прав доступа (`PurchaseEntitlement`).
- **Как правильно убрать (после разрешения владельца):**
  - Через штатный UI админки `/admin/products/eea36d83-a7b8-4466-a855-699b7455aeae/files` (вкладка 3D-моделей) нажать «Удалить» (`DELETE /api/v1/admin/storage/models-3d/e5ce8e80-28c9-4b01-b00d-8b7fb76caacd`), либо снять с публикации (`PATCH ... { isPublished: false }`).
- **Влияние на карточку и Purchase Guard:**
  - Вкладка `3D-просмотр` автоматически скроется на витрине (`has3DModel` станет `false`), карточка станет выглядеть чисто и коммерчески.
  - Флаг `DEMO_3D` исчезнет из `/admin/products`.
  - **Нулевое негативное влияние** на галерею, техрисунки, варианты и Purchase Guard.
