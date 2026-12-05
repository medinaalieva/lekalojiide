# TASK 61 — Local Test Data Inventory (Read-Only)

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**База данных:** локальная PostgreSQL `16.15` (`localhost:5432`, база `lekalo_zhiide`)  
**Политика:** строго READ-ONLY инвентаризация — ни одна существующая запись не удалена.

---

## 1. Сводка

- Всего записей в `Product`: **19**
  - Реальных коммерческих товаров: **1** (`eea36d83-a7b8-4466-a855-699b7455aeae` — «Пальто оверсайз «Чолпон» (Лимитированная серия)»)
  - Тестовых E2E-товаров: **18**

---

## 2. Полный реестр всех 18 тестовых E2E-товаров

| # | Product ID | Slug | Источник создания | Тестовый признак | `isActive` | OrderItems | Публичный каталог (после TASK 61) | Риск в Production |
|---:|---|---|---|---|---|---:|---|---|
| 1 | `56090931-a30c-44d4-a4ef-4c7d18534268` | `test-coat-e2e-1795777147000` | `tests/stage-8-5-2-app-r2-e2e.test.ts` | `test-coat-e2e-*` / `test-cat-e2e-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 2 | `8b95cf94-4b1c-41c1-9ff5-456ccfaf6964` | `fp-dress-1795779814222` | `tests/stage-10-1-freedom-pay-sandbox-e2e.test.ts` | `fp-dress-*` / `fp-cat-*` | `true` | `1` | **Скрыт** (404 по URL) | Заблокирован |
| 3 | `d3529913-488a-4ac1-83d9-f7f680c3c376` | `stage26-skirt-1796119460461` | `tests/stage-26-final-acceptance-e2e.test.ts` | `stage26-skirt-*` / `stage26-cat-*` | `true` | `1` | **Скрыт** (404 по URL) | Заблокирован |
| 4 | `367f8c98-bab5-4c70-9c15-9b3e89b21372` | `task51-coat-1796386590992` | `tests/task-51-purchase-guard.test.ts` | `task51-coat-*` / `task51-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 5 | `c7e1d17a-c386-4952-b752-5708ab2f904e` | `task51-coat-1796386603438` | `tests/task-51-purchase-guard.test.ts` | `task51-coat-*` / `task51-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 6 | `28284e77-5b74-4a2c-b75b-a328db4dc997` | `task51-coat-1796386656062` | `tests/task-51-purchase-guard.test.ts` | `task51-coat-*` / `task51-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 7 | `80cc1962-64e5-424a-86d6-a451dcd850f5` | `task51-coat-1796387491190` | `tests/task-51-purchase-guard.test.ts` | `task51-coat-*` / `task51-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 8 | `22c4c703-3210-4813-b844-66eef7fabf1b` | `t54-coat-1796388040014` | `tests/task-54-freedompay-hardening.test.ts` | `t54-coat-*` / `t54-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 9 | `1df722ef-2fd1-4cac-84a4-e20314e06ff5` | `t54-coat-1796388067712` | `tests/task-54-freedompay-hardening.test.ts` | `t54-coat-*` / `t54-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 10 | `4d141340-4064-4941-b09a-b9b9ae69bfc9` | `task51-coat-1796388070616` | `tests/task-51-purchase-guard.test.ts` | `task51-coat-*` / `task51-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 11 | `c50bbe7f-7cff-4806-a6eb-fd3cab7f1850` | `task51-coat-1796388513003` | `tests/task-51-purchase-guard.test.ts` | `task51-coat-*` / `task51-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 12 | `6727e409-859b-4248-8b6d-d7173c0ee889` | `t54-coat-1796389139792` | `tests/task-54-freedompay-hardening.test.ts` | `t54-coat-*` / `t54-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 13 | `eca222ff-223c-42e2-8b0a-b443139af3dd` | `task51-coat-1796389143166` | `tests/task-51-purchase-guard.test.ts` | `task51-coat-*` / `task51-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 14 | `346be48a-347f-4517-bace-f9924fa43fe3` | `t54-coat-1796389470408` | `tests/task-54-freedompay-hardening.test.ts` | `t54-coat-*` / `t54-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 15 | `b57b1d62-1d0a-45e3-89af-cb12d2f04284` | `task51-coat-1796389472319` | `tests/task-51-purchase-guard.test.ts` | `task51-coat-*` / `task51-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 16 | `8cf7b8c7-ec15-4e90-8724-4b46fde19eca` | `task51-coat-1796389978488` | `tests/task-51-purchase-guard.test.ts` | `task51-coat-*` / `task51-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 17 | `4c0745ff-3c59-4681-8928-af7e962482f8` | `t54-coat-1796389984241` | `tests/task-54-freedompay-hardening.test.ts` | `t54-coat-*` / `t54-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |
| 18 | `419f7bd0-baec-4a37-b317-9ec9b46b77e9` | `t54-coat-1796390258666` | `tests/task-54-freedompay-hardening.test.ts` | `t54-coat-*` / `t54-cat-*` | `true` | `0` | **Скрыт** (404 по URL) | Заблокирован |

### Почему накопились 15 записей `task51-coat-*` и `t54-coat-*`
В блоках `finally` файлов `tests/task-51-purchase-guard.test.ts` и `tests/task-54-freedompay-hardening.test.ts` вызывалось `prisma.product.delete(...).catch(() => {})` без предварительного обнуления циклического внешнего ключа `DigitalFile.currentVersionId -> FileVersion`. Ошибка FK тихо глоталась `.catch(() => {})`, из-за чего каждый запуск оставлял 16-вариантный тестовый товар в локальной БД. В TASK 61 эта утечка полностью устранена.
