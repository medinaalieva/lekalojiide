# STAGE 26 — Commercial Launch Checklist (LEKALOZHIYDE)

- [x] **Код и архитектура (Stages 1–25):** единый магазин, единая админка, `MeasurementProfile`, 2D CAD, градация 40–54, 7 генераторов, XPBD 3D, Tech Pack PDF + BOM + Store Bridge, Production Gatekeeper, Security Headers, R2 Magic Bytes, `ResendMailService`, Freedom Pay fail-closed.
- [x] **Автоматическая верификация:** `prisma validate`, backend `npm run build`, frontend `tsc --noEmit` + `next build` (33/33), полный `npm test`, Stage 19–26 E2E suites — **100% PASS**.
- [ ] **Git Release:** получить разрешение владельца → commit + push `adilet/site-design` → review & merge в `main`.
- [ ] **Production Secrets:** внести `DATABASE_URL`, `JWT_SECRET`, `R2_*`, `FREEDOM_PAY_*`, `RESEND_API_KEY`, `MAIL_FROM` в панели хостинга Backend и Vercel.
- [ ] **Production DB Migration:** создать Neon snapshot → применить миграции по `STAGE_25_DATABASE_MIGRATION_PLAN.md`.
- [ ] **Production Deploy:** развернуть Backend (`node dist/main.js`) и Frontend (Vercel), проверить `GET /health/ready` (`status: ready`, `r2Configured: true`, `mailConfigured: true`, `paymentTestMode: false`).
- [ ] **Физическая проверка (первый коммерческий товар):** отшить макет юбки 44, проверить квадрат 100×100 мм, внести протокол `PHYSICALLY_VERIFIED` → `PRODUCTION_APPROVED`, опубликовать через Store Bridge.
- [ ] **Боевая контрольная покупка:** оплатить 1 заказ через Freedom Pay → проверить webhook, письмо Resend, выдачу `PurchaseEntitlement` и скачивание PDF из приватного R2.
