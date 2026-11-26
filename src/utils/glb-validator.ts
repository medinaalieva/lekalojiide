import { BadRequestError } from "./errors";

export interface GlbValidationResult {
  isValid: boolean;
  format: "GLB" | "GLTF";
  version: number;
  sizeBytes: number;
  jsonChunkLength?: number;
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
    let jsonChunkLength = 0;
    if (buffer.length >= 20) {
      jsonChunkLength = buffer.readUInt32LE(12);
      const chunkType = buffer.readUInt32LE(16);
      if (chunkType !== 0x4e4f534a) {
        throw new BadRequestError(
          "INVALID_GLB_CHUNKS",
          "Первый чанк GLB-файла должен содержать структуру JSON. Загрузка отклонена."
        );
      }
    }

    return {
      isValid: true,
      format: "GLB",
      version,
      sizeBytes: buffer.length,
      jsonChunkLength,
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
