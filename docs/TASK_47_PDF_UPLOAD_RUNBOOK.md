# TASK 47 — PDF UPLOAD RUNBOOK
## Безопасный порядок загрузки 17 PDF для «Пальто оверсайз „Чолпон“»

**Product ID:** `eea36d83-a7b8-4466-a855-699b7455aeae`  
**Страница загрузки:** `/admin/products/eea36d83-a7b8-4466-a855-699b7455aeae/files`  
**Предварительные условия:**
1. Подтверждён production Cloudflare R2 (`STORAGE_DRIVER=r2`, production-бакеты).
2. Получено разрешение и выполнена очистка 3 пустых `DigitalFile` + демо-3D (`TASK_47_DIGITAL_ASSETS_CLEANUP_APPROVAL.md`).
3. Все 17 файлов прошли ручную конструкторскую проверку (`TASK_47_PHYSICAL_VALIDATION_PROTOCOL.md`).

---

## Шаг 1 — Загрузка 8 PDF формата `A4`

Рекомендуемый способ: вкладка массовой загрузки (`POST /api/v1/admin/storage/upload-patterns-bulk`) либо поочерёдная загрузка (`POST /api/v1/admin/storage/upload-pattern`).

| Порядок | Файл | `ProductVariant.id` | SKU | Ожидаемые параметры |
|---:|---|---|---|---|
| 1 | `cholpon_42_164-170_a4.pdf` | `6a400ade-75ce-4bd5-a738-7832b39bb161` | `CHOLPON-42-164-170-A4` | PDF `210×297 мм`, `>= 1024 B`, `<= 30 MB`, без `/Encrypt`, квадрат `100×100 мм` |
| 2 | `cholpon_42_170-176_a4.pdf` | `823a2401-88a4-4214-ba52-ceee1e80b4db` | `CHOLPON-42-170-176-A4` | То же, ростовка `170–176` |
| 3 | `cholpon_44_164-170_a4.pdf` | `970de213-0c80-48ed-8cc3-e5baeb928504` | `CHOLPON-44-164-170-A4` | То же, размер `44` |
| 4 | `cholpon_44_170-176_a4.pdf` | `da3a65c7-754d-485e-8751-965a6036e9d9` | `CHOLPON-44-170-176-A4` | То же, размер `44`, ростовка `170–176` |
| 5 | `cholpon_46_164-170_a4.pdf` | `1e97b882-e789-4d30-93d4-6e8e49d4ea24` | `CHOLPON-46-164-170-A4` | То же, размер `46` |
| 6 | `cholpon_46_170-176_a4.pdf` | `e7f0e1dd-af85-4b36-8a01-ed65d4e02cf0` | `CHOLPON-46-170-176-A4` | То же, размер `46`, ростовка `170–176` |
| 7 | `cholpon_48_164-170_a4.pdf` | `c747f894-433e-4878-bd13-78c7be1972cf` | `CHOLPON-48-164-170-A4` | То же, размер `48` |
| 8 | `cholpon_48_170-176_a4.pdf` | `99488f60-a1e9-4f94-99aa-088b97e8eb29` | `CHOLPON-48-170-176-A4` | То же, размер `48`, ростовка `170–176` |

## Шаг 2 — Загрузка 8 PDF формата `PLOTTER_900`

| Порядок | Файл | `ProductVariant.id` | SKU | Ожидаемые параметры |
|---:|---|---|---|---|
| 9 | `cholpon_42_164-170_plotter900.pdf` | `73afa2b1-252f-4e4f-b6c4-cb99dae43a06` | `CHOLPON-42-164-170-PLOTTER_900` | Единый рулон `~900 мм` (1 стр.), `>= 1024 B`, `<= 30 MB`, без `/Encrypt`, квадрат `100×100 мм` |
| 10 | `cholpon_42_170-176_plotter900.pdf` | `566d87c5-129a-4994-b715-af58fe0a8fd6` | `CHOLPON-42-170-176-PLOTTER_900` | То же, ростовка `170–176` |
| 11 | `cholpon_44_164-170_plotter900.pdf` | `ed390bb9-3ea5-4229-a894-412e19717407` | `CHOLPON-44-164-170-PLOTTER_900` | То же, размер `44` |
| 12 | `cholpon_44_170-176_plotter900.pdf` | `91bbc17b-2336-4617-b4e2-faf344f9e717` | `CHOLPON-44-170-176-PLOTTER_900` | То же, размер `44`, ростовка `170–176` |
| 13 | `cholpon_46_164-170_plotter900.pdf` | `5cb5c37a-4e09-4aca-b444-30c5cda55a09` | `CHOLPON-46-164-170-PLOTTER_900` | То же, размер `46` |
| 14 | `cholpon_46_170-176_plotter900.pdf` | `765ce9a0-50d7-4cf3-a421-69192588a92f` | `CHOLPON-46-170-176-PLOTTER_900` | То же, размер `46`, ростовка `170–176` |
| 15 | `cholpon_48_164-170_plotter900.pdf` | `474cf174-e1a6-4e46-a377-38fe48d9c34f` | `CHOLPON-48-164-170-PLOTTER_900` | То же, размер `48` |
| 16 | `cholpon_48_170-176_plotter900.pdf` | `9cd16c3d-b16a-4f22-9350-7f9df7462930` | `CHOLPON-48-170-176-PLOTTER_900` | То же, размер `48`, ростовка `170–176` |

## Шаг 3 — Загрузка PDF-инструкции

| Порядок | Файл | Эндпоинт | Критерии |
|---:|---|---|---|
| 17 | `cholpon_instruction_ru.pdf` | `POST /api/v1/admin/storage/upload-instruction` | Валидный PDF `<= 30 MB`, без `/Encrypt`, проверен через `/instructions/:id/download-test`, `isActive: true` |

---

## Шаг 4 — Контроль версий и безопасная перезагрузка

- **Повторная загрузка без потери старой версии:** механизм `upload-pattern` при загрузке нового файла для уже существующего `DigitalFile` **не перезаписывает старый объект в R2** — создаётся новая запись `FileVersion` с `versionNumber = max + 1` и уникальным `s3Key`, а `DigitalFile.currentVersionId` переключается на новую версию. Предыдущие версии остаются в истории и доступны покупателям в `/cabinet/downloads`.
- **Порядок ручной проверки после загрузки:**
  1. Нажать «Тестовое скачивание» (`/download-test`) для выборочной проверки скачанного из R2 файла.
  2. Убедиться в прохождении физического протокола (`TASK_47_PHYSICAL_VALIDATION_PROTOCOL.md`).
  3. Нажать «Верифицировать» (`PATCH .../verify` → `isVerified: true`) для каждого проверенного варианта.
  4. Проверить в `/admin/products`, что статус Purchase Guard перешёл в **`READY (16/16)`** без предупреждений `MISSING_A4`, `MISSING_PLOTTER`, `MISSING_INSTRUCTIONS`, `DEMO_3D`.
