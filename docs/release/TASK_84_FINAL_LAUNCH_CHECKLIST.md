# TASK 84 — Final Launch Checklist (GO / NO-GO Gate)

Коммерческий запуск **LEKALO ZHIIDE** разрешается **только** когда все обязательные пункты ниже отмечены как выполненные:

- [ ] **1. Оригиналы «Чолпон» (B-06):** все 17 оригинальных PDF прошли `npx ts-node scripts/intake-pattern-pdfs.ts` (`17/17 PASS`), выполнен физический замер печати `100 ± 1 мм` с фотофиксацией, подтверждены цены (`550 / 1 400 KGS`), описание и фото.
- [ ] **2. Юридическая готовность (LEGAL-01, LEGAL-02):** реальные реквизиты продавца внесены в `frontend/src/config/legal.ts`, получено письменное согласование юриста по `/terms`, `/privacy`, `/delivery`, `/returns`, `/contacts` и `/checkout`.
- [ ] **3. Инфраструктура Staging & Production (INFRA-01..05):**
  - PostgreSQL (`sslmode=require`), 11 миграций применены (`0` drift), PITR включён, Restore Drill PASS;
  - приватный R2 бакет PDF возвращает `403` на прямой GET, presigned URL отдаёт `Cache-Control: private, no-store, max-age=0`;
  - Resend домен `Verified` (SPF/DKIM/DMARC), письма доставляются во Inbox;
  - HTTPS, CORS, CSP/HSTS, мониторинг 5xx/uptime активны.
- [ ] **4. Банковская приёмка (PAY-01, PAY-02, PAY-03):**
  - получены реальные Sandbox и Production credentials (через защищённый канал);
  - на Staging пройден полный Sandbox-цикл (оплата → signed webhook → entitlement → скачивание PDF → email → возврат → `403`).
- [ ] **5. Контролируемая первая покупка (Production GO):**
  - после отдельного письменного разрешения владельца выполнен Production deploy, загружены 17 проверенных PDF, проведена 1 контролируемая реальная покупка с карты владельца с проверкой webhook, скачивания и email.
