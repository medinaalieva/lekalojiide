# TASK 68 — Commercial Launch Readiness Checklist & Final Matrix

**Проект:** LEKALO ZHIIDE  
**Дата аудита:** 2026-12-05  
**Ветка:** `adilet/site-design`  
**Статус TASK 68:** **PASS WITH WARNINGS**  
**Готовность к коммерческому запуску:** **BLOCKED (НЕ ГОТОВ К ОТКРЫТИЮ ПРОДАЖ)**

---

## 1. Проверка коммерческой логики и клиентских сценариев (Этапы 3–4)

| # | Клиентский сценарий / Логика | Desktop (`1440×900`) & Mobile (`390×844`) | Backend / E2E подтверждение | Статус |
|---:|---|---|---|---|
| 1 | Гость открывает каталог (`/`, `/catalog`) | Проверено в TASK 61 Browser QA: `0` console errors, `0` API 4xx/5xx, `0px` overflow, ровно `1` реальный товар («Чолпон») | `catalog-e2e.test.ts`, `task-61-ux-isolation-safety.test.ts` | **PASS** |
| 2 | Клиент открывает карточку товара (`/catalog/palto-oversayz-cholpon`) | Проверено в TASK 61 Browser QA: фото, описание, цена `550 KGS` / `1 400 KGS` Bundle ALL, честный баннер Purchase Guard | `catalog.service.ts`, `task-61` #6 | **PASS** |
| 3 | Клиент выбирает вариант (размер/рост/формат или Bundle ALL) | Проверено в TASK 61 Browser QA: все селекторы читаемы, кнопка покупки честно заблокирована пока `0/17` PDF | `task-51-purchase-guard.test.ts` (8/8) | **PASS** |
| 4 | Клиент добавляет товар в корзину (`/cart`) | Гостевая пустая корзина проверена в Browser QA; добавление на «Чолпон» заблокировано Purchase Guard до загрузки 17 PDF | `cart-orders-e2e.test.ts` (15/15), `bundle-all-e2e.test.ts` (11/11) | **PASS (логика)** / **BLOCKED (контент Чолпон)** |
| 5 | Клиент оформляет заказ (`/checkout`) | UI рендерится; **отсутствует блок согласия с `/terms`, `/privacy`, `/returns` перед оплатой** | `orders.service.ts` + Purchase Guard re-check | **FAIL (legal UX на `/checkout`)** |
| 6 | Клиент переходит к оплате | Боевой платёжный шлюз (FreedomPay / Optima Bank) не подключён; `MockPaymentGateway` заблокирован в prod | `task-54` (12/12), `task-66` (12/12 сценариев) | **BLOCKED (боевой эквайринг)** |
| 7 | Клиент получает подтверждение заказа и email | `ResendMailService` fail-closed в prod, но боевой `RESEND_API_KEY` и домен отправителя не верифицированы | `src/modules/auth/mail.service.ts` | **NOT VERIFIED (Production Email)** |
| 8 | Клиент открывает и скачивает цифровой товар (`/cabinet`, `/cabinet/library`, `/cabinet/downloads`) | UI кабинета проверен в Browser QA (`0px` overflow, `0` ошибок); R2 presigned URL (`TTL 600s`, `private, no-store`) + IDOR 403 подтверждены в E2E | `cabinet-e2e.test.ts` (16/16), `task-58` (2/2) | **PASS (код)** / **NOT VERIFIED (Prod R2)** |

---

## 2. Итоговая матрица коммерческого запуска (Этап 6)

| Область | Пункт проверки | Статус | Кто предоставляет недостающие данные / действие |
|---|---|---|---|
| **Юридика** | Реквизиты продавца на `/contacts` (ИП/ОсОО, ИНН, ОКПО, банк, юр. адрес, телефон) | **FAIL** | Владелец проекта |
| **Юридика** | Убрать внутреннюю заметку разработчика в `/terms`, добавить «Условия оплаты» и реквизиты | **FAIL** | Юрист + Владелец проекта |
| **Юридика** | Убрать `` `DownloadLog` `` / `` `PurchaseEntitlement` `` и указать оператора ПДн + email поддержки в `/privacy`, `/returns` | **FAIL** | Юрист + Владелец проекта |
| **Юридика / UX** | Добавить ссылки на `/terms`, `/privacy`, `/returns` и согласие покупателя на `/checkout` | **FAIL** | Владелец проекта + Разработчик |
| **Контент** | Загрузить 17 реальных PDF «Чолпон» (8 A4 + 8 PLOTTER_900 + 1 инструкция) | **BLOCKED** | Конструктор + Администратор |
| **Контент** | Физическая проверка масштаба `100±1 мм` (16 файлов + фото с линейкой) | **NOT VERIFIED** | Конструктор |
| **Контент** | Снять с публикации / удалить демо 3D-модель `[ДЕМО-ОБРАЗЕЦ]` на «Чолпон» | **FAIL** | Администратор |
| **Контент** | Очистка тестового каталога в Production | **NOT VERIFIED** | Администратор |
| **Инфраструктура** | Production PostgreSQL read-only сверка + backup/PITR/restore drill (TASK 64) | **BLOCKED** | Владелец проекта / DBA |
| **Инфраструктура** | Production Cloudflare R2 бакеты (без `-dev`), API Token и CDN URL (TASK 65) | **BLOCKED** | Владелец проекта / DevOps |
| **Платежи** | Боевые credentials FreedomPay ИЛИ официальная API-документация + интеграция Optima Bank (TASK 66) | **BLOCKED** | Владелец проекта + Банк |
| **Уведомления** | Production `RESEND_API_KEY` и верифицированный домен отправителя (`MAIL_FROM`) | **NOT VERIFIED** | Владелец проекта / DevOps |
| **Безопасность / Код** | Purchase Guard, Bundle ALL, CORS, fail-closed storage/payments, test-data isolation, Desktop/Mobile UX | **PASS** | — |
