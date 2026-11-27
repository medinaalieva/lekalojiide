import { BadRequestError } from "./errors";

export interface GlbValidationResult {
  isValid: boolean;
  format: "GLB" | "GLTF";
  version: number;
  sizeBytes: number;
  jsonChunkLength?: number;
  binChunkLength?: number;
  meshCount?: number;
  vertexCount?: number;
  materialCount?: number;
  isPrimitiveBox?: boolean;
  generator?: string;
  hasTextures?: boolean;
  isGarmentOrigin?: boolean;
}

export const MAX_3D_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
export const ALLOWED_3D_EXTENSIONS = [".glb", ".gltf"];
export const ALLOWED_3D_MIME_TYPES = [
  "model/gltf-binary",
  "model/gltf+json",
  "application/octet-stream", // Часто браузеры отправляют GLB как octet-stream
];

/**
 * Валидатор бинарных 3D-моделей GLB и glTF (Khronos Group 2.0).
 * Проверяет подлинность структуры без слепого доверия MIME-типу клиента.
 */
export function validateGlbBuffer(buffer: Buffer): GlbValidationResult {
  if (!buffer || buffer.length === 0) {
    throw new BadRequestError("EMPTY_FILE", "Файл 3D-модели пуст (0 байт). Загрузка отклонена.");
  }

  if (buffer.length > MAX_3D_SIZE_BYTES) {
    throw new BadRequestError(
      "FILE_TOO_LARGE",
      `Размер 3D-модели (${Math.round(buffer.length / 1024 / 1024)} МБ) превышает допустимый лимит 50 МБ.`
    );
  }

  const first16 = buffer.subarray(0, 16);
  const first16Str = first16.toString("ascii").toLowerCase();

  // 1. Защита от подмены вредоносными файлами: HTML, скрипты, архивы, исполняемый код
  if (
    first16Str.startsWith("<!doctype") ||
    first16Str.startsWith("<html") ||
    first16Str.startsWith("<?xml") ||
    first16Str.startsWith("<script") ||
    first16Str.startsWith("<body") ||
    first16Str.startsWith("<!--")
  ) {
    throw new BadRequestError(
      "INVALID_3D_FILE",
      "Обнаружен HTML/XML веб-документ под видом 3D-модели. Загрузка отклонена."
    );
  }

  // ZIP-архив (PK\x03\x04)
  if (first16.length >= 2 && first16[0] === 0x50 && first16[1] === 0x4b) {
    throw new BadRequestError(
      "INVALID_3D_FILE",
      "Обнаружен ZIP-архив под расширением 3D-модели. Загружайте скомпилированный GLB-файл."
    );
  }

  // MZ / PE executable
  if (first16.length >= 2 && first16[0] === 0x4d && first16[1] === 0x5a) {
    throw new BadRequestError(
      "INVALID_3D_FILE",
      "Обнаружен исполняемый файл Windows (MZ/PE). Загрузка строго запрещена."
    );
  }

  // Linux ELF
  if (
    first16.length >= 4 &&
    first16[0] === 0x7f &&
    first16[1] === 0x45 &&
    first16[2] === 0x4c &&
    first16[3] === 0x46
  ) {
    throw new BadRequestError(
      "INVALID_3D_FILE",
      "Обнаружен исполняемый файл Linux (ELF). Загрузка строго запрещена."
    );
  }

  // 2. Проверка сигнатуры бинарного формата GLB (Binary glTF 2.0)
  // GLB Header: 12 bytes
  // - 0..3: magic = 0x46546C67 ("glTF")
  // - 4..7: version = 2
  // - 8..11: length = total length
  if (buffer.length >= 12 && buffer[0] === 0x67 && buffer[1] === 0x6c && buffer[2] === 0x54 && buffer[3] === 0x46) {
    const version = buffer.readUInt32LE(4);
    const declaredLength = buffer.readUInt32LE(8);

    if (version !== 2) {
      throw new BadRequestError(
        "UNSUPPORTED_GLTF_VERSION",
        `Поддерживается только glTF версии 2.0 (получена версия ${version}). Экспортируйте GLB в формате glTF 2.0 из CLO3D.`
      );
    }

    if (declaredLength > buffer.length + 8) { // Небольшой допуск на паддинг
      throw new BadRequestError(
        "TRUNCATED_GLB_FILE",
        "Файл GLB повреждён или загружен не полностью (размер заголовка превышает фактический объём данных)."
      );
    }

    // Проверяем первый чанк: должен быть JSON (0x4E4F534A)
    if (buffer.length < 20) {
      throw new BadRequestError(
        "INVALID_GLB_CHUNKS",
        "Файл GLB повреждён: отсутствует заголовок первого чанка (JSON)."
      );
    }

    const jsonChunkLength = buffer.readUInt32LE(12);
    const chunkType = buffer.readUInt32LE(16);
    if (chunkType !== 0x4e4f534a) {
      throw new BadRequestError(
        "INVALID_GLB_CHUNKS",
        "Первый чанк GLB-файла должен содержать структуру JSON (0x4E4F534A). Загрузка отклонена."
      );
    }

    if (20 + jsonChunkLength > buffer.length) {
      throw new BadRequestError(
        "TRUNCATED_GLB_FILE",
        "JSON-чанк GLB-файла обрезан или его длина превышает размер файла."
      );
    }

    // Парсим и валидируем glTF JSON спецификацию
    const jsonChunkData = buffer.subarray(20, 20 + jsonChunkLength).toString("utf8");
    let gltf: any;
    try {
      gltf = JSON.parse(jsonChunkData);
    } catch {
      throw new BadRequestError(
        "INVALID_GLB_JSON",
        "JSON-метаданные GLB-файла повреждены и не могут быть распарсены."
      );
    }

    if (!gltf || typeof gltf !== "object") {
      throw new BadRequestError("INVALID_GLB_JSON", "Корень glTF спецификации должен быть объектом.");
    }

    if (!gltf.asset || typeof gltf.asset.version !== "string" || !gltf.asset.version.startsWith("2.")) {
      throw new BadRequestError(
        "UNSUPPORTED_GLTF_VERSION",
        `В спецификации glTF указана неподдерживаемая версия: ${gltf?.asset?.version || "отсутствует"}. Ожидается glTF 2.0.`
      );
    }

    // Проверяем второй чанк (BIN chunk), если файл содержит бинарные буферы
    // Чанки выровнены по 4 байта
    const paddedJsonLength = Math.ceil(jsonChunkLength / 4) * 4;
    const binChunkOffset = 20 + paddedJsonLength;
    let binChunkLength = 0;

    if (binChunkOffset + 8 <= buffer.length) {
      binChunkLength = buffer.readUInt32LE(binChunkOffset);
      const binType = buffer.readUInt32LE(binChunkOffset + 4);
      if (binType !== 0x004e4942) { // "BIN\0"
        throw new BadRequestError(
          "INVALID_GLB_CHUNKS",
          "Второй чанк GLB-файла должен иметь тип BIN (0x004E4942)."
        );
      }
      if (binChunkOffset + 8 + binChunkLength > buffer.length + 4) {
        throw new BadRequestError(
          "TRUNCATED_GLB_FILE",
          "Бинарный чанк (BIN) GLB-файла обрезан."
        );
      }
    }

    // Проверка целостности графа связей: bufferViews, accessors, meshes
    const bufferViews = Array.isArray(gltf.bufferViews) ? gltf.bufferViews : [];
    const accessors = Array.isArray(gltf.accessors) ? gltf.accessors : [];
    const meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
    const materials = Array.isArray(gltf.materials) ? gltf.materials : [];

    // 1. Валидация bufferViews
    if (bufferViews.length > 0 && binChunkLength === 0) {
      throw new BadRequestError(
        "INVALID_GLB_STRUCTURE",
        "В GLB-файле объявлены bufferViews, но отсутствует обязательный бинарный чанк данных (BIN)."
      );
    }

    const totalBinSize = binChunkLength;
    for (let i = 0; i < bufferViews.length; i++) {
      const bv = bufferViews[i];
      if (typeof bv.byteLength !== "number" || bv.byteLength <= 0) {
        throw new BadRequestError("INVALID_GLB_STRUCTURE", `bufferView[${i}] имеет некорректный byteLength.`);
      }
      const offset = bv.byteOffset || 0;
      if (offset + bv.byteLength > totalBinSize + 8) {
        throw new BadRequestError(
          "INVALID_GLB_STRUCTURE",
          `bufferView[${i}] выходит за пределы бинарного буфера (${offset + bv.byteLength} > ${totalBinSize}).`
        );
      }
    }

    // 2. Валидация accessors
    for (let i = 0; i < accessors.length; i++) {
      const acc = accessors[i];
      if (typeof acc.count !== "number" || acc.count <= 0) {
        throw new BadRequestError("INVALID_GLB_STRUCTURE", `accessor[${i}] имеет некорректный count (${acc.count}).`);
      }
      if (acc.bufferView !== undefined && (acc.bufferView < 0 || acc.bufferView >= bufferViews.length)) {
        throw new BadRequestError(
          "INVALID_GLB_STRUCTURE",
          `accessor[${i}] ссылается на несуществующий bufferView[${acc.bufferView}].`
        );
      }
    }

    // 3. Валидация meshes & primitives
    let totalVertices = 0;
    let isPrimitiveBox = false;

    if (meshes.length > 0) {
      for (let m = 0; m < meshes.length; m++) {
        const mesh = meshes[m];
        if (!Array.isArray(mesh.primitives) || mesh.primitives.length === 0) {
          throw new BadRequestError("INVALID_GLB_STRUCTURE", `mesh[${m}] не содержит примитивов геометрии.`);
        }
        for (let p = 0; p < mesh.primitives.length; p++) {
          const prim = mesh.primitives[p];
          if (!prim.attributes || typeof prim.attributes !== "object") {
            throw new BadRequestError("INVALID_GLB_STRUCTURE", `mesh[${m}].primitive[${p}] не содержит атрибутов геометрии.`);
          }
          if (prim.attributes.POSITION === undefined) {
            throw new BadRequestError("INVALID_GLB_STRUCTURE", `mesh[${m}].primitive[${p}] не содержит обязательного атрибута POSITION.`);
          }
          const posIdx = prim.attributes.POSITION;
          if (typeof posIdx !== "number" || posIdx < 0 || posIdx >= accessors.length) {
            throw new BadRequestError(
              "INVALID_GLB_STRUCTURE",
              `mesh[${m}].primitive[${p}] ссылается на несуществующий POSITION accessor[${posIdx}].`
            );
          }
          totalVertices += accessors[posIdx].count;

          if (prim.indices !== undefined && (prim.indices < 0 || prim.indices >= accessors.length)) {
            throw new BadRequestError(
              "INVALID_GLB_STRUCTURE",
              `mesh[${m}].primitive[${p}] ссылается на несуществующий indices accessor[${prim.indices}].`
            );
          }
          if (prim.material !== undefined && (prim.material < 0 || prim.material >= materials.length)) {
            throw new BadRequestError(
              "INVALID_GLB_STRUCTURE",
              `mesh[${m}].primitive[${p}] ссылается на несуществующий material[${prim.material}].`
            );
          }
        }
      }

      // Определение тестового примитива/куба (куб имеет <= 36 вершин или имя "Cube"/"Box")
      const firstMeshName = (meshes[0]?.name || "").toLowerCase();
      if (totalVertices <= 36 || firstMeshName.includes("cube") || firstMeshName.includes("box")) {
        isPrimitiveBox = true;
      }
    }

    const generator = typeof gltf.asset?.generator === "string" ? gltf.asset.generator : undefined;
    const hasTextures = Array.isArray(gltf.textures) && gltf.textures.length > 0;
    const genLower = (generator || "").toLowerCase();
    const isGarmentOrigin =
      genLower.includes("clo") ||
      genLower.includes("marvelous") ||
      genLower.includes("style3d") ||
      genLower.includes("linctex") ||
      genLower.includes("browzwear") ||
      genLower.includes("optitex");

    return {
      isValid: true,
      format: "GLB",
      version,
      sizeBytes: buffer.length,
      jsonChunkLength,
      binChunkLength,
      meshCount: meshes.length,
      vertexCount: totalVertices,
      materialCount: materials.length,
      isPrimitiveBox,
      generator,
      hasTextures,
      isGarmentOrigin,
    };
  }

  // 3. Альтернативно: проверка текстового формата glTF (JSON)
  try {
    const textStart = buffer.subarray(0, Math.min(buffer.length, 1024)).toString("utf8").trim();
    if (textStart.startsWith("{")) {
      const parsed = JSON.parse(buffer.toString("utf8"));
      if (parsed?.asset?.version) {
        return {
          isValid: true,
          format: "GLTF",
          version: parseFloat(parsed.asset.version) || 2,
          sizeBytes: buffer.length,
        };
      }
    }
  } catch {
    // Не является валидным JSON
  }

  throw new BadRequestError(
    "INVALID_3D_FORMAT",
    "Файл не является валидной 3D-моделью GLB или glTF 2.0. Пожалуйста, экспортируйте стандартный бинарный GLB из CLO3D/Style3D."
  );
}
