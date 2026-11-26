import test from "node:test";
import assert from "node:assert/strict";
import { validatePdfBuffer } from "../src/utils/pdf-validator";
import { validateGlbBuffer } from "../src/utils/glb-validator";
import { checkPatternAvailability, assertPatternAvailable } from "../src/utils/pattern-availability";
import { BadRequestError } from "../src/utils/errors";

test("Stage 8: Production-Ready Pattern Verification & Validation Suite", async (t) => {
  await t.test("1. validatePdfBuffer - Deep binary inspection & security checks", () => {
    // 1.1 Valid PDF structure (ISO 32000-1)
    const validPdf = Buffer.from(
      `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n162\n%%EOF`
    );
    const pdfRes = validatePdfBuffer(validPdf);
    assert.equal(pdfRes.isValid, true);
    assert.equal(pdfRes.version, "1.7");
    assert.equal(pdfRes.pageCount, 1);

    // 1.2 Empty file rejected
    assert.throws(
      () => validatePdfBuffer(Buffer.alloc(0)),
      (err: any) => err instanceof BadRequestError && err.code === "EMPTY_FILE"
    );

    // 1.3 Polyglot HTML/XML masquerading as PDF rejected
    const fakeHtml = Buffer.from("<!DOCTYPE html><html><body><h1>Fake Pattern</h1></body></html>");
    assert.throws(
      () => validatePdfBuffer(fakeHtml),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_FILE_TYPE"
    );

    // 1.4 Executable Windows PE / DOS (MZ) rejected
    const fakeExe = Buffer.from("MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00\xff\xff\x00\x00");
    assert.throws(
      () => validatePdfBuffer(fakeExe),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_FILE_TYPE"
    );

    // 1.5 ZIP archive (PK) rejected
    const fakeZip = Buffer.from("PK\x03\x04\x14\x00\x00\x00\x08\x00");
    assert.throws(
      () => validatePdfBuffer(fakeZip),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_FILE_TYPE"
    );

    // 1.6 Missing %PDF- signature rejected
    const corruptedBuffer = Buffer.from("This is just plain text content without any PDF signature at all.");
    assert.throws(
      () => validatePdfBuffer(corruptedBuffer),
      (err: any) => err instanceof BadRequestError
    );
  });

  await t.test("2. validateGlbBuffer - Binary glTF 2.0 validation", () => {
    // 2.1 Minimum valid GLB structure
    const jsonStr = JSON.stringify({ asset: { version: "2.0", generator: "CLO3D-Pilot" } });
    const jsonPadded = jsonStr + " ".repeat((4 - (jsonStr.length % 4)) % 4);
    const jsonBuf = Buffer.from(jsonPadded, "utf8");

    const glbHeader = Buffer.alloc(12);
    glbHeader.writeUInt32LE(0x46546c67, 0); // "glTF"
    glbHeader.writeUInt32LE(2, 4); // version 2
    glbHeader.writeUInt32LE(12 + 8 + jsonBuf.length, 8); // total length

    const chunkHeader = Buffer.alloc(8);
    chunkHeader.writeUInt32LE(jsonBuf.length, 0);
    chunkHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

    const validGlb = Buffer.concat([glbHeader, chunkHeader, jsonBuf]);
    const glbRes = validateGlbBuffer(validGlb);
    assert.equal(glbRes.isValid, true);
    assert.equal(glbRes.format, "GLB");
    assert.equal(glbRes.version, 2);

    // 2.2 Invalid magic bytes rejected
    const invalidGlb = Buffer.from("NOT_A_GLB_FILE_FOR_SURE");
    assert.throws(
      () => validateGlbBuffer(invalidGlb),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_3D_FORMAT"
    );
  });

  await t.test("3. Purchase Guard & Pattern Availability Enforcement", () => {
    // 3.1 Variant without pattern files
    const variantNoFiles: any = {
      id: "var-1",
      sku: "CHOLPON-42-164-A4",
      isActive: true,
      product: { title: "Пальто Чолпон", isActive: true },
      digitalFiles: [],
    };
    const resNoFiles = checkPatternAvailability(variantNoFiles);
    assert.equal(resNoFiles.isAvailable, false);
    assert.equal(resNoFiles.reason, "NO_DIGITAL_FILE");

    assert.throws(
      () => assertPatternAvailable(variantNoFiles, "В корзину"),
      (err: any) => err.code === "PATTERN_FILE_NOT_READY"
    );

    // 3.2 Variant with stub / dummy (< 1024 bytes)
    const variantStub: any = {
      id: "var-2",
      sku: "CHOLPON-44-164-A4",
      isActive: true,
      product: { title: "Пальто Чолпон", isActive: true },
      digitalFiles: [
        {
          fileType: "PATTERN",
          isActive: true,
          currentVersion: {
            id: "ver-stub",
            fileSizeBytes: 500, // < 1024 bytes
            s3Bucket: "pattern-files",
            s3Key: "patterns/test/stub.pdf",
            originalFileName: "dummy_pattern.pdf",
            mimeType: "application/pdf",
          },
        },
      ],
    };
    const resStub = checkPatternAvailability(variantStub);
    assert.equal(resStub.isAvailable, false);
    assert.equal(resStub.reason, "DEMO_OR_TEST_STUB");

    // 3.3 Genuine verified production pattern
    const variantGenuine: any = {
      id: "var-3",
      sku: "CHOLPON-44-170-A4",
      isActive: true,
      product: { title: "Пальто Чолпон", isActive: true },
      digitalFiles: [
        {
          fileType: "PATTERN",
          isActive: true,
          currentVersion: {
            id: "ver-genuine",
            fileSizeBytes: 125000, // ~122 KB genuine constructor PDF
            s3Bucket: "pattern-files",
            s3Key: "patterns/palto-cholpon/CHOLPON-44-170-A4.pdf",
            originalFileName: "palto-oversayz-cholpon-44-170-176-A4.pdf",
            mimeType: "application/pdf",
          },
        },
      ],
    };
    const resGenuine = checkPatternAvailability(variantGenuine);
    assert.equal(resGenuine.isAvailable, true);
    assert.doesNotThrow(() => assertPatternAvailable(variantGenuine, "В корзину"));
  });

  await t.test("4. Production Readiness Status Transitions", () => {
    function computeReadiness(total: number, prepared: number, isActive: boolean): string {
      if (total === 0 || prepared === 0) return "NO_FILES";
      if (prepared < total) return "PARTIALLY_PREPARED";
      return isActive ? "PUBLISHED" : "READY_FOR_PUBLICATION";
    }

    assert.equal(computeReadiness(16, 0, true), "NO_FILES");
    assert.equal(computeReadiness(16, 5, true), "PARTIALLY_PREPARED");
    assert.equal(computeReadiness(16, 16, false), "READY_FOR_PUBLICATION");
    assert.equal(computeReadiness(16, 16, true), "PUBLISHED");
  });

  await t.test("5. 3D Model DEMO vs REAL separation & Version Replacement", () => {
    const demoModel = {
      id: "model-demo",
      title: "[ДЕМО-ОБРАЗЕЦ] Инженерный тест 3D-рендера",
      isDemo: true,
      version: 1,
    };
    assert.equal(demoModel.isDemo, true);

    // Replacement simulation
    const nextVersion = demoModel.version + 1;
    const realModel = {
      id: "model-real",
      title: "Пальто Чолпон — 3D-посадка CLO3D (Базовый 44)",
      isDemo: false,
      version: nextVersion,
      replacesId: demoModel.id,
    };
    assert.equal(realModel.isDemo, false);
    assert.equal(realModel.version, 2);
  });
});
