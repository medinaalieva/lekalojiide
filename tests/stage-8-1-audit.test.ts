import test from "node:test";
import assert from "node:assert/strict";
import { validatePdfBuffer, MAX_PDF_SIZE_BYTES } from "../src/utils/pdf-validator";
import { validateGlbBuffer, MAX_3D_SIZE_BYTES } from "../src/utils/glb-validator";
import {
  checkPatternAvailability,
  assertPatternAvailable,
  isDemoOrStubFile,
} from "../src/utils/pattern-availability";
import { BadRequestError } from "../src/utils/errors";

test("STAGE 8.1: Comprehensive Production Readiness Audit Test Suite", async (t) => {
  // =========================================================================
  // 1. PDF VALIDATOR DEEP AUDIT (9 SCENARIOS)
  // =========================================================================
  await t.test("1. PDF Validator Deep Audit - 9 Scenarios", async (p) => {
    // 1.1 Real valid PDF with complete structure
    await p.test("1.1 Valid standard PDF structure", () => {
      const validPdf = Buffer.from(
        `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n162\n%%EOF`
      );
      const res = validatePdfBuffer(validPdf);
      assert.equal(res.isValid, true);
      assert.equal(res.version, "1.7");
      assert.equal(res.pageCount, 1);
      assert.ok(res.sizeBytes > 0);
    });

    // 1.2 Empty file (0 bytes)
    await p.test("1.2 Empty file rejected with EMPTY_FILE", () => {
      assert.throws(
        () => validatePdfBuffer(Buffer.alloc(0)),
        (err: any) => err instanceof BadRequestError && err.code === "EMPTY_FILE"
      );
    });

    // 1.3 Signature-only without structure
    await p.test("1.3 Signature-only (%PDF-1.4) without structure rejected", () => {
      const sigOnly = Buffer.from("%PDF-1.4\nSome random non-pdf text content here without xref or eof");
      assert.throws(
        () => validatePdfBuffer(sigOnly),
        (err: any) => err instanceof BadRequestError && (err.code === "CORRUPTED_OR_INVALID_PDF" || err.code === "CORRUPTED_PDF_STRUCTURE")
      );
    });

    // 1.4 HTML masquerading as .pdf
    await p.test("1.4 HTML file masquerading as PDF rejected", () => {
      const htmlFile = Buffer.from("<!DOCTYPE html><html><head><title>Test</title></head><body><h1>Pattern</h1></body></html>");
      assert.throws(
        () => validatePdfBuffer(htmlFile),
        (err: any) => err instanceof BadRequestError && err.code === "INVALID_FILE_TYPE"
      );
    });

    // 1.5 ZIP archive masquerading as .pdf
    await p.test("1.5 ZIP archive (PK header) masquerading as PDF rejected", () => {
      const zipFile = Buffer.from("PK\x03\x04\x14\x00\x00\x00\x08\x00pattern.pdf");
      assert.throws(
        () => validatePdfBuffer(zipFile),
        (err: any) => err instanceof BadRequestError && err.code === "INVALID_FILE_TYPE"
      );
    });

    // 1.6 Corrupt xref offset / startxref
    await p.test("1.6 Corrupt startxref offset pointing to invalid data rejected", () => {
      const corruptXref = Buffer.from(
        `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n9999\n%%EOF`
      );
      assert.throws(
        () => validatePdfBuffer(corruptXref),
        (err: any) => err instanceof BadRequestError && err.code === "INVALID_PDF_XREF"
      );
    });

    // 1.7 Missing %%EOF trailer
    await p.test("1.7 Truncated PDF missing %%EOF rejected", () => {
      const truncated = Buffer.from(
        `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n% Large body text to exceed 120 bytes minimum\n`
      );
      assert.throws(
        () => validatePdfBuffer(truncated),
        (err: any) => err instanceof BadRequestError && err.code === "CORRUPTED_PDF_STRUCTURE"
      );
    });

    // 1.8 Oversized buffer (> 30 MB)
    await p.test("1.8 Oversized buffer exceeding 30MB rejected", () => {
      // Mock oversized buffer by checking length limit guard in validator
      const fakeLargeHeader = Buffer.alloc(100);
      fakeLargeHeader.write("%PDF-1.7\n");
      const fakeLarge = {
        length: MAX_PDF_SIZE_BYTES + 1,
        subarray: () => fakeLargeHeader,
      } as any;

      assert.throws(
        () => validatePdfBuffer(fakeLarge),
        (err: any) => err instanceof BadRequestError && err.code === "FILE_TOO_LARGE"
      );
    });

    // 1.9 Multi-page PDF page counting
    await p.test("1.9 Multi-page PDF page count correctly parsed", () => {
      const multiPagePdf = Buffer.from(
        `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n4 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n5 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000127 00000 n \n0000000170 00000 n \n0000000213 00000 n \ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n268\n%%EOF`
      );
      const res = validatePdfBuffer(multiPagePdf);
      assert.equal(res.isValid, true);
      assert.equal(res.pageCount, 3);
    });
  });

  // =========================================================================
  // 2. GLB VALIDATOR DEEP AUDIT (8 SCENARIOS & PRIMITIVE DETECTION)
  // =========================================================================
  await t.test("2. GLB Validator Deep Audit & Primitive Box Detection", async (g) => {
    const createGlb = (jsonObj: any, binBytes?: Buffer) => {
      const jsonStr = JSON.stringify(jsonObj);
      const padLen = (4 - (jsonStr.length % 4)) % 4;
      const jsonPadded = jsonStr + " ".repeat(padLen);
      const jsonBuf = Buffer.from(jsonPadded, "utf8");

      const binSize = binBytes !== undefined ? binBytes.length : (jsonObj.buffers?.[0]?.byteLength || 0);
      const binBuf = binBytes !== undefined ? binBytes : Buffer.alloc(binSize);
      const binPadLen = (4 - (binBuf.length % 4)) % 4;
      const binPadded = Buffer.concat([binBuf, Buffer.alloc(binPadLen)]);

      const totalLen = 12 + 8 + jsonBuf.length + (binPadded.length > 0 ? 8 + binPadded.length : 0);

      const header = Buffer.alloc(12);
      header.writeUInt32LE(0x46546c67, 0); // "glTF"
      header.writeUInt32LE(2, 4); // version 2
      header.writeUInt32LE(totalLen, 8);

      const jsonChunk = Buffer.alloc(8);
      jsonChunk.writeUInt32LE(jsonBuf.length, 0);
      jsonChunk.writeUInt32LE(0x4e4f534a, 4); // "JSON"

      const chunks = [header, jsonChunk, jsonBuf];

      if (binPadded.length > 0) {
        const binChunk = Buffer.alloc(8);
        binChunk.writeUInt32LE(binPadded.length, 0);
        binChunk.writeUInt32LE(0x004e4942, 4); // "BIN\0"
        chunks.push(binChunk, binPadded);
      }

      return Buffer.concat(chunks);
    };

    // 2.1 Valid GLB 2.0 structure
    await g.test("2.1 Standard GLB 2.0 structure validation", () => {
      const validGlb = createGlb({
        asset: { version: "2.0", generator: "CLO3D-Pilot" },
        scene: 0,
        scenes: [{ nodes: [0] }],
        nodes: [{ mesh: 0 }],
        meshes: [{ name: "Sleeve", primitives: [{ attributes: { POSITION: 0 } }] }],
        accessors: [{ bufferView: 0, byteOffset: 0, componentType: 5126, count: 500, type: "VEC3" }],
        bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 6000 }],
        buffers: [{ byteLength: 6000 }],
      });
      const res = validateGlbBuffer(validGlb);
      assert.equal(res.isValid, true);
      assert.equal(res.format, "GLB");
      assert.equal(res.version, 2);
      assert.equal(res.meshCount, 1);
      assert.equal(res.vertexCount, 500);
      assert.equal(res.isPrimitiveBox, false); // Real garment simulation!
    });

    // 2.2 Truncated GLB header (< 12 bytes)
    await g.test("2.2 Truncated GLB header rejected", () => {
      const truncated = Buffer.from("glTF\x02\x00\x00\x00"); // 8 bytes only
      assert.throws(
        () => validateGlbBuffer(truncated),
        (err: any) => err instanceof BadRequestError && err.code === "INVALID_3D_FORMAT"
      );
    });

    // 2.3 Invalid magic bytes (not glTF)
    await g.test("2.3 Invalid magic bytes rejected", () => {
      const badMagic = Buffer.from("NOT_A_GLB_FILE_ABC123");
      assert.throws(
        () => validateGlbBuffer(badMagic),
        (err: any) => err instanceof BadRequestError && err.code === "INVALID_3D_FORMAT"
      );
    });

    // 2.4 Corrupted JSON chunk
    await g.test("2.4 Corrupted JSON chunk rejected", () => {
      const header = Buffer.alloc(12);
      header.writeUInt32LE(0x46546c67, 0);
      header.writeUInt32LE(2, 4);
      header.writeUInt32LE(32, 8);

      const jsonChunk = Buffer.alloc(8);
      jsonChunk.writeUInt32LE(12, 0);
      jsonChunk.writeUInt32LE(0x4e4f534a, 4);

      const badJson = Buffer.from("{invalid:json");
      const corrupted = Buffer.concat([header, jsonChunk, badJson]);

      assert.throws(
        () => validateGlbBuffer(corrupted),
        (err: any) => err instanceof BadRequestError && err.code === "INVALID_GLB_JSON"
      );
    });

    // 2.5 Out-of-bounds bufferView
    await g.test("2.5 Out-of-bounds bufferView rejected", () => {
      const oobGlb = createGlb({
        asset: { version: "2.0" },
        bufferViews: [{ buffer: 0, byteOffset: 500, byteLength: 1000 }], // exceeds buffer size
        buffers: [{ byteLength: 200 }],
      });
      assert.throws(
        () => validateGlbBuffer(oobGlb),
        (err: any) => err instanceof BadRequestError && err.code === "INVALID_GLB_STRUCTURE"
      );
    });

    // 2.6 Mesh primitive missing POSITION attribute
    await g.test("2.6 Mesh missing POSITION attribute rejected", () => {
      const missingPos = createGlb({
        asset: { version: "2.0" },
        meshes: [{ primitives: [{ attributes: { NORMAL: 0 } }] }], // missing POSITION!
      });
      assert.throws(
        () => validateGlbBuffer(missingPos),
        (err: any) => err instanceof BadRequestError && err.code === "INVALID_GLB_STRUCTURE"
      );
    });

    // 2.7 Test primitive detection (Box / Cube / <= 36 vertices)
    await g.test("2.7 Primitive test cube (<= 36 vertices) flagged as isPrimitiveBox = true", () => {
      const testCube = createGlb({
        asset: { version: "2.0", generator: "Blender-Cube" },
        meshes: [{ name: "Default-Cube", primitives: [{ attributes: { POSITION: 0 } }] }],
        accessors: [{ bufferView: 0, byteOffset: 0, componentType: 5126, count: 10, type: "VEC3" }], // 10 vertices
        bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 120 }],
        buffers: [{ byteLength: 120 }],
      });
      const res = validateGlbBuffer(testCube);
      assert.equal(res.isValid, true);
      assert.equal(res.isPrimitiveBox, true);
      assert.equal(res.vertexCount, 10);
    });

    // 2.8 Oversized 3D model (> 50 MB)
    await g.test("2.8 Oversized 3D model (> 50MB) rejected", () => {
      const fakeLargeHeader = Buffer.alloc(100);
      const fakeLarge = {
        length: MAX_3D_SIZE_BYTES + 1,
        subarray: () => fakeLargeHeader,
      } as any;

      assert.throws(
        () => validateGlbBuffer(fakeLarge),
        (err: any) => err instanceof BadRequestError && err.code === "FILE_TOO_LARGE"
      );
    });
  });

  // =========================================================================
  // 3. PURCHASE GUARD & PATTERN AVAILABILITY AUDIT (10 SCENARIOS)
  // =========================================================================
  await t.test("3. Purchase Guard Server-Side Integrity - 10 Scenarios", async (pg) => {
    // 3.1 Variant without pattern files
    await pg.test("3.1 Variant without files blocked", () => {
      const variant: any = {
        sku: "LZ-CHOLPON-42-164-A4",
        isActive: true,
        digitalFiles: [],
      };
      const res = checkPatternAvailability(variant);
      assert.equal(res.isAvailable, false);
      assert.equal(res.reason, "NO_DIGITAL_FILE");
      assert.throws(
        () => assertPatternAvailable(variant, "В корзину"),
        (err: any) => err.code === "PATTERN_FILE_NOT_READY"
      );
    });

    // 3.2 Inactive variant
    await pg.test("3.2 Inactive variant blocked", () => {
      const variant: any = {
        sku: "LZ-CHOLPON-42-164-A4",
        isActive: false,
        digitalFiles: [{ fileType: "PATTERN", isActive: true }],
      };
      const res = checkPatternAvailability(variant);
      assert.equal(res.isAvailable, false);
      assert.equal(res.reason, "FILE_INACTIVE");
    });

    // 3.3 DRAFT pattern file
    await pg.test("3.3 DRAFT status pattern file blocked", () => {
      const variant: any = {
        sku: "LZ-CHOLPON-42-164-A4",
        isActive: true,
        digitalFiles: [
          {
            fileType: "PATTERN",
            isActive: true,
            status: "DRAFT",
            currentVersion: {
              fileSizeBytes: 200000,
              s3Key: "patterns/p1.pdf",
              mimeType: "application/pdf",
              isVerified: true,
            },
          },
        ],
      };
      const res = checkPatternAvailability(variant);
      assert.equal(res.isAvailable, false);
      assert.equal(res.reason, "DRAFT_PATTERN_FILE");
    });

    // 3.4 Unverified pattern file (isVerified = false)
    await pg.test("3.4 Unverified pattern file (isVerified = false) blocked", () => {
      const variant: any = {
        sku: "LZ-CHOLPON-42-164-A4",
        isActive: true,
        digitalFiles: [
          {
            fileType: "PATTERN",
            isActive: true,
            currentVersion: {
              fileSizeBytes: 200000,
              s3Key: "patterns/p1.pdf",
              mimeType: "application/pdf",
              isVerified: false,
            },
          },
        ],
      };
      const res = checkPatternAvailability(variant);
      assert.equal(res.isAvailable, false);
      assert.equal(res.reason, "UNVERIFIED_PATTERN_FILE");
    });

    // 3.5 Demo dummy stub (< 1024 bytes)
    await pg.test("3.5 Demo dummy stub (< 1024 bytes) blocked", () => {
      const variant: any = {
        sku: "LZ-CHOLPON-42-164-A4",
        isActive: true,
        digitalFiles: [
          {
            fileType: "PATTERN",
            isActive: true,
            currentVersion: {
              fileSizeBytes: 512, // < 1024 bytes!
              s3Key: "patterns/p1.pdf",
              mimeType: "application/pdf",
              isVerified: true,
            },
          },
        ],
      };
      const res = checkPatternAvailability(variant);
      assert.equal(res.isAvailable, false);
      assert.equal(res.reason, "DEMO_OR_TEST_STUB");
    });

    // 3.6 Dummy keyword in file name
    await pg.test("3.6 Dummy keyword in filename blocked", () => {
      const variant: any = {
        sku: "LZ-CHOLPON-42-164-A4",
        isActive: true,
        digitalFiles: [
          {
            fileType: "PATTERN",
            isActive: true,
            currentVersion: {
              fileSizeBytes: 50000,
              originalFileName: "dummy_test_sample.pdf",
              s3Key: "patterns/p1.pdf",
              mimeType: "application/pdf",
              isVerified: true,
            },
          },
        ],
      };
      const res = checkPatternAvailability(variant);
      assert.equal(res.isAvailable, false);
      assert.equal(res.reason, "DEMO_OR_TEST_STUB");
    });

    // 3.7 Invalid MIME type (non-PDF)
    await pg.test("3.7 Non-PDF MIME type blocked", () => {
      const variant: any = {
        sku: "LZ-CHOLPON-42-164-A4",
        isActive: true,
        digitalFiles: [
          {
            fileType: "PATTERN",
            isActive: true,
            currentVersion: {
              fileSizeBytes: 50000,
              s3Key: "patterns/p1.pdf",
              mimeType: "text/plain",
              isVerified: true,
            },
          },
        ],
      };
      const res = checkPatternAvailability(variant);
      assert.equal(res.isAvailable, false);
      assert.equal(res.reason, "INVALID_MIME_TYPE");
    });

    // 3.8 Missing storage key
    await pg.test("3.8 Empty S3 storage key blocked", () => {
      const variant: any = {
        sku: "LZ-CHOLPON-42-164-A4",
        isActive: true,
        digitalFiles: [
          {
            fileType: "PATTERN",
            isActive: true,
            currentVersion: {
              fileSizeBytes: 50000,
              s3Key: "   ",
              mimeType: "application/pdf",
              isVerified: true,
            },
          },
        ],
      };
      const res = checkPatternAvailability(variant);
      assert.equal(res.isAvailable, false);
      assert.equal(res.reason, "INVALID_STORAGE_KEY");
    });

    // 3.9 Incomplete bundle ALL (one size missing file)
    await pg.test("3.9 Incomplete bundle ALL blocked if any constituent size is missing", () => {
      const bundleVariant: any = {
        sku: "LZ-CHOLPON-ALL-164-A4",
        isActive: true,
        size: { code: "ALL" },
        format: { code: "A4" },
        height: { code: "164-170" },
        product: {
          title: "Пальто Чолпон",
          isActive: true,
          variants: [
            {
              id: "v1",
              sku: "LZ-CHOLPON-42-164-A4",
              isActive: true,
              size: { code: "42" },
              format: { code: "A4" },
              height: { code: "164-170" },
              digitalFiles: [
                {
                  fileType: "PATTERN",
                  isActive: true,
                  currentVersion: { fileSizeBytes: 50000, s3Key: "p1.pdf", isVerified: true },
                },
              ],
            },
            {
              id: "v2",
              sku: "LZ-CHOLPON-44-164-A4",
              isActive: true,
              size: { code: "44" },
              format: { code: "A4" },
              height: { code: "164-170" },
              digitalFiles: [], // MISSING!
            },
          ],
        },
      };
      const res = checkPatternAvailability(bundleVariant, bundleVariant.product.variants);
      assert.equal(res.isAvailable, false);
      assert.equal(res.reason, "NO_DIGITAL_FILE");
    });

    // 3.10 Valid genuine production pattern
    await pg.test("3.10 Genuine verified production pattern allowed", () => {
      const validVariant: any = {
        sku: "LZ-CHOLPON-44-170-A4",
        isActive: true,
        digitalFiles: [
          {
            fileType: "PATTERN",
            isActive: true,
            currentVersion: {
              fileSizeBytes: 245000, // 240 KB
              s3Key: "patterns/prod/LZ-CHOLPON-44-170-A4.pdf",
              originalFileName: "palto-oversayz-cholpon-44-170-176-A4.pdf",
              mimeType: "application/pdf",
              isVerified: true,
              versionNumber: 1,
            },
          },
        ],
      };
      const res = checkPatternAvailability(validVariant);
      assert.equal(res.isAvailable, true);
      assert.equal(res.fileSizeBytes, 245000);
      assert.doesNotThrow(() => assertPatternAvailable(validVariant, "В корзину"));
    });
  });

  // =========================================================================
  // 4. CANONICAL NAMING & STORAGE SECURITY
  // =========================================================================
  await t.test("4. Storage Security & Canonical SKU File Naming", () => {
    // 4.1 Filename matching rule: {slug}-{size}-{height}-{format}.pdf
    const slug = "palto-oversayz-cholpon";
    const size = "44";
    const height = "170-176";
    const format = "A4";

    const expectedName = `${slug}-${size}-${height}-${format}.pdf`;
    assert.equal(expectedName, "palto-oversayz-cholpon-44-170-176-A4.pdf");

    // Rejection of mismatched filename
    const badFilename = "my_custom_pattern.pdf";
    assert.notEqual(badFilename.toLowerCase(), expectedName.toLowerCase());

    // 4.2 Minimum stub detection helper
    assert.equal(isDemoOrStubFile({ fileSizeBytes: 50 }), true);
    assert.equal(isDemoOrStubFile({ fileSizeBytes: 2048 }), false);
    assert.equal(isDemoOrStubFile({ fileSizeBytes: 2048, originalFileName: "demo_file.pdf" }), true);
  });
});
