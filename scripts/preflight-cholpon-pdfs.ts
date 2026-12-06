import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";
import {
  validatePdfBuffer,
  validatePatternFormatMatch,
  MAX_PDF_SIZE_BYTES,
  PdfPatternFormat,
} from "../src/utils/pdf-validator";

export type CanonicalFileRole = "A4" | "PLOTTER_900" | "INSTRUCTION";

export interface CanonicalCholponFileSpec {
  fileName: string;
  role: CanonicalFileRole;
  sizeCode?: string;
  heightCode?: string;
}

export interface CholponPdfFileCheckResult {
  fileName: string;
  role: CanonicalFileRole;
  fullPath: string;
  exists: boolean;
  sizeBytes: number;
  sha256: string | null;
  pdfVersion: string | null;
  pageCount: number | null;
  detectedFormat: PdfPatternFormat | null;
  hasCalibrationSquare: boolean | null;
  ok: boolean;
  errors: string[];
}

export interface CholponPdfPreflightSummary {
  directory: string;
  totalRequired: number;
  foundCount: number;
  validCount: number;
  failedCount: number;
  passed: boolean;
  results: CholponPdfFileCheckResult[];
}

export const CHOLPON_PRODUCT_SLUG = "palto-oversayz-cholpon";
export const CHOLPON_SIZES = ["42", "44", "46", "48"] as const;
export const CHOLPON_HEIGHTS = ["164-170", "170-176"] as const;
export const CHOLPON_FORMATS = ["A4", "PLOTTER_900"] as const;

/**
 * Канонический список 17 PDF-файлов товара «Пальто оверсайз Чолпон»:
 * - 8 файлов формата A4 (4 размера × 2 ростовки)
 * - 8 файлов формата PLOTTER_900 (4 размера × 2 ростовки)
 * - 1 файл инструкции по пошиву
 */
export function getCanonicalCholponFiles(): CanonicalCholponFileSpec[] {
  const specs: CanonicalCholponFileSpec[] = [];

  for (const format of CHOLPON_FORMATS) {
    for (const sizeCode of CHOLPON_SIZES) {
      for (const heightCode of CHOLPON_HEIGHTS) {
        specs.push({
          fileName: `${CHOLPON_PRODUCT_SLUG}_${sizeCode}_${heightCode}_${format}.pdf`,
          role: format,
          sizeCode,
          heightCode,
        });
      }
    }
  }

  specs.push({
    fileName: `${CHOLPON_PRODUCT_SLUG}_instruction.pdf`,
    role: "INSTRUCTION",
  });

  return specs;
}

/**
 * Preflight-проверка 17 канонических PDF-файлов «Пальто оверсайз Чолпон» в указанной директории.
 * Только чтение: не создаёт, не модифицирует и не подменяет файлы.
 */
export function runCholponPdfPreflight(directory: string): CholponPdfPreflightSummary {
  const resolvedDir = path.resolve(directory);
  const specs = getCanonicalCholponFiles();
  const results: CholponPdfFileCheckResult[] = [];

  for (const spec of specs) {
    const fullPath = path.join(resolvedDir, spec.fileName);
    const errors: string[] = [];

    if (!fs.existsSync(fullPath)) {
      results.push({
        fileName: spec.fileName,
        role: spec.role,
        fullPath,
        exists: false,
        sizeBytes: 0,
        sha256: null,
        pdfVersion: null,
        pageCount: null,
        detectedFormat: null,
        hasCalibrationSquare: null,
        ok: false,
        errors: ["FILE_NOT_FOUND: файл отсутствует в директории"],
      });
      continue;
    }

    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) {
      results.push({
        fileName: spec.fileName,
        role: spec.role,
        fullPath,
        exists: false,
        sizeBytes: 0,
        sha256: null,
        pdfVersion: null,
        pageCount: null,
        detectedFormat: null,
        hasCalibrationSquare: null,
        ok: false,
        errors: ["NOT_A_REGULAR_FILE: путь не является обычным файлом"],
      });
      continue;
    }

    const sizeBytes = stat.size;
    if (sizeBytes <= 0) {
      errors.push("EMPTY_FILE: размер файла 0 байт");
    }
    if (sizeBytes > MAX_PDF_SIZE_BYTES) {
      errors.push(
        `FILE_TOO_LARGE: размер ${sizeBytes} байт превышает лимит ${MAX_PDF_SIZE_BYTES} байт (30 MB)`
      );
    }

    const buffer = fs.readFileSync(fullPath);
    const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

    let pdfVersion: string | null = null;
    let pageCount: number | null = null;
    let detectedFormat: PdfPatternFormat | null = null;
    let hasCalibrationSquare: boolean | null = null;

    if (errors.length === 0) {
      try {
        const pdfInfo = validatePdfBuffer(buffer);
        pdfVersion = pdfInfo.version;
        pageCount = pdfInfo.pageCount;
        detectedFormat = pdfInfo.detectedFormat ?? null;
        hasCalibrationSquare = Boolean(pdfInfo.hasCalibrationSquare);

        // Для паттернов A4 / PLOTTER_900 проверяем строгое соответствие геометрии слоту
        if (spec.role === "A4" || spec.role === "PLOTTER_900") {
          const formatCheck = validatePatternFormatMatch(spec.role, pdfInfo);
          if (!formatCheck.matches) {
            errors.push(`FORMAT_MISMATCH: ${formatCheck.reason || "формат PDF не соответствует слоту"}`);
          }
          if (spec.role === "PLOTTER_900" && pdfInfo.detectedFormat !== "PLOTTER_900") {
            errors.push(
              `FORMAT_MISMATCH: для слота PLOTTER_900 требуется лист рулона 900 мм (обнаружен: ${pdfInfo.detectedFormat || "UNKNOWN"})`
            );
          }
          if (spec.role === "A4" && pdfInfo.detectedFormat !== "A4") {
            errors.push(
              `FORMAT_MISMATCH: для слота A4 требуется формат страницы A4 (обнаружен: ${pdfInfo.detectedFormat || "UNKNOWN"})`
            );
          }
        }
      } catch (err: any) {
        const code = err?.code || "PDF_VALIDATION_ERROR";
        const message = err?.message || String(err);
        errors.push(`${code}: ${message}`);
      }
    }

    results.push({
      fileName: spec.fileName,
      role: spec.role,
      fullPath,
      exists: true,
      sizeBytes,
      sha256,
      pdfVersion,
      pageCount,
      detectedFormat,
      hasCalibrationSquare,
      ok: errors.length === 0,
      errors,
    });
  }

  const foundCount = results.filter((r) => r.exists).length;
  const validCount = results.filter((r) => r.ok).length;
  const failedCount = results.length - validCount;

  return {
    directory: resolvedDir,
    totalRequired: specs.length,
    foundCount,
    validCount,
    failedCount,
    passed: validCount === specs.length && failedCount === 0,
    results,
  };
}

export function formatPreflightReport(summary: CholponPdfPreflightSummary): string {
  const lines: string[] = [];
  lines.push("======================================================================");
  lines.push("LEKALO ZHIIDE — CHOLPON 17 PDF PREFLIGHT REPORT");
  lines.push("======================================================================");
  lines.push(`Directory : ${summary.directory}`);
  lines.push(`Found     : ${summary.foundCount}/${summary.totalRequired}`);
  lines.push(`Valid     : ${summary.validCount}/${summary.totalRequired}`);
  lines.push(`Failed    : ${summary.failedCount}`);
  lines.push(`Status    : ${summary.passed ? "PASS" : "FAIL"}`);
  lines.push("----------------------------------------------------------------------");

  for (const item of summary.results) {
    const status = item.ok ? "PASS" : "FAIL";
    const sizeKb = (item.sizeBytes / 1024).toFixed(1);
    const shaShort = item.sha256 ? item.sha256.slice(0, 16) + "..." : "N/A";
    lines.push(
      `[${status}] ${item.fileName} | role=${item.role} | size=${sizeKb}KB | fmt=${item.detectedFormat ?? "N/A"} | sha256=${shaShort}`
    );
    if (!item.ok) {
      for (const e of item.errors) {
        lines.push(`       -> ${e}`);
      }
    }
  }

  lines.push("======================================================================");
  if (!summary.passed && summary.foundCount === 0) {
    lines.push(
      "NOTE: 0/17 original Cholpon PDFs found in target directory (external blocker B-06)."
    );
  }
  return lines.join("\n");
}

function main() {
  const argDir = process.argv[2] || process.env.CHOLPON_PDF_DIR || path.resolve(process.cwd(), "assets/cholpon-pdfs");
  const summary = runCholponPdfPreflight(argDir);
  console.log(formatPreflightReport(summary));
  process.exit(summary.passed ? 0 : 1);
}

if (require.main === module) {
  main();
}
