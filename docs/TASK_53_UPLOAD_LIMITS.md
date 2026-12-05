# TASK 53 — UPLOAD LIMITS & BULK UPLOAD ALIGNMENT

**Проект:** LEKALO ZHIIDE  
**Ветка:** `adilet/site-design`  
**Проверенные и изменённые файлы:** `src/main.ts`, `src/modules/storage/storage-admin.controller.ts`, `frontend/src/app/admin/products/[id]/files/page.tsx`  
**Статус:** **`PASS`** (слои согласованы без опасного расширения глобального HTTP body limit)

---

## 1. Аудит расхождения лимитов (из TASK 52)

- **Backend Fastify (`src/main.ts:21`):** глобальный `bodyLimit = 55 MB`.
- **Backend Bulk Upload (`storage-admin.controller.ts`):** `MAX_PDF_SIZE_BYTES = 30 MB` на 1 файл, `MAX_BATCH_FILES = 50`, `MAX_BATCH_TOTAL_BYTES = 150 MB` суммарного raw-размера файлов в партии.
- **Протокол передачи:** Frontend передаёт файлы в JSON Base64 (`data:application/pdf;base64,...`), что даёт overhead **~33.3% (`4/3`)** плюс JSON-метаданные:
  - 1 файл `30 MB` raw → `~40 MB` Base64 JSON (помещается в `55 MB`).
  - Партия `150 MB` raw одним запросом → `~200 MB` Base64 JSON (падало бы с `413 Payload Too Large` на Fastify и на любом reverse proxy!).

---

## 2. Реализованное безопасное решение (Chunked Bulk Upload)

Вместо небезопасного расширения глобального Fastify `bodyLimit` до 200+ МБ (риск DoS по памяти):
1. **Глобальный Fastify `bodyLimit` сохранён на уровне `55 MB`** (`src/main.ts`).
2. **Backend (`storage-admin.controller.ts`)** по-прежнему строго проверяет на сервере:
   - максимум `30 MB` на 1 PDF;
   - максимум `50` файлов в партии;
   - максимум `150 MB` суммарного размера партии;
   - валидность ISO 32000-1, канонические имена, дубликаты, `allowOverwrite`, rate limiting и RBAC (`ADMIN`).
3. **Frontend (`frontend/src/app/admin/products/[id]/files/page.tsx`, `handleStartBulkUpload`):**
   - Проверяет перед отправкой: `<= 50` файлов, суммарный размер `<= 150 MB`, каждый файл `<= 30 MB`.
   - Автоматически разбивает большую партию на последовательные HTTP-чанки **`<= 35 MB` raw** (`<= ~47 MB` Base64 JSON), что гарантированно помещается под `55 MB` Fastify `bodyLimit` (включая одиночный 30 MB PDF → `~40 MB` Base64).
   - Агрегирует `total`, `successful`, `failed` и `results` по всем чанкам в единый отчёт для администратора.

---

## 3. Требования к Reverse Proxy / Хостингу

Если перед NestJS/Fastify стоит внешний reverse proxy (Nginx / Cloudflare / Load Balancer), необходимо учитывать:
- **Nginx:** установить `client_max_body_size 64m;` (чтобы пропускать чанки до `~47 MB` Base64 JSON и 3D GLB до `50 MB`).
- **Vercel Serverless Functions (если API маршрутизируется через Serverless Function, а не напрямую в Container Service):** жёсткий лимит тела запроса Vercel Functions составляет `4.5 MB`. В `vercel.json` маршруты `/api/v1/(.*)` направляются напрямую в `service: backend` (`runtime: container`), где лимит определяется контейнером и балансировщиком. Если на боевом хостинге лимит proxy окажется ниже `47 MB`, потребуется либо повысить лимит proxy до `64 MB`, либо в отдельной задаче перейти на прямую загрузку в R2 через Presigned PUT URL.
