# TASK 72 — Commercial Launch Dependency Map

**Проект:** LEKALO ZHIIDE  
**Дата:** 2026-12-05  
**Правило переходов:** Ни один этап не считается выполненным без документального evidence из `TASK_72_MASTER_LAUNCH_TRACKER.md`.

---

## 1. Граф зависимостей запуска

```mermaid
flowchart TD
  S1["1. Owner: выбор эквайринга, юр. реквизиты, выдача доступов"] --> S2["2. DBA: Prod PG read-only audit + PITR + restore drill (B-01, B-02)"]
  S1 --> S3["3. DevOps: Prod R2 + CDN + CORS + Resend Email (B-03, B-12)"]
  S1 --> S4["4. Payment Provider: боевой FreedomPay ИЛИ Optima docs + sandbox (B-04/B-05)"]
  S1 --> S8["8. Lawyer: согласование /terms, /privacy, /returns, /contacts, /checkout (B-09..B-11)"]
  S1 --> S6["6. Constructor: 17 реальных PDF + физ. замеры 100±1 мм + фото (B-06, B-07)"]

  S4 --> S5["5. Developer: финализация платежей + sandbox E2E (12/12) + /checkout consent"]
  S8 --> S5

  S2 --> S7["7. Admin: снятие демо 3D (B-08), Bulk Upload 17 PDF, верификация 16/16 в админке"]
  S3 --> S7
  S6 --> S7

  S5 --> S9["9. Full Acceptance Test: staging/pre-prod E2E + Purchase Guard READY + Legal + Email"]
  S7 --> S9
  S9 --> S10["10. Owner Go/No-Go: отдельное разрешение на Production Deploy & открытие продаж"]
```

---

## 2. Пошаговая последовательность и блокирующие гейты

| Этап | Исполнитель | Блокирующие зависимости | Выходное Evidence для перехода дальше |
|---:|---|---|---|
| **1** | **Owner** | Нет (стартовая точка) | Выбор эквайринга, передача реквизитов, рассылка handoff-пакетов |
| **2** | **DBA** | Этап 1 | Заполненный `TASK_64_DBA_HANDOFF.md` + `03_backup_pitr_evidence.md` + `DBA approval` |
| **3** | **DevOps** | Этап 1 | Отчёт R2 (`HeadBucket` + private 403/404 + `no-store` smoke) + Resend `Verified` |
| **4** | **Payment Provider** | Этап 1 | Активированный FreedomPay ИЛИ официальная API-документация + sandbox Optima Bank |
| **5** | **Developer** | Этапы 4 и 8 *(UI-каркас `/checkout` можно делать заранее в TASK 73)* | Пройденные sandbox-тесты платежей + обновлённые правовые страницы и `/checkout` |
| **6** | **Constructor** | Этап 1 *(параллельно с 2–5)* | 17 реальных PDF + заполненный `TASK_67_CHOLPON_PRINT_QA_PROTOCOL.md` + 16 фото линейки |
| **7** | **Admin** | **Жёсткий гейт: Этапы 2, 3 и 6** | Демо 3D снято, 17 PDF в Prod R2, `16/16` верифицированы, Purchase Guard = `READY` |
| **8** | **Lawyer** | Этап 1 | Письменное согласование `/terms`, `/privacy`, `/returns`, `/contacts`, `/checkout` |
| **9** | **QA / Team** | **Жёсткий гейт: Этапы 2–8** | Полный acceptance-отчёт без открытых P0-блокеров |
| **10** | **Owner** | **Жёсткий гейт: Этап 9** | Письменное решение владельца на Production deploy и открытие коммерческих продаж |
