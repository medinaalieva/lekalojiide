import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";
import {
  validatePdfBuffer,
  validatePatternFormatMatch,
  MAX_PDF_SIZE_BYTES,
  PdfPatternFormat,
} from "../src/utils/pdf-validator";

export type IntakeExpectedRole = "A4" | "PLOTTER_900" | "PLOTTER_600" | "INSTRUCTION";

export interface PatternIntakeManifestEntry {
  fileName: string;
  role: IntakeExpectedRole;
  sizeCode?: string;
  heightCode?: string;
}

export interface PatternIntakeManifest {
  productSlug: string;
  productTitle?: string;
  expectedFiles: PatternIntakeManifestEntry[];
}

export interface PatternIntakeFileReport {
  fileName: string;
  role: IntakeExpectedRole;
  fullPath: string;
  exists: boolean;
  sizeBytes: number;
  sha256: string | null;
  pdfVersion: string | null;
  pageCount: number | null;
  detectedFormat: PdfPatternFormat | null;
  mediaBoxMm: { widthMm: number; heightMm: number } | null;
  hasCalibrationSquare: boolean | null;
  duplicateOf: string | null;
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export interface PatternIntakeSummary {
  productSlug: string;
  directory: string;
  totalRequired: number;
  foundCount: number;
  validCount: number;
  failedCount: number;
  duplicateChecksumCount: number;
  passed: boolean;
  autoPublished: false;
  results: PatternIntakeFileReport[];
}

/**
 * Локальный read-only инструмент приёмки входящих PDF-выкроек.
 * - Проверяет PDF magic bytes (%PDF-), структуру, %%EOF, MediaBox, ожидаемый формат (A4 / PLOTTER_900),
 *   отсутствие /Encrypt, размер (<= 30 MB), SHA-256 и дубликаты контрольных сумм.
 * - НИКОГДА не изменяет оригиналы и НИКОГДА не публикует файлы автоматически.
 */
export function runPatternPdfIntake(
  directory: string,
  manifest: PatternIntakeManifest
): PatternIntakeSummary {
  const resolvedDir = path.resolve(directory);
  const results: PatternIntakeFileReport[] = [];
  const seenSha256 = new Map<string, string>();
  let duplicateChecksumCount = 0;

  for (const entry of manifest.expectedFiles) {
    const fullPath = path.join(resolvedDir, entry.fileName);
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!fs.existsSync(fullPath)) {
      results.push({
        fileName: entry.fileName,
        role: entry.role,
        fullPath,
        exists: false,
        sizeBytes: 0,
        sha256: null,
        pdfVersion: null,
        pageCount: null,
        detectedFormat: null,
        mediaBoxMm: null,
        hasCalibrationSquare: null,
        duplicateOf: null,
        ok: false,
        errors: ["FILE_NOT_FOUND: ожидаемый оригинальный файл отсутствует"],
        warnings,
      });
      continue;
    }

    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) {
      results.push({
        fileName: entry.fileName,
        role: entry.role,
        fullPath,
        exists: false,
        sizeBytes: 0,
        sha256: null,
        pdfVersion: null,
        pageCount: null,
        detectedFormat: null,
        mediaBoxMm: null,
        hasCalibrationSquare: null,
        duplicateOf: null,
        ok: false,
        errors: ["NOT_A_REGULAR_FILE: путь не является обычным файлом"],
        warnings,
      });
      continue;
    }

    const sizeBytes = stat.size;
    if (sizeBytes <= 0) {
      errors.push("EMPTY_FILE: файл пуст (0 байт)");
    }
    if (sizeBytes > MAX_PDF_SIZE_BYTES) {
      errors.push(
        `FILE_TOO_LARGE: размер ${sizeBytes} байт превышает лимит ${MAX_PDF_SIZE_BYTES} байт (30 MB)`
      );
    }

    const buffer = fs.readFileSync(fullPath);

    // Проверка PDF magic bytes в начале файла
    if (buffer.length >= 5 && !buffer.subarray(0, 5).toString("latin1").startsWith("%PDF-")) {
      errors.push("INVALID_MAGIC_BYTES: файл не начинается с сигнатуры %PDF-");
    }

    const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
    let duplicateOf: string | null = null;
    if (seenSha256.has(sha256)) {
      duplicateOf = seenSha256.get(sha256)!;
      duplicateChecksumCount++;
      errors.push(`DUPLICATE_FILE_CONTENT: совпадает SHA-256 с файлом ${duplicateOf}`);
    } else {
      seenSha256.set(sha256, entry.fileName);
    }

    let pdfVersion: string | null = null;
    let pageCount: number | null = null;
    let detectedFormat: PdfPatternFormat | null = null;
    let mediaBoxMm: { widthMm: number; heightMm: number } | null = null;
    let hasCalibrationSquare: boolean | null = null;

    if (sizeBytes > 0 && sizeBytes <= MAX_PDF_SIZE_BYTES) {
      try {
        const info = validatePdfBuffer(buffer);
        pdfVersion = info.version;
        pageCount = info.pageCount;
        detectedFormat = info.detectedFormat ?? null;
        mediaBoxMm = info.mediaBox
          ? { widthMm: info.mediaBox.widthMm, heightMm: info.mediaBox.heightMm }
          : null;
        hasCalibrationSquare = Boolean(info.hasCalibrationSquare);

        if (entry.role === "A4" || entry.role === "PLOTTER_900" || entry.role === "PLOTTER_600") {
          const match = validatePatternFormatMatch(entry.role, info);
          if (!match.matches) {
            errors.push(`FORMAT_MISMATCH: ${match.reason || "формат не соответствует слоту"}`);
          }
          if (info.detectedFormat !== entry.role) {
            errors.push(
              `EXPECTED_FORMAT_${entry.role}: обнаружен формат ${info.detectedFormat || "UNKNOWN"}`
            );
          }
          if (!info.hasCalibrationSquare) {
            warnings.push(
              "CALIBRATION_SQUARE_NOT_DETECTED: текстовая метка контрольного квадрата не найдена — требуется обязательная физическая проверка печати 100±1 мм"
            );
          }
        }
      } catch (err: any) {
        errors.push(`${err?.code || "PDF_VALIDATION_ERROR"}: ${err?.message || String(err)}`);
      }
    }

    results.push({
      fileName: entry.fileName,
      role: entry.role,
      fullPath,
      exists: true,
      sizeBytes,
      sha256,
      pdfVersion,
      pageCount,
      detectedFormat,
      mediaBoxMm,
      hasCalibrationSquare,
      duplicateOf,
      ok: errors.length === 0,
      errors,
      warnings,
    });
  }

  const foundCount = results.filter((r) => r.exists).length;
  const validCount = results.filter((r) => r.ok).length;
  const failedCount = results.length - validCount;

  return {
    productSlug: manifest.productSlug,
    directory: resolvedDir,
    totalRequired: manifest.expectedFiles.length,
    foundCount,
    validCount,
    failedCount,
    duplicateChecksumCount,
    passed: validCount === manifest.expectedFiles.length && failedCount === 0,
    autoPublished: false,
    results,
  };
}

export function formatIntakeReport(summary: PatternIntakeSummary): string {
  const lines: string[] = [];
  lines.push("======================================================================");
  lines.push(`LEKALO ZHIIDE — PDF INTAKE REPORT (${summary.productSlug})`);
  lines.push("======================================================================");
  lines.push(`Directory  : ${summary.directory}`);
  lines.push(`Found      : ${summary.foundCount}/${summary.totalRequired}`);
  lines.push(`Valid      : ${summary.validCount}/${summary.totalRequired}`);
  lines.push(`Failed     : ${summary.failedCount}`);
  lines.push(`Duplicates : ${summary.duplicateChecksumCount}`);
  lines.push(`AutoPublish: DISABLED (manual verification & physical print QA required)`);
  lines.push(`Status     : ${summary.passed ? "PASS" : "FAIL"}`);
  lines.push("----------------------------------------------------------------------");

  for (const r of summary.results) {
    const status = r.ok ? "PASS" : "FAIL";
    const sizeKb = (r.sizeBytes / 1024).toFixed(1);
    const box = r.mediaBoxMm ? `${r.mediaBoxMm.widthMm}x${r.mediaBoxMm.heightMm}mm` : "N/A";
    const sha = r.sha256 ? r.sha256.slice(0, 16) + "..." : "N/A";
    lines.push(
      `[${status}] ${r.fileName} | role=${r.role} | fmt=${r.detectedFormat ?? "N/A"} | box=${box} | size=${sizeKb}KB | sha256=${sha}`
    );
    for (const e of r.errors) {
      lines.push(`       ERROR: ${e}`);
    }
    for (const w of r.warnings) {
      lines.push(`       WARN : ${w}`);
    }
  }
  lines.push("======================================================================");
  return lines.join("\n");
}

function main() {
  const manifestPath =
    process.argv[2] ||
    path.resolve(process.cwd(), "assets/cholpon-pdfs/MANIFEST.expected.json");
  const targetDir =
    process.argv[3] || path.dirname(path.resolve(manifestPath));

  if (!fs.existsSync(manifestPath)) {
    console.error(`Manifest file not found: ${manifestPath}`);
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as PatternIntakeManifest;
  const summary = runPatternPdfIntake(targetDir, manifest);
  console.log(formatIntakeReport(summary));
  process.exit(summary.passed ? 0 : 1);
}

if (require.main === module) {
  main();
}
