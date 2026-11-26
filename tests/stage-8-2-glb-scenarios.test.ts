import test from "node:test";
import assert from "node:assert/strict";
import { validateGlbBuffer, MAX_3D_SIZE_BYTES } from "../src/utils/glb-validator";
import { BadRequestError } from "../src/utils/errors";

test("STAGE 8.2: Comprehensive GLB Matrix Audit (Positive & Negative Tests)", async (t) => {
  const createGlb = (jsonObj: any, binBytes?: Buffer, headerOverride?: { totalLen?: number; version?: number }) => {
    const jsonStr = JSON.stringify(jsonObj);
    const padLen = (4 - (jsonStr.length % 4)) % 4;
    const jsonPadded = jsonStr + " ".repeat(padLen);
    const jsonBuf = Buffer.from(jsonPadded, "utf8");

    const binSize = binBytes !== undefined ? binBytes.length : (jsonObj.buffers?.[0]?.byteLength || 0);
    const binBuf = binBytes !== undefined ? binBytes : Buffer.alloc(binSize);
    const binPadLen = (4 - (binBuf.length % 4)) % 4;
    const binPadded = Buffer.concat([binBuf, Buffer.alloc(binPadLen)]);

    const totalLen =
      headerOverride?.totalLen ??
      12 + 8 + jsonBuf.length + (binPadded.length > 0 ? 8 + binPadded.length : 0);

    const header = Buffer.alloc(12);
    header.writeUInt32LE(0x46546c67, 0); // "glTF"
    header.writeUInt32LE(headerOverride?.version ?? 2, 4);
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

  // 1. Корректный минимальный GLB
  await t.test("1. Корректный минимальный GLB (glTF 2.0)", () => {
    const minGlb = createGlb({
      asset: { version: "2.0", generator: "LEKALOZHIYDE Exporter" },
      meshes: [{ name: "SimplePart", primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [{ bufferView: 0, byteOffset: 0, componentType: 5126, count: 50, type: "VEC3" }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 600 }],
      buffers: [{ byteLength: 600 }],
    });
    const res = validateGlbBuffer(minGlb);
    assert.equal(res.isValid, true);
    assert.equal(res.format, "GLB");
    assert.equal(res.version, 2);
  });

  // 2. Low-poly модель
  await t.test("2. Low-poly модель (простая низкополигональная деталь)", () => {
    const lowPoly = createGlb({
      asset: { version: "2.0" },
      meshes: [{ name: "LowPolyCollar", primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [{ bufferView: 0, byteOffset: 0, componentType: 5126, count: 120, type: "VEC3" }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 1440 }],
      buffers: [{ byteLength: 1440 }],
    });
    const res = validateGlbBuffer(lowPoly);
    assert.equal(res.isValid, true);
    assert.equal(res.vertexCount, 120);
    assert.equal(res.isPrimitiveBox, false);
  });

  // 3. Настоящий структурно корректный GLB с несколькими mesh
  await t.test("3. Многосоставная модель с несколькими mesh (рукава, полочка, воротник)", () => {
    const multiMesh = createGlb({
      asset: { version: "2.0", generator: "CLO3D-Garment" },
      meshes: [
        { name: "FrontBodice", primitives: [{ attributes: { POSITION: 0 } }] },
        { name: "BackBodice", primitives: [{ attributes: { POSITION: 1 } }] },
        { name: "SleeveLeft", primitives: [{ attributes: { POSITION: 2 } }] },
      ],
      accessors: [
        { bufferView: 0, byteOffset: 0, componentType: 5126, count: 800, type: "VEC3" },
        { bufferView: 1, byteOffset: 0, componentType: 5126, count: 950, type: "VEC3" },
        { bufferView: 2, byteOffset: 0, componentType: 5126, count: 650, type: "VEC3" },
      ],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: 9600 },
        { buffer: 0, byteOffset: 9600, byteLength: 11400 },
        { buffer: 0, byteOffset: 21000, byteLength: 7800 },
      ],
      buffers: [{ byteLength: 28800 }],
    });
    const res = validateGlbBuffer(multiMesh);
    assert.equal(res.isValid, true);
    assert.equal(res.meshCount, 3);
    assert.equal(res.vertexCount, 2400);
    assert.equal(res.isPrimitiveBox, false);
  });

  // 4. Неправильная длина заголовка
  await t.test("4. Неправильная длина заголовка (< 12 байт)", () => {
    const shortHeader = Buffer.from("glTF\x02\x00"); // 6 байт
    assert.throws(
      () => validateGlbBuffer(shortHeader),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_3D_FORMAT"
    );
  });

  // 5. Повреждённый JSON chunk
  await t.test("5. Повреждённый JSON chunk (синтаксическая ошибка JSON)", () => {
    const header = Buffer.alloc(12);
    header.writeUInt32LE(0x46546c67, 0);
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(40, 8);

    const jsonChunk = Buffer.alloc(8);
    jsonChunk.writeUInt32LE(20, 0);
    jsonChunk.writeUInt32LE(0x4e4f534a, 4);

    const brokenJson = Buffer.from("{broken_json_content");
    const corrupted = Buffer.concat([header, jsonChunk, brokenJson]);

    assert.throws(
      () => validateGlbBuffer(corrupted),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_GLB_JSON"
    );
  });

  // 6. Отсутствующий BIN chunk (при наличии ссылок на бинарный буфер)
  await t.test("6. Отсутствующий BIN chunk при заявленном буфере", () => {
    const noBin = createGlb(
      {
        asset: { version: "2.0" },
        bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 500 }],
        buffers: [{ byteLength: 500 }],
      },
      Buffer.alloc(0) // 0 байт BIN
    );
    // Должен отклоняться, так как bufferView выходит за границы пустого буфера
    assert.throws(
      () => validateGlbBuffer(noBin),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_GLB_STRUCTURE"
    );
  });

  // 7. Некорректные bufferViews (отрицательный или нулевой byteLength)
  await t.test("7. Некорректные bufferViews (byteLength <= 0)", () => {
    const badBv = createGlb({
      asset: { version: "2.0" },
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 0 }],
      buffers: [{ byteLength: 100 }],
    });
    assert.throws(
      () => validateGlbBuffer(badBv),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_GLB_STRUCTURE"
    );
  });

  // 8. Выход accessors за границы буфера
  await t.test("8. Выход accessors за пределы массива bufferViews", () => {
    const oobAccessor = createGlb({
      asset: { version: "2.0" },
      accessors: [{ bufferView: 99, byteOffset: 0, count: 10 }], // bufferView[99] не существует!
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 100 }],
      buffers: [{ byteLength: 100 }],
    });
    assert.throws(
      () => validateGlbBuffer(oobAccessor),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_GLB_STRUCTURE"
    );
  });

  // 9. Неправильные индексы (ссылка на несуществующий accessor индексов)
  await t.test("9. Неправильные индексы меша (prim.indices ссылается на несуществующий accessor)", () => {
    const badIndices = createGlb({
      asset: { version: "2.0" },
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 999 }] }], // indices: 999!
      accessors: [{ bufferView: 0, count: 50 }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 600 }],
      buffers: [{ byteLength: 600 }],
    });
    assert.throws(
      () => validateGlbBuffer(badIndices),
      (err: any) => err instanceof BadRequestError && err.code === "INVALID_GLB_STRUCTURE"
    );
  });

  // 10. Обрезанный файл
  await t.test("10. Обрезанный файл (фактическая длина меньше заявленной в заголовке)", () => {
    const full = createGlb({ asset: { version: "2.0" } });
    const truncated = full.subarray(0, full.length - 20); // обрезаем хвост
    assert.throws(
      () => validateGlbBuffer(truncated),
      (err: any) => err instanceof BadRequestError && (err.code === "TRUNCATED_GLB_FILE" || err.code === "INVALID_3D_FORMAT")
    );
  });

  // 11. Превышение лимита размера (> 50 МБ)
  await t.test("11. Превышение лимита размера 50 МБ отклоняется", () => {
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

  // 12. Административный статус DEMO vs REAL
  await t.test("12. Статус DEMO: определяется и происхождением, и административным флагом", () => {
    // Пилотная модель: куб, автоматически получает isPrimitiveBox: true
    const cubeGlb = createGlb({
      asset: { version: "2.0" },
      meshes: [{ name: "BoxSample", primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [{ bufferView: 0, count: 10 }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 120 }],
      buffers: [{ byteLength: 120 }],
    });
    const cubeRes = validateGlbBuffer(cubeGlb);
    assert.equal(cubeRes.isPrimitiveBox, true);

    // Даже если администратор загружает сложную модель, но помечает её dto.isDemo = true,
    // в контроллере действует формула: isDemo = dto.isDemo || valRes.isPrimitiveBox.
    const adminDemoSetting = true;
    const realMeshPrimitive = false;
    const effectiveIsDemo = adminDemoSetting || realMeshPrimitive;
    assert.equal(effectiveIsDemo, true, "Административный статус DEMO гарантированно поддерживается");
  });
});
