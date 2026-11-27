import { describe, it } from "node:test";
import * as assert from "node:assert";
import * as crypto from "node:crypto";
import {
  validatePdfBuffer,
  validatePatternFormatMatch,
} from "../src/utils/pdf-validator";
import { validateGlbBuffer } from "../src/utils/glb-validator";

function createPdfWithCustomMediaBox(
  pageCount: number,
  widthPt: number,
  heightPt: number,
  extraContent: string = ""
): Buffer {
  let body = "";
  const offsets: number[] = [];
  let cur = 0;

  const header = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  cur += Buffer.byteLength(header, "latin1");

  function addObj(content: string): number {
    const objNum = offsets.length + 1;
    offsets.push(cur);
    const chunk = `${objNum} 0 obj\n${content}\nendobj\n`;
    body += chunk;
    cur += Buffer.byteLength(chunk, "latin1");
    return objNum;
  }

  // 1: Catalog
  addObj("<< /Type /Catalog /Pages 2 0 R >>");

  // Page IDs
  const pageObjIds: number[] = [];
  for (let i = 0; i < pageCount; i++) {
    pageObjIds.push(3 + i);
  }

  // 2: Pages
  const kidsStr = pageObjIds.map((id) => `${id} 0 R`).join(" ");
  addObj(`<< /Type /Pages /Kids [ ${kidsStr} ] /Count ${pageCount} >>`);

  // Pages
  for (let i = 0; i < pageCount; i++) {
    const pageStream = extraContent
      ? `<< /Length ${Buffer.byteLength(extraContent, "latin1")} >>\nstream\n${extraContent}\nendstream`
      : "";
    addObj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [ 0 0 ${widthPt} ${heightPt} ] /Contents [ ] >>\n${pageStream}`
    );
  }

  const startxref = cur;
  const totalObjs = offsets.length + 1;
  let xref = `xref\n0 ${totalObjs}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    xref += off.toString().padStart(10, "0") + " 00000 n \n";
  }

  const trailer = `trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${startxref}\n%%EOF\n`;

  return Buffer.from(header + body + xref + trailer, "latin1");
}

describe("STAGE 8.3: Real Asset Intake & Scale Verification Tests", () => {
  it("1. PDF A4 detection: 595x842 pt is detected as A4", () => {
    const pdfBuf = createPdfWithCustomMediaBox(20, 595.28, 841.89);
    const res = validatePdfBuffer(pdfBuf);
    assert.strictEqual(res.isValid, true);
    assert.strictEqual(res.pageCount, 20);
    assert.strictEqual(res.detectedFormat, "A4");
    assert.ok(res.mediaBox);
    assert.strictEqual(Math.round(res.mediaBox.widthMm), 210);
    assert.strictEqual(Math.round(res.mediaBox.heightMm), 297);
  });

  it("2. PDF Plotter 900 detection: 2551 pt is detected as PLOTTER_900", () => {
    const pdfBuf = createPdfWithCustomMediaBox(1, 2551.18, 8500.0);
    const res = validatePdfBuffer(pdfBuf);
    assert.strictEqual(res.isValid, true);
    assert.strictEqual(res.pageCount, 1);
    assert.strictEqual(res.detectedFormat, "PLOTTER_900");
    assert.ok(res.mediaBox);
    assert.strictEqual(Math.round(res.mediaBox.widthMm), 900);
  });

  it("3. Format Guard: A4 slot rejects Plotter 900 roll file", () => {
    const plotterPdf = createPdfWithCustomMediaBox(1, 2551.18, 8500.0);
    const pdfInfo = validatePdfBuffer(plotterPdf);
    const match = validatePatternFormatMatch("A4", pdfInfo);
    assert.strictEqual(match.matches, false);
    assert.ok(match.reason?.includes("плоттерного"));
  });

  it("4. Format Guard: Plotter slot rejects multi-page A4 file", () => {
    const a4Pdf = createPdfWithCustomMediaBox(18, 595.28, 841.89);
    const pdfInfo = validatePdfBuffer(a4Pdf);
    const match = validatePatternFormatMatch("PLOTTER_900", pdfInfo);
    assert.strictEqual(match.matches, false);
    assert.ok(match.reason?.includes("несколько страниц"));
  });

  it("5. Scale & Calibration Square detection (10x10 cm check)", () => {
    const withSquare = createPdfWithCustomMediaBox(
      15,
      595.28,
      841.89,
      "BT /F1 12 Tf (Контрольный квадрат 10x10 см для проверки масштаба печати 100%) Tj ET"
    );
    const res = validatePdfBuffer(withSquare);
    assert.strictEqual(res.hasCalibrationSquare, true);

    const withoutSquare = createPdfWithCustomMediaBox(15, 595.28, 841.89);
    const resNo = validatePdfBuffer(withoutSquare);
    assert.strictEqual(resNo.hasCalibrationSquare, false);
  });

  it("6. GLB CAD Origin detection: CLO3D / Marvelous Designer / Style3D metadata extraction", () => {
    // Создаем минимальный валидный GLB с asset.generator = 'CLO 7.2.148'
    const gltfJson = {
      asset: { version: "2.0", generator: "CLO 7.2.148 Fashion CAD" },
      buffers: [{ byteLength: 48 }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 48 }],
      accessors: [
        { bufferView: 0, byteOffset: 0, componentType: 5126, count: 4, type: "VEC3" },
      ],
      meshes: [
        {
          name: "Cholpon_Coat_Front",
          primitives: [{ attributes: { POSITION: 0 } }],
        },
      ],
    };
    const jsonStr = JSON.stringify(gltfJson);
    const jsonBytes = Buffer.from(jsonStr, "utf8");
    const paddedJsonLen = Math.ceil(jsonBytes.length / 4) * 4;
    const jsonChunk = Buffer.alloc(paddedJsonLen, 0x20);
    jsonBytes.copy(jsonChunk);

    const binBuf = Buffer.alloc(48, 0);

    const totalLen = 12 + 8 + paddedJsonLen + 8 + 48;
    const glb = Buffer.alloc(totalLen);
    glb.writeUInt32LE(0x46546c67, 0); // "glTF"
    glb.writeUInt32LE(2, 4);
    glb.writeUInt32LE(totalLen, 8);

    glb.writeUInt32LE(paddedJsonLen, 12);
    glb.writeUInt32LE(0x4e4f534a, 16); // "JSON"
    jsonChunk.copy(glb, 20);

    const binOffset = 20 + paddedJsonLen;
    glb.writeUInt32LE(48, binOffset);
    glb.writeUInt32LE(0x004e4942, binOffset + 4); // "BIN\0"
    binBuf.copy(glb, binOffset + 8);

    const res = validateGlbBuffer(glb);
    assert.strictEqual(res.isValid, true);
    assert.strictEqual(res.generator, "CLO 7.2.148 Fashion CAD");
    assert.strictEqual(res.isGarmentOrigin, true);
    assert.strictEqual(res.format, "GLB");
  });

  it("7. Live HTTP API: Admin scale verification toggle (PATCH /verify)", async () => {
    // 1. Авторизация администратора Адилета
    const loginRes = await fetch("http://127.0.0.1:4000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@lekalojiide.com", password: "AdminPassword123!" }),
    });
    assert.strictEqual(loginRes.status, 200);
    const loginData = (await loginRes.json()) as any;
    const token = loginData.data?.accessToken;
    assert.ok(token, "Admin access token required");

    // 2. Получение ID варианта CHOLPON-42-164-170-A4
    const prodRes = await fetch("http://127.0.0.1:4000/api/v1/catalog/products/palto-oversayz-cholpon");
    assert.strictEqual(prodRes.status, 200);
    const prodData = (await prodRes.json()) as any;
    const variant = prodData.data.variants.find((v: any) => v.sku === "CHOLPON-42-164-170-A4");
    assert.ok(variant, "Target variant CHOLPON-42-164-170-A4 must exist");
    const variantId = variant.variantId || variant.id;

    // 3. Загрузка временного тестового файла с калибровочным квадратом 10x10
    const testPdf = createPdfWithCustomMediaBox(
      15,
      595.28,
      841.89,
      "BT /F1 12 Tf (Контрольный квадрат 10x10 см) Tj ET"
    );
    const uploadRes = await fetch("http://127.0.0.1:4000/api/v1/admin/storage/upload-pattern", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        variantId,
        productId: prodData.data.id,
        fileName: "palto-oversayz-cholpon-42-164-170-A4.pdf",
        fileBase64: testPdf.toString("base64"),
        changelog: "Тестовая загрузка для проверки процесса верификации",
      }),
    });
    assert.strictEqual(uploadRes.status, 201);
    const uploadData = (await uploadRes.json()) as any;
    const versionId = uploadData.data.versionId;
    assert.ok(versionId, "FileVersion ID must be returned");

    // 4. Отзыв верификации администратором (isVerified = false)
    const unverifyRes = await fetch(
      `http://127.0.0.1:4000/api/v1/admin/storage/variants/${variantId}/files/${versionId}/verify`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          isVerified: false,
          verificationNote: "Требуется проверка контрольного квадрата 10x10 конструктором",
        }),
      }
    );
    assert.strictEqual(unverifyRes.status, 200);
    const unverifyData = (await unverifyRes.json()) as any;
    assert.strictEqual(unverifyData.data.isVerified, false);
    assert.strictEqual(unverifyData.data.readinessStatus, "NO_FILES");

    // 5. Подтверждение верификации администратором (isVerified = true)
    const verifyRes = await fetch(
      `http://127.0.0.1:4000/api/v1/admin/storage/variants/${variantId}/files/${versionId}/verify`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          isVerified: true,
          verificationNote: "Масштаб 100% и калибровочный квадрат 10x10 см подтверждены",
        }),
      }
    );
    assert.strictEqual(verifyRes.status, 200);
    const verifyData = (await verifyRes.json()) as any;
    assert.strictEqual(verifyData.data.isVerified, true);
    assert.strictEqual(verifyData.data.readinessStatus, "PARTIALLY_PREPARED");

    // 6. Удаление тестовой версии для сохранения чистоты базы
    const delRes = await fetch(
      `http://127.0.0.1:4000/api/v1/admin/storage/variants/${variantId}/files/${versionId}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    assert.strictEqual(delRes.status, 200);
  });
});
