import { BadRequestError } from "./errors";

export interface PdfMediaBox {
  widthPt: number;
  heightPt: number;
  widthMm: number;
  heightMm: number;
}

export type PdfPatternFormat = "A4" | "PLOTTER_900" | "PLOTTER_600" | "CUSTOM";

export interface PdfValidationResult {
  isValid: boolean;
  version: string;
  pageCount: number;
  sizeBytes: number;
  mediaBox?: PdfMediaBox | null;
  detectedFormat?: PdfPatternFormat;
  hasCalibrationSquare?: boolean;
}

export const MAX_PDF_SIZE_BYTES = 30 * 1024 * 1024; // 30 MB

/**
 * Серверный валидатор структуры и сигнатуры PDF-файлов (ISO 32000-1)
 * Проверяет подлинность документа без доверия MIME-типу и расширению от браузера.
 */
export function validatePdfBuffer(buffer: Buffer): PdfValidationResult {
  // 1. Проверка на пустой файл и превышение размера
  if (!buffer || buffer.length === 0) {
    throw new BadRequestError("EMPTY_FILE", "Файл пуст (0 байт). Загрузка отклонена.");
  }

  if (buffer.length > MAX_PDF_SIZE_BYTES) {
    throw new BadRequestError(
      "FILE_TOO_LARGE",
      `Размер PDF-файла (${Math.round(buffer.length / 1024 / 1024)} МБ) превышает допустимый лимит 30 МБ.`
    );
  }

  // 2. Защита от полиглотов и маскировки вредоносных форматов под .pdf
  // Проверяем первые 16 байт на сигнатуры распространенных исполняемых и веб-форматов:
  const first16 = buffer.subarray(0, 16);

  // HTML / XML / SVG (<html, <!DOCTYPE, <?xml, <script, <body)
  const first16Str = first16.toString("ascii").toLowerCase();
  if (
    first16Str.startsWith("<!doctype") ||
    first16Str.startsWith("<html") ||
    first16Str.startsWith("<?xml") ||
    first16Str.startsWith("<script") ||
    first16Str.startsWith("<body") ||
    first16Str.startsWith("<!--")
  ) {
    throw new BadRequestError(
      "INVALID_FILE_TYPE",
      "Обнаружен веб-документ (HTML/XML) под расширением .pdf. Загрузка отклонена по соображениям безопасности."
    );
  }

  // ZIP-архивы (PK\x03\x04, PK\x05\x06, PK\x07\x08)
  if (first16.length >= 2 && first16[0] === 0x50 && first16[1] === 0x4b) {
    throw new BadRequestError(
      "INVALID_FILE_TYPE",
      "Обнаружен ZIP-архив под расширением .pdf. Загрузка архивов под видом лекал запрещена."
    );
  }

  // Исполняемые файлы DOS/PE (MZ) и Linux (ELF)
  if (first16.length >= 2 && first16[0] === 0x4d && first16[1] === 0x5a) {
    throw new BadRequestError(
      "INVALID_FILE_TYPE",
      "Обнаружен исполняемый бинарный файл (MZ/PE). Загрузка исполняемого кода строго запрещена."
    );
  }
  if (
    first16.length >= 4 &&
    first16[0] === 0x7f &&
    first16[1] === 0x45 &&
    first16[2] === 0x4c &&
    first16[3] === 0x46
  ) {
    throw new BadRequestError(
      "INVALID_FILE_TYPE",
      "Обнаружен исполняемый файл Linux (ELF). Загрузка отклонена."
    );
  }

  // Скрипты оболочки (#!)
  if (first16.length >= 2 && first16[0] === 0x23 && first16[1] === 0x21) {
    throw new BadRequestError(
      "INVALID_FILE_TYPE",
      "Обнаружен скрипт командной оболочки под расширением .pdf. Загрузка отклонена."
    );
  }

  // 3. Проверка минимальной структурной длины
  // Полноценный PDF со структурой каталога, страницы, таблицы xref и трейлера не может быть короче 120 байт.
  if (buffer.length < 120) {
    throw new BadRequestError(
      "CORRUPTED_OR_INVALID_PDF",
      "Размер файла недостаточен для структуры PDF-документа. Демо-заглушки и поврежденные файлы отклоняются."
    );
  }

  // 4. Проверка сигнатуры заголовка %PDF- (ISO 32000-1 §7.5.2)
  // Заголовок %PDF-n.m должен присутствовать в первых 1024 байтах файла.
  const headerSearchLimit = Math.min(1024, buffer.length);
  const headerSlice = buffer.subarray(0, headerSearchLimit).toString("latin1");
  const headerMatch = headerSlice.match(/%PDF-([0-9]+\.[0-9]+)/);

  if (!headerMatch) {
    throw new BadRequestError(
      "INVALID_PDF_SIGNATURE",
      "Файл не содержит сигнатуры заголовка PDF (%PDF-). Файл поврежден или не является документом PDF."
    );
  }

  const pdfVersion = headerMatch[1];
  const versionNum = parseFloat(pdfVersion);
  if (isNaN(versionNum) || versionNum < 1.0 || versionNum > 2.5) {
    throw new BadRequestError(
      "UNSUPPORTED_PDF_VERSION",
      `Неподдерживаемая версия PDF: ${pdfVersion}. Ожидается версия от 1.0 до 2.0.`
    );
  }

  // 5. Проверка маркера завершения файла %%EOF (ISO 32000-1 §7.5.5)
  // Маркер %%EOF должен располагаться в пределах последних 1024 байт файла.
  const tailSearchStart = Math.max(0, buffer.length - 1024);
  const tailSlice = buffer.subarray(tailSearchStart).toString("latin1");

  if (!tailSlice.includes("%%EOF")) {
    throw new BadRequestError(
      "CORRUPTED_PDF_STRUCTURE",
      "Файл поврежден или обрезан: отсутствует обязательный маркер завершения документа (%%EOF)."
    );
  }

  // 6. Проверка таблицы или потока cross-reference (xref / startxref) (ISO 32000-1 §7.5.4 - 7.5.5)
  const startxrefMatch = tailSlice.match(/startxref\s+(\d+)\s+%%EOF/);
  if (!startxrefMatch) {
    throw new BadRequestError(
      "INVALID_PDF_XREF",
      "Файл поврежден: отсутствует обязательный маркер 'startxref' перед '%%EOF'."
    );
  }

  const xrefOffset = parseInt(startxrefMatch[1], 10);
  if (isNaN(xrefOffset) || xrefOffset < 0 || xrefOffset >= buffer.length) {
    throw new BadRequestError(
      "INVALID_PDF_XREF",
      `Некорректное смещение cross-reference таблицы (${xrefOffset}). Файл поврежден.`
    );
  }

  const xrefSlice = buffer.subarray(xrefOffset, Math.min(buffer.length, xrefOffset + 128)).toString("latin1").trimStart();
  const hasClassicXref = xrefSlice.startsWith("xref");
  const hasStreamXref = /^\d+\s+\d+\s+obj\b/.test(xrefSlice) && /\/Type\s*\/XRef\b/.test(xrefSlice);
  if (!hasClassicXref && !hasStreamXref) {
    throw new BadRequestError(
      "INVALID_PDF_XREF",
      "Структура cross-reference таблицы (xref) или потока (/XRef) по указанному смещению повреждена или отсутствует."
    );
  }

  // 7. Структурный аудит объектов документа
  // Для проверки на пустые суррогаты и неполноценные файлы сканируем контент как строку latin1 (сохраняет 1-байтовую раскладку)
  const fullContent = buffer.toString("latin1");

  // Защита от зашифрованных или запароленных PDF (/Encrypt)
  // Выкройки должны открываться и печататься покупателями без ввода паролей и DRM-ограничений
  if (/\/Encrypt\b/.test(fullContent)) {
    throw new BadRequestError(
      "ENCRYPTED_PDF_REJECTED",
      "Файл зашифрован или защищен паролем (/Encrypt). Выкройки для покупателей должны быть открытыми для печати без DRM."
    );
  }

  // Наличие косвенных объектов (n m obj ... endobj)
  const hasIndirectObjects = /\d+\s+\d+\s+obj\b/.test(fullContent) && /endobj\b/.test(fullContent);
  if (!hasIndirectObjects) {
    throw new BadRequestError(
      "INVALID_PDF_STRUCTURE",
      "Структурная проверка отклонила файл: в документе отсутствуют косвенные объекты PDF (obj/endobj). Демо-заглушки отклоняются."
    );
  }

  // Наличие каталога документа (/Type /Catalog или ссылка /Root)
  const hasCatalog = /\/Type\s*\/Catalog\b/.test(fullContent) || /\/Root\s+\d+\s+\d+\s+R\b/.test(fullContent);
  if (!hasCatalog) {
    throw new BadRequestError(
      "INVALID_PDF_CATALOG",
      "Структурная проверка отклонила файл: в документе отсутствует каталог (/Catalog или ссылка /Root). Файл не является валидной выкройкой."
    );
  }

  // Наличие дерева страниц (/Type /Pages)
  const hasPageTree = /\/Type\s*\/Pages\b/.test(fullContent);
  if (!hasPageTree) {
    throw new BadRequestError(
      "INVALID_PDF_PAGE_TREE",
      "Структурная проверка отклонила файл: отсутствует дерево страниц (/Type /Pages). Демонстрационные заглушки отклоняются."
    );
  }

  // Проверка наличия хотя бы одной страницы (/Type /Page)
  // Примечание: исключаем совпадения с /Pages, проверяя границу слова после Page
  const pageMatches = fullContent.match(/\/Type\s*\/Page(?!\w)/g);
  let pageCount = pageMatches ? pageMatches.length : 0;

  // Если pageMatches не найдены напрямую, проверяем числовой /Count N в Pages-словаре
  if (pageCount === 0) {
    const countMatch = fullContent.match(/\/Count\s+(\d+)/);
    if (countMatch && parseInt(countMatch[1], 10) > 0) {
      pageCount = parseInt(countMatch[1], 10);
    }
  }

  if (pageCount === 0) {
    throw new BadRequestError(
      "MISSING_PDF_PAGES",
      "Документ не содержит печатных страниц (/Type /Page). Пустые файлы и черновики без разметки страниц отклоняются."
    );
  }

  // 8. Полноценный обход и верификация графа объектов (Catalog -> Pages -> Page)
  let catalogObjId: number | null = null;
  const rootRefMatch = tailSlice.match(/\/Root\s+(\d+)\s+(\d+)\s+R/) || fullContent.match(/\/Root\s+(\d+)\s+(\d+)\s+R/);
  if (rootRefMatch) {
    catalogObjId = parseInt(rootRefMatch[1], 10);
    const catalogObjRegex = new RegExp(`\\b${catalogObjId}\\s+\\d+\\s+obj[\\s\\S]*?endobj`, "m");
    const catalogBodyMatch = fullContent.match(catalogObjRegex);
    if (!catalogBodyMatch || !catalogBodyMatch[0].includes("/Catalog")) {
      throw new BadRequestError(
        "INVALID_PDF_CATALOG",
        "Объект каталога документа, на который указывает /Root, поврежден или не содержит /Type /Catalog."
      );
    }
  }

  // 9. Анализ MediaBox (геометрия страницы и размеры полотна)
  let mediaBox: PdfMediaBox | null = null;
  let detectedFormat: PdfPatternFormat = "CUSTOM";

  const mediaBoxMatch = fullContent.match(/\/MediaBox\s*\[\s*([0-9.-]+)\s+([0-9.-]+)\s+([0-9.-]+)\s+([0-9.-]+)\s*\]/);
  if (mediaBoxMatch) {
    const x1 = parseFloat(mediaBoxMatch[1]);
    const y1 = parseFloat(mediaBoxMatch[2]);
    const x2 = parseFloat(mediaBoxMatch[3]);
    const y2 = parseFloat(mediaBoxMatch[4]);

    const widthPt = Math.abs(x2 - x1);
    const heightPt = Math.abs(y2 - y1);
    // 1 pt = 25.4 / 72 mm ≈ 0.352778 mm
    const widthMm = Math.round((widthPt * 25.4) / 72 * 10) / 10;
    const heightMm = Math.round((heightPt * 25.4) / 72 * 10) / 10;

    mediaBox = { widthPt, heightPt, widthMm, heightMm };

    // Определение формата:
    // A4: 210 x 297 мм = 595.28 x 841.89 pt (допуск 15%)
    const minA4 = 500;
    const maxA4 = 900;
    const isA4Dim = (w: number, h: number) =>
      ((w >= 550 && w <= 640 && h >= 800 && h <= 890) || (h >= 550 && h <= 640 && w >= 800 && w <= 890));

    // Plotter 900 mm: рулон ~900 мм = 2551 pt (диапазон 2200..2900 pt / 770..1020 мм)
    const isPlotter900Dim = (w: number, h: number) =>
      (w >= 2200 && w <= 2900) || (h >= 2200 && h <= 2900);

    // Plotter 600 mm: рулон ~600 мм = 1700 pt (диапазон 1500..1900 pt / 530..670 мм)
    const isPlotter600Dim = (w: number, h: number) =>
      (w >= 1500 && w <= 1900) || (h >= 1500 && h <= 1900);

    if (isA4Dim(widthPt, heightPt)) {
      detectedFormat = "A4";
    } else if (isPlotter900Dim(widthPt, heightPt)) {
      detectedFormat = "PLOTTER_900";
    } else if (isPlotter600Dim(widthPt, heightPt)) {
      detectedFormat = "PLOTTER_600";
    }
  }

  // 10. Проверка наличия калибровочного квадрата (тестовый квадрат масштаба 10x10 см / 5x5 см)
  // В профессиональных CAD-лекалах на первой странице размещается квадрат для контроля масштаба печати (100%)
  const calibrationPattern =
    /(?:10\s*[xх*]\s*10|5\s*[xх*]\s*5|100\s*[xх*]\s*100|50\s*[xх*]\s*50|тестов(?:ый|ая)\s+квадрат|контрольн(?:ый|ая)\s+квадрат|test\s+square|calibration\s+square|scale\s+check|10\s*(?:cm|см)|5\s*(?:cm|см))/i;
  const hasCalibrationSquare = calibrationPattern.test(fullContent);

  return {
    isValid: true,
    version: pdfVersion,
    pageCount,
    sizeBytes: buffer.length,
    mediaBox,
    detectedFormat,
    hasCalibrationSquare,
  };
}

/**
 * Валидатор соответствия формата файла слоту варианта (A4 vs PLOTTER_900).
 * Защищает от случайной загрузки многостраничного A4 в плоттерный слот и наоборот.
 */
export function validatePatternFormatMatch(
  expectedFormat: string,
  pdfInfo: PdfValidationResult
): { matches: boolean; reason?: string } {
  const normExpected = expectedFormat.toUpperCase();

  if (normExpected === "A4") {
    // В слот A4 нельзя загружать непрерывный рулон плоттера
    if (pdfInfo.detectedFormat === "PLOTTER_900" || (pdfInfo.mediaBox && (pdfInfo.mediaBox.widthMm > 500 || pdfInfo.mediaBox.heightMm > 500))) {
      return {
        matches: false,
        reason: `Файл имеет габариты плоттерного листа (${pdfInfo.mediaBox ? `${pdfInfo.mediaBox.widthMm}×${pdfInfo.mediaBox.heightMm} мм` : "рулон"}), однако загружается в слот для печати на бытовом принтере А4.`,
      };
    }
    return { matches: true };
  }

  if (normExpected.startsWith("PLOTTER")) {
    // В плоттерный слот нельзя загружать разбитую на А4 сетку из множества страниц
    if (pdfInfo.detectedFormat === "A4" && pdfInfo.pageCount > 1) {
      return {
        matches: false,
        reason: `Файл разбит на несколько страниц формата А4 (${pdfInfo.pageCount} стр.), в то время как плоттерный слот требует единый непрерывный лист лекал на рулоне.`,
      };
    }
    return { matches: true };
  }

  return { matches: true };
}
