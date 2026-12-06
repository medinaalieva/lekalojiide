# TASK 73 — Checkout Legal Consent & Legal Pages Hygiene Implementation

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**Ветка:** `adilet/site-design` | **HEAD:** `7fe74929c6f377826b48c3444cfab42261dc2960` *(все изменения оставлены незакоммиченными)*

---

## 1. Изменённые и созданные файлы

- **Создан:** `frontend/src/config/legal.ts` — единый конфиг бренда (`LEKALO ZHIIDE`), контактов поддержки и реквизитов продавца с честным статусом `«Реквизиты уточняются до коммерческого запуска»` (`isVerifiedForLaunch: false`, без фиктивных ИНН/телефонов/адресов).
- **Обновлены 5 правовых страниц:**
  - `frontend/src/app/terms/page.tsx` — удалена внутренняя жёлтая заметка разработчика, унифицирован бренд `LEKALO ZHIIDE`, добавлены ссылки на `/privacy`, `/returns`, `/contacts`.
  - `frontend/src/app/privacy/page.tsx` — удалено техническое имя таблицы `` `DownloadLog` ``, унифицирован бренд `LEKALO ZHIIDE`, подключён `LEGAL_CONFIG`.
  - `frontend/src/app/delivery/page.tsx` — унифицирован бренд `LEKALO ZHIIDE`, подключён `LEGAL_CONFIG`.
  - `frontend/src/app/returns/page.tsx` — удалено техническое имя модели `` `PurchaseEntitlement` ``, унифицирован бренд `LEKALO ZHIIDE`, подключён `LEGAL_CONFIG`.
  - `frontend/src/app/contacts/page.tsx` — удалён жёлтый плейсхолдер разработчика (`"Заполняется владельцем..."`), выведены структурированные поля из `LEGAL_CONFIG` со статусом `«Реквизиты уточняются до коммерческого запуска»`.
- **Обновлён Checkout UX:** `frontend/src/app/checkout/page.tsx` — добавлен обязательный чекбокс согласия (`id="checkout-legal-consent"`, изначально `false`), ссылки на `/terms`, `/privacy`, `/returns`, `aria-required`, `aria-invalid`, `aria-describedby`, `role="alert"`, `min-h-[44px]` touch target, блокировка кнопки «Подтвердить и перейти к оплате» до отметки чекбокса и передача `acceptedLegalTerms: true` в `POST /api/v1/orders/checkout`.
- **Добавлена серверная проверка (без Prisma migration):**
  - `src/modules/orders/orders.dto.ts` — добавлено поле `acceptedLegalTerms` в `CheckoutDtoSchema` и функция `assertCheckoutLegalConsent()`.
  - `src/modules/orders/orders.controller.ts` — вызов `assertCheckoutLegalConsent(parseRes.data)` в `POST /api/v1/orders/checkout` (и алиасе `POST /api/v1/orders`).
- **Созданы тесты:** `tests/task-73-legal-checkout-hygiene.test.ts` (8/8 PASS).

---

## 2. Frontend и Backend защита согласия

- **Frontend:** чекбокс изначально выключен; кнопка оплаты отключена (`disabled={isSubmitting || !acceptedLegalTerms}`); при программном сабмите формы без согласия отображается понятное сообщение об ошибке с `role="alert"`.
- **Backend (без изменения схемы БД и без поломки контрактов):**
  - Явное `acceptedLegalTerms: false` отклоняется с `422` (`VALIDATION_ERROR` / `LEGAL_CONSENT_REQUIRED`) во всех окружениях.
  - В `NODE_ENV=production` отсутствие `acceptedLegalTerms: true` блокируется fail-closed (`422 LEGAL_CONSENT_REQUIRED`), что исключает обход фронтенд-чекбокса прямым API-запросом.
  - В `development`/`test` отсутствие необязательного поля сохраняет обратную совместимость для существующих E2E-сьютов.
- **Ограничение (требует будущей Prisma migration — намеренно НЕ выполнялось в TASK 73):** для постоянного хранения факта согласия в PostgreSQL (`Order.legalConsentAcceptedAt`, `Order.legalTermsVersion`, IP/User-Agent) потребуется отдельная Prisma-миграция после закрытия DBA-аудита TASK 64.

---

## 3. Что остаётся неизвестным из юридических данных

Ожидаются от владельца проекта и юриста (вводятся в `frontend/src/config/legal.ts` и утверждаются):
- Полное наименование ИП / ОсОО, ИНН, ОКПО, юридический адрес, банковские реквизиты (если подлежат раскрытию), публичный телефон и email поддержки, юридически утверждённый раздел «Условия оплаты» в `/terms`.
