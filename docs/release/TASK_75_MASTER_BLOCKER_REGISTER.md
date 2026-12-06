# TASK 75 — Master Blocker Register (Updated Post-TASK 73 & 74)

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**База:** `TASK_72_MASTER_LAUNCH_TRACKER.md` с учётом локальных улучшений TASK 73–74.

---

## Полный реестр всех 12 блокеров

| ID | Текущий статус | Что уже сделано | Что осталось | Кто выполняет | Без внешнего специалиста? | Приоритет | Критерий завершения | Риски при игнорировании |
|---|---|---|---|---|---|---|---|---|
| **B-01** | `BLOCKED` | 11 канонических миграций, SHA-256 манифест, `01_production_readonly_audit.sql`, `TASK_64_DBA_HANDOFF.md` | Выполнить read-only SQL на Prod DB и сверить 11 checksums | **DBA** | Нет | **P0** | 10/10 `CHECK_*`, 0 `MISMATCH`, форма DBA | Поломка схемы или потеря данных при миграции |
| **B-02** | `BLOCKED` | Требования PITR/backup и чек-лист `03_backup_pitr_evidence.md` | Подтвердить PITR/backup и провести staging restore drill | **DBA** | Нет | **P0** | Дата UTC restore drill + `DBA approval` | Невозможность отката при сбое миграции |
| **B-03** | `BLOCKED` | R2 fail-closed, `private, no-store`, `TASK_65_R2_DEVOPS_HANDOFF.md`, 69/69 тестов | Создать 2 Prod бакета (без `-dev`), API Token, CDN, CORS, smoke-тест | **DevOps** | Нет | **P0** | `HeadBucket` 200, private 403/404, `no-store` smoke | Утечка платных PDF или отказ старта Backend |
| **B-04** | `BLOCKED` | FreedomPay hardening 13/13 (TASK 54/66), signed XML, terminal-state guard | Подключить боевые `FREEDOMPAY_*` credentials и Result URL *(если FreedomPay)* | **Owner + DevOps + Bank** | Нет | **P0** | Старт prod без ошибок + контрольная транзакция | Невозможность приёма оплат |
| **B-05** | `BLOCKED` | Изолированный `IPaymentGateway`, спецификация + 19 вопросов (`TASK_66`), 12/12 контрактных тестов | Получить API docs, sandbox, ответы по КР/КЗ/РФ, реализовать `OptimaBankGateway` *(если Optima)* | **Bank + Owner + Developer** | Нет (до docs банка) | **P0** | Письменная спецификация + 12/12 sandbox тестов | Неподдерживаемый протокол / отказ эквайринга |
| **B-06** | `BLOCKED` | Bulk Upload, `pdf-validator.ts`, 16 вариантов «Чолпон», `TASK_72_CHOLPON_LAUNCH_PACK.md` | Получить от конструктора 17 реальных PDF и загрузить в Prod R2 | **Owner / Constructor + Admin** | Нет (локальный PDF pre-flight CLI — **ДА**) | **P0** | 17/17 PDF в Prod R2 прошли валидацию | Покупка заблокирована Purchase Guard (`0/17`) |
| **B-07** | `NOT VERIFIED` | Протокол `TASK_67_CHOLPON_PRINT_QA_PROTOCOL.md`, серверная проверка `100±1 мм` | Распечатать 16 PDF в 100%, измерить линейкой, загрузить 16 фото и ввести замеры | **Constructor + Admin** | Нет | **P0** | 16/16 `isVerified=true`, статус `READY (100%)` | Бракованный масштаб выкроек, возвраты, репутация |
| **B-08** | `FAIL` | Демо 3D-модель `e5ce8e80...` идентифицирована, флаг `isDemo=true` виден в админке | Снять с публикации / удалить демо 3D-модель в Production | **Admin** *(локальный guard от публикации `isDemo` в prod — **ДА**)* | Частично (**ДА** — кодовый guard) | **P1** | `0` демо 3D-моделей на публичной карточке | Покупатель видит инженерный тест вместо товара |
| **B-09** | `BLOCKED` | Создан единый `frontend/src/config/legal.ts`, удалён жёлтый плейсхолдер разработчика (TASK 73) | Подставить реальные ИП/ОсОО, ИНН, ОКПО, адрес, телефон, email поддержки | **Owner** | Нет (шаблон готов) | **P0** | Реальные реквизиты на `/contacts` | Отказ модерации банка, нарушение закона КР |
| **B-10** | `BLOCKED` | Удалены заметки разработчика и `DownloadLog`/`PurchaseEntitlement`, бренд `LEKALO ZHIIDE` (TASK 73–74) | Утвердить `/terms`, `/privacy`, `/returns` у юриста и добавить «Условия оплаты» | **Lawyer + Owner** | Нет (техническая чистка завершена) | **P0** | Письменное «Одобрено» от юриста | Юридические претензии, отказ банка-эквайера |
| **B-11** | `TECH PASS / LAWYER PENDING` | Реализован обязательный чекбокс на `/checkout` + ссылки на 3 документа + серверный `assertCheckoutLegalConsent()` (TASK 73) | Согласовать формулировку с юристом *(опционально: будущая миграция для аудита согласия в БД)* | **Lawyer + Owner** | Техническая часть **УЖЕ ВЫПОЛНЕНА** | **P0** | Согласование юриста на текущую формулировку | Оспаривание акцепта оферты при возврате |
| **B-12** | `NOT VERIFIED` | `ResendMailService` fail-closed; E2E-товары скрыты с публичной витрины (TASK 61) | Задать `RESEND_API_KEY` + SPF/DKIM домен `MAIL_FROM`; проверить чистый Production-каталог | **DevOps + Admin** | Нет | **P1** | Доставленное тестовое письмо + чистый `/catalog` | Неработающий сброс пароля / уведомления заказов |
