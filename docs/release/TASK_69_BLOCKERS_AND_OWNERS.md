# TASK 69 — Production Blockers & Owners Matrix

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**Всего открытых блокеров до коммерческого запуска:** **12** (по направлениям: Infrastructure — `3`, Payments — `2`, Product — `3`, Legal — `3`, Commercial — `1`).

---

## Полная таблица блокеров

| Блокер | Приоритет | Ответственный | Что требуется | Доказательство закрытия |
|---|---|---|---|---|
| **B-01. Production PostgreSQL: аудит схемы и `_prisma_migrations`** | **P0 (CRITICAL)** | DBA / Владелец инфраструктуры | Выполнить read-only скрипт `docs/production-evidence/01_production_readonly_audit.sql` на Production DB | Приложенный вывод всех 10 проверок `CHECK_1..CHECK_10` + заполненный `02_migration_checksum_manifest.md` + форма из `TASK_64_DBA_HANDOFF.md` |
| **B-02. Production PostgreSQL: Backup, PITR и Restore Drill** | **P0 (CRITICAL)** | DBA / Владелец инфраструктуры | Подтвердить включённый PITR, свежий backup и провести тестовое восстановление на staging-копии | Заполненный `03_backup_pitr_evidence.md` с датой UTC, тикетом restore drill и письменным `DBA approval` |
| **B-03. Cloudflare R2 Production Buckets, Token & CDN** | **P0 (CRITICAL)** | DevOps / Владелец Cloudflare | Создать 2 Production-бакета без `-dev` (`pattern` private + `images` public CDN), выпустить API Token, задать 7 env-переменных на хостинге | Подтверждение `HeadBucket` 200, негативный тест приватности 403/404 и успешный синтетический smoke-тест `Cache-Control: private, no-store, max-age=0` (TASK 65) |
| **B-04. Боевой эквайринг FreedomPay** *(если запуск на FreedomPay)* | **P0 (CRITICAL)** | Владелец проекта + DevOps | Подключить боевые `FREEDOMPAY_MERCHANT_ID`, `FREEDOMPAY_SECRET_KEY`, `FREEDOMPAY_RESULT_URL` (`TEST_MODE=false`) | Прохождение `validateStartupConfig()`, регистрация Result URL в ЛК FreedomPay и контрольная транзакция в staging/prod |
| **B-05. Интеграция Optima Bank** *(если запуск на Optima Bank)* | **P0 (CRITICAL)** | Владелец проекта + Optima Bank + Разработчик | Получить ответы на 19 вопросов `TASK_66_OPTIMA_BANK_QUESTIONNAIRE.md`, официальную API-документацию, sandbox, реализовать `OptimaBankGateway` | Подписанная спецификация банка, пройденный sandbox E2E (12/12 сценариев) и боевые реквизиты |
| **B-06. 17 реальных PDF для «Чолпон» (8 A4 + 8 PLOTTER_900 + 1 инструкция)** | **P0 (CRITICAL)** | Конструктор + Администратор | Подготовить и загрузить в Production 16 PDF-выкроек и 1 PDF-инструкцию по каноническим именам (`TASK_67_CHOLPON_FILE_INVENTORY.md`) | Все 17 файлов загружены в Production R2, прошли серверную PDF-валидацию, имеют `FileVersion` с SHA-256 |
| **B-07. Физическая проверка масштаба `100±1 мм` для 16 PDF** | **P0 (CRITICAL)** | Конструктор + Администратор | Распечатать в 100% (без Fit to Page), измерить контрольный квадрат `100×100 мм` (99–101 мм), ввести реальные замеры в админке | Заполненный журнал `TASK_67_CHOLPON_PRINT_QA_PROTOCOL.md` с фото линейки + статус `READY (16/16)` в `/admin/products/.../files` |
| **B-08. Снятие с публикации демо 3D-модели на «Чолпон»** | **P1 (HIGH)** | Администратор | Снять с публикации / удалить `e5ce8e80-28c9-4b01-b00d-8b7fb76caacd` (`[ДЕМО-ОБРАЗЕЦ]`) до открытия витрины | В карточке «Чолпон» `models3d` с `isDemo=true` отсутствуют на витрине |
| **B-09. Юридические реквизиты продавца и контакты поддержки (`/contacts`)** | **P0 (CRITICAL)** | Владелец проекта | Предоставить ИП/ОсОО, ИНН, ОКПО, банк/БИК/р/с, юр. адрес, телефон и email поддержки; убрать плейсхолдер-баннер | Обновлённая страница `/contacts` без плейсхолдеров, согласованная владельцем |
| **B-10. Правовая чистка `/terms`, `/privacy`, `/returns`** | **P0 (CRITICAL)** | Юрист + Владелец проекта | Убрать внутреннюю заметку разработчика в `/terms`, добавить «Условия оплаты», убрать `` `DownloadLog` ``/`` `PurchaseEntitlement` ``, унифицировать название бренда | Письменное согласование текстов юристом и владельцем |
| **B-11. Согласие с офертой и ПДн на `/checkout`** | **P0 (CRITICAL)** | Владелец проекта + Разработчик | Добавить ссылки на `/terms`, `/privacy`, `/returns` и обязательное подтверждение согласия перед кнопкой оплаты | Проверенный UI на Desktop и Mobile (`/checkout`), подтверждённый владельцем и требованиями банка-эквайера |
| **B-12. Production Email (`Resend`) и очистка тестового каталога Production** | **P1 (HIGH)** | DevOps + Администратор | Настроить `RESEND_API_KEY` + верифицированный домен отправителя (`MAIL_FROM`); подтвердить отсутствие тестовых E2E-товаров в Production | Успешный тестовый email (reset password / подтверждение заказа) + подтверждённый чистый каталог Production |
