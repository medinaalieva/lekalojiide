import test from "node:test";
import assert from "node:assert/strict";
import { validatePdfBuffer, MAX_PDF_SIZE_BYTES } from "../src/utils/pdf-validator";
import { BadRequestError } from "../src/utils/errors";

test("STAGE 8.2: Comprehensive PDF Matrix Audit (13 Scenarios)", async (t) => {
  // 1. Classic xref table
  await t.test("1. Classic xref table (ISO 32000-1 §7.5.4)", () => {
    const classicPdf = Buffer.from(
      `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n162\n%%EOF`
    );
    const res = validatePdfBuffer(classicPdf);
    assert.equal(res.isValid, true);
    assert.equal(res.pageCount, 1);
    assert.equal(res.version, "1.7");
  });

  // 2. Xref streams (PDF 1.5+ ISO 32000-1 §7.5.8)
  await t.test("2. Cross-reference stream /Type /XRef", () => {
    // Valid xref stream object at offset 162
    const xrefStreamPdf = Buffer.from(
      `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n4 0 obj\n<< /Type /XRef /Size 5 /Root 1 0 R /W [1 2 1] >>\nstream\n0000\nendstream\nendobj\nstartxref\n162\n%%EOF`
    );
    const res = validatePdfBuffer(xrefStreamPdf);
    assert.equal(res.isValid, true);
    assert.equal(res.pageCount, 1);
  });

  // 3. Hybrid-reference PDF (classic xref + XRefStm)
  await t.test("3. Hybrid-reference PDF (ISO 32000-1 §7.5.8.4)", () => {
    const hybridPdf = Buffer.from(
      `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R /XRefStm 162 >>\nstartxref\n162\n%%EOF`
    );
    const res = validatePdfBuffer(hybridPdf);
    assert.equal(res.isValid, true);
    assert.equal(res.pageCount, 1);
  });

  // 4. Incremental updates (ISO 32000-1 §7.5.6)
  await t.test("4. Incremental update with multi-trailer chain", () => {
    const basePart = `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n162\n%%EOF\n`;
    const updatePart = `4 0 obj\n<< /Title (Updated Lekalo) >>\nendobj\nxref\n4 1\n0000000262 00000 n \ntrailer\n<< /Size 5 /Root 1 0 R /Prev 162 >>\nstartxref\n304\n%%EOF`;
    const incrementalPdf = Buffer.from(basePart + updatePart);

    const res = validatePdfBuffer(incrementalPdf);
    assert.equal(res.isValid, true);
    assert.equal(res.pageCount, 1);
  });

  // 5. Compressed object streams (/Type /ObjStm)
  await t.test("5. Compressed object streams (/Type /ObjStm)", () => {
    const objStmPdf = Buffer.from(
      `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n4 0 obj\n<< /Type /ObjStm /N 1 /First 4 >>\nstream\n5 0 (pattern data)\nendstream\nendobj\nxref\n0 5\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000162 00000 n \ntrailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n247\n%%EOF`
    );
    const res = validatePdfBuffer(objStmPdf);
    assert.equal(res.isValid, true);
    assert.equal(res.pageCount, 1);
  });

  // 6. Некорректный startxref
  await t.test("6. Некорректный startxref (смещение за пределами файла)", () => {
    const badStartxref = Buffer.from(
      `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n99999\n%%EOF`
    );
    assert.throws(
      () => validatePdfBuffer(badStartxref),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_PDF_XREF"
    );
  });

  // 7. Повреждённая таблица xref
  await t.test("7. Повреждённая таблица xref (мусорные байты вместо xref или /XRef)", () => {
    const corruptXref = Buffer.from(
      `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nCORRUPT_BYTES_NOT_XREF_AT_ALL_HERE\ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n162\n%%EOF`
    );
    assert.throws(
      () => validatePdfBuffer(corruptXref),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_PDF_XREF"
    );
  });

  // 8. Неверная ссылка Root
  await t.test("8. Неверная ссылка Root (указывает на несуществующий или чужой объект)", () => {
    const badRoot = Buffer.from(
      `%PDF-1.7\n1 0 obj\n<< /Type /Font /Subtype /Type1 >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000057 00000 n \n0000000114 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n161\n%%EOF`
    );
    assert.throws(
      () => validatePdfBuffer(badRoot),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_PDF_CATALOG"
    );
  });

  // 9. Неправильное дерево Pages/Kids
  await t.test("9. Неправильное дерево Pages/Kids (отсутствует /Type /Pages)", () => {
    const missingPages = Buffer.from(
      `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /BrokenNode /Count 0 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000104 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n153\n%%EOF`
    );
    assert.throws(
      () => validatePdfBuffer(missingPages),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_PDF_PAGE_TREE"
    );
  });

  // 10. Зашифрованный PDF (/Encrypt)
  await t.test("10. Зашифрованный PDF (/Encrypt) строго отклоняется", () => {
    const encryptedPdf = Buffer.from(
      `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n4 0 obj\n<< /Filter /Standard /V 2 /R 3 /P -1 >>\nendobj\nxref\n0 5\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000162 00000 n \ntrailer\n<< /Size 5 /Root 1 0 R /Encrypt 4 0 R >>\nstartxref\n217\n%%EOF`
    );
    assert.throws(
      () => validatePdfBuffer(encryptedPdf),
      (err: any) => err instanceof BadRequestError && err.code === "ENCRYPTED_PDF_REJECTED"
    );
  });

  // 11. PDF с несколькими страницами
  await t.test("11. PDF с несколькими страницами (Count = 3)", () => {
    const multiPagePdf = Buffer.from(
      `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n4 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n5 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000127 00000 n \n0000000170 00000 n \n0000000213 00000 n \ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n268\n%%EOF`
    );
    const res = validatePdfBuffer(multiPagePdf);
    assert.equal(res.isValid, true);
    assert.equal(res.pageCount, 3);
  });

  // 12. Файл размером ровно 30 МБ (граничный тест)
  await t.test("12. Файл размером ровно 30 МБ (допустимый максимум)", () => {
    const template = Buffer.from(
      `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n162\n%%EOF`
    );
    // Создаем объект-обертку размером ровно MAX_PDF_SIZE_BYTES (31,457,280 байт)
    const exact30Mb = {
      length: MAX_PDF_SIZE_BYTES,
      subarray: (start: number, end?: number) => {
        if (start < template.length) return template.subarray(start, end);
        return template.subarray(Math.max(0, template.length - 1024));
      },
      toString: (enc: string) => template.toString(enc as any),
    } as any;

    const res = validatePdfBuffer(exact30Mb);
    assert.equal(res.isValid, true);
    assert.equal(res.sizeBytes, MAX_PDF_SIZE_BYTES);
  });

  // 13. Файл больше 30 МБ (30 МБ + 1 байт)
  await t.test("13. Файл больше 30 МБ отклоняется с FILE_TOO_LARGE", () => {
    const template = Buffer.from("%PDF-1.7\n");
    const over30Mb = {
      length: MAX_PDF_SIZE_BYTES + 1,
      subarray: (start: number, end?: number) => template.subarray(start, end),
    } as any;

    assert.throws(
      () => validatePdfBuffer(over30Mb),
      (err: any) => err instanceof BadRequestError && err.code === "FILE_TOO_LARGE"
    );
  });
});
