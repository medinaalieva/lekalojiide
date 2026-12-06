# TASK 80 — Digital Delivery Acceptance Report (Scenarios A–J)

**Тестовый набор:** `tests/task-80-pdf-intake-and-delivery.test.ts` + `tests/task-76-digital-delivery-e2e.test.ts` + `tests/bundle-all-e2e.test.ts`  
**Режим:** Локальная тестовая БД и mock-шлюз (реальные платежи не выполнялись; `0` утечек в БД, `DB_PRODUCTS_AFTER=19`).  
**Итоговый статус:** **10/10 сценариев (A–J) PASS**

---

## Матрица приёмки сценариев A–J

| Сценарий | Описание | Статус заказа | Статус оплаты | Доступ к PDF / Entitlements | Результат |
|---|---|---|---|---|---|
| **A** | Клиент оформляет заказ (с `acceptedLegalTerms: true`) | `PENDING` | — | `0` прав (`getLibrary` пустой) | **PASS** |
| **B** | Клиент не оплатил заказ | `PENDING` | `PENDING` | `0` прав, скачивание невозможно | **PASS** |
| **C** | Платёж отклонён (`FAILED` webhook) | `PENDING` | `FAILED` | `0` прав (повторной/ложной выдачи нет) | **PASS** |
| **D** | Подписанный `SUCCEEDED` webhook пришёл дважды | `PAID` | `SUCCEEDED` | Идемпотентно: ровно `1` право (Single) или `16` (Bundle ALL), `0` дублей | **PASS** |
| **E** | Платёж подтверждён | `PAID` | `SUCCEEDED` | Атомарно создано `ACTIVE` право (`PurchaseEntitlement`) | **PASS** |
| **F** | Клиент открывает личный кабинет (`/cabinet/library`) | `PAID` | `SUCCEEDED` | Видит купленную выкройку с метаданными, версией и статусом `ACTIVE` | **PASS** |
| **G** | Клиент скачивает купленный PDF | `PAID` | `SUCCEEDED` | Валидный presigned URL (`TTL 60..900s`), `Cache-Control: private, no-store, max-age=0`, `downloadCount` увеличивается, `0` утечек секретов | **PASS** |
| **H** | Второй клиент пытается скачать чужой PDF | — | — | `403 FORBIDDEN` (`Доступ к чужой выкройке запрещен`) | **PASS** |
| **I** | Ссылка на скачивание истекла / право `EXPIRED` | `PAID` | `SUCCEEDED` | `verifyPresignedUrl` → `EXPIRED`; `EXPIRED` entitlement → `403 ENTITLEMENT_EXPIRED` | **PASS** |
| **J** | Storage временно недоступен | `PAID` | `SUCCEEDED` | Чистая ошибка `500 R2_PRESIGNED_URL_ERROR` без падения БД и без утечки ключей/стека | **PASS** |

---

## Дополнительная проверка (Commercial UX & Payment Description)

- Исправлена клиентская строка описания платежа в `src/modules/payments/gateways/freedom-pay.gateway.ts`: `Оплата выкроек LEKALO ZHIIDE (Заказ ...)` вместо устаревшего `LEKALOZHIYDE`.
- Browser QA (`1440×900` и `390×844`) подтвердил корректный клиентский путь (`/` → `/catalog` → `/catalog/palto-oversayz-cholpon` → `/cart` → `/checkout` → `/privacy`): `0` сломанных изображений, `0` console errors, `0` HTTP 400/5xx, `0px` горизонтального скролла, исправлена вёрстка `<h1>` на `/privacy` при `390×844`.
- Host-verified screenshot: `/Users/user/.gemini/antigravity/brain/1fd77f7b-ad5f-4ee8-b4f0-9fcaeea2a10a/browser_evidence/bdcf52b1-83b0-4c0a-8fe0-6abb37c2b043/final_step_12.png`.
