# TASK 80 — Pattern PDF Intake Tool & Cholpon 17-File Specification

**Инструменты в репозитории:**
- Универсальный приёмщик PDF для любого товара: `scripts/intake-pattern-pdfs.ts`
- Специализированный preflight «Чолпон»: `scripts/preflight-cholpon-pdfs.ts`
- Канонический манифест «Чолпон»: `assets/cholpon-pdfs/MANIFEST.expected.json`

---

## 1. Текущий статус 17 оригинальных файлов «Пальто оверсайз Чолпон»

- `npx ts-node scripts/preflight-cholpon-pdfs.ts` → **`Found: 0/17`, `Valid: 0/17`, `Status: FAIL`, `exit 1`**
- `npx ts-node scripts/intake-pattern-pdfs.ts` → **`Found: 0/17`, `Valid: 0/17`, `Status: FAIL`, `exit 1`**
- Оригинальные PDF-выкройки отсутствуют в репозитории (внешний блокер **B-06**). Фиктивные файлы не создавались и не подменялись.

---

## 2. Структура приёмки и ожидаемые 17 имён файлов

Директория приёма: `assets/cholpon-pdfs/`

### A4 (8 файлов — 4 размера × 2 ростовки)
1. `palto-oversayz-cholpon_42_164-170_A4.pdf`
2. `palto-oversayz-cholpon_42_170-176_A4.pdf`
3. `palto-oversayz-cholpon_44_164-170_A4.pdf`
4. `palto-oversayz-cholpon_44_170-176_A4.pdf`
5. `palto-oversayz-cholpon_46_164-170_A4.pdf`
6. `palto-oversayz-cholpon_46_170-176_A4.pdf`
7. `palto-oversayz-cholpon_48_164-170_A4.pdf`
8. `palto-oversayz-cholpon_48_170-176_A4.pdf`

### PLOTTER_900 (8 файлов — 4 размера × 2 ростовки)
9. `palto-oversayz-cholpon_42_164-170_PLOTTER_900.pdf`
10. `palto-oversayz-cholpon_42_170-176_PLOTTER_900.pdf`
11. `palto-oversayz-cholpon_44_164-170_PLOTTER_900.pdf`
12. `palto-oversayz-cholpon_44_170-176_PLOTTER_900.pdf`
13. `palto-oversayz-cholpon_46_164-170_PLOTTER_900.pdf`
14. `palto-oversayz-cholpon_46_170-176_PLOTTER_900.pdf`
15. `palto-oversayz-cholpon_48_164-170_PLOTTER_900.pdf`
16. `palto-oversayz-cholpon_48_170-176_PLOTTER_900.pdf`

### Инструкция по пошиву (1 файл)
17. `palto-oversayz-cholpon_instruction.pdf`

---

## 3. Автоматические проверки `scripts/intake-pattern-pdfs.ts`

Для каждого входящего файла выполняются strictly read-only проверки (без изменения оригиналов и без автопубликации — `autoPublished: false`):
1. Существование регулярного файла (`FILE_NOT_FOUND`).
2. Размер `> 0` и `<= 30 MB` (`EMPTY_FILE`, `FILE_TOO_LARGE`).
3. Magic bytes `%PDF-` в первых 5 байтах (`INVALID_MAGIC_BYTES`) + защита от HTML/ZIP/PE/ELF полиглотов.
4. Структура PDF (`%PDF-`, `%%EOF`, `startxref`, `/Catalog`, `/Pages`, `/Page`).
5. Отсутствие шифрования `/Encrypt` (`ENCRYPTED_PDF_REJECTED`).
6. Геометрия `MediaBox` и строгое соответствие слоту (`A4` vs `PLOTTER_900`, защита от загрузки A4 в слот плоттера и наоборот).
7. Расчёт `SHA-256` и обнаружение дубликатов содержимого между файлами (`DUPLICATE_FILE_CONTENT`).
8. Предупреждение, если текстовая метка контрольного квадрата масштаба не обнаружена (`CALIBRATION_SQUARE_NOT_DETECTED` — обязательная физическая проверка печати `100±1 мм`).

### Инструкция запуска после получения оригиналов
```bash
npx ts-node scripts/intake-pattern-pdfs.ts assets/cholpon-pdfs/MANIFEST.expected.json assets/cholpon-pdfs
```
Выходной код `0` возвращается **только** при `17/17` валидных уникальных PDF.
