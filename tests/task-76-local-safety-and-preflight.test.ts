import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as crypto from "node:crypto";
import { buildPublicModels3dWhere } from "../src/modules/catalog/catalog.service";
import {
  getCanonicalCholponFiles,
  runCholponPdfPreflight,
  formatPreflightReport,
} from "../scripts/preflight-cholpon-pdfs";

/**
 * Генерирует минимальный структурно-валидный PDF 1.4 для локальных unit-тестов preflight-скрипта.
 * Используется ТОЛЬКО во временной папке os.tmpdir() и удаляется в finally.
 */
function buildSyntheticPdf(options: {
  widthPt: number;
  heightPt: number;
  includeCalibration?: boolean;
  encrypted?: boolean;
  truncated?: boolean;
}): Buffer {
  const { widthPt, heightPt, includeCalibration = true, encrypted = false, truncated = false } = options;
  const contentText = includeCalibration ? "BT /F1 12 Tf 50 50 Td (10x10 cm test square) Tj ET" : "BT ET";

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] /Contents 4 0 R >>\nendobj\n`,
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentText, "latin1")} >>\nstream\n${contentText}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }

  const encryptPart = encrypted ? " /Encrypt 99 0 R" : "";
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R${encryptPart} >>\n`;
  pdf += `startxref\n${xrefOffset}\n`;
  if (!truncated) {
    pdf += "%%EOF\n";
  }

  return Buffer.from(pdf, "latin1");
}

test("TASK 76 — LOCAL-1: Production Catalog Safety (isDemo guard & single title suffix)", async (t) => {
  await t.test("1. Public catalog excludes isDemo=true in NODE_ENV=production", () => {
    const whereProd = buildPublicModels3dWhere(true, { NODE_ENV: "production" });
    assert.deepEqual(whereProd, { isPublished: true, isDemo: false });
  });

  await t.test("2. Public catalog allows published models in non-production dev/test", () => {
    const whereDev = buildPublicModels3dWhere(true, { NODE_ENV: "development" });
    assert.deepEqual(whereDev, { isPublished: true });
  });

  await t.test("3. Admin (isPublic=false) continues to see demo models even in NODE_ENV=production", () => {
    const whereAdminProd = buildPublicModels3dWhere(false, { NODE_ENV: "production" });
    assert.deepEqual(whereAdminProd, {});
  });

  await t.test("4. Legal & product pages do NOT duplicate '| LEKALO ZHIIDE' in metadata.title", () => {
    const rootDir = path.resolve(__dirname, "..");
    const pagesToCheck = [
      "frontend/src/app/terms/page.tsx",
      "frontend/src/app/privacy/page.tsx",
      "frontend/src/app/delivery/page.tsx",
      "frontend/src/app/returns/page.tsx",
      "frontend/src/app/contacts/page.tsx",
      "frontend/src/app/catalog/[slug]/page.tsx",
    ];

    for (const relPath of pagesToCheck) {
      const content = fs.readFileSync(path.join(rootDir, relPath), "utf8");
      const titleLines = content
        .split("\n")
        .filter((line) => line.includes("title:") && !line.includes("og") && !line.includes("twitter"));

      for (const line of titleLines) {
        assert.ok(
          !line.includes("LEGAL_CONFIG.brandName") && !line.includes("| LEKALO ZHIIDE"),
          `Duplicate brand suffix found in ${relPath}: ${line.trim()}`
        );
      }
    }
  });
});

test("TASK 76 — LOCAL-2: Cholpon 17 Canonical PDF Preflight Script", async (t) => {
  await t.test("1. Canonical manifest contains exactly 17 files (8 A4 + 8 PLOTTER_900 + 1 instruction)", () => {
    const specs = getCanonicalCholponFiles();
    assert.equal(specs.length, 17);
    assert.equal(specs.filter((s) => s.role === "A4").length, 8);
    assert.equal(specs.filter((s) => s.role === "PLOTTER_900").length, 8);
    assert.equal(specs.filter((s) => s.role === "INSTRUCTION").length, 1);
  });

  await t.test("2. Empty directory reports 0/17 and passed=false honestly", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cholpon-empty-"));
    try {
      const summary = runCholponPdfPreflight(tmpDir);
      assert.equal(summary.totalRequired, 17);
      assert.equal(summary.foundCount, 0);
      assert.equal(summary.validCount, 0);
      assert.equal(summary.failedCount, 17);
      assert.equal(summary.passed, false);

      const report = formatPreflightReport(summary);
      assert.ok(report.includes("0/17"));
      assert.ok(report.includes("FAIL"));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  await t.test("3. Valid 17 temporary PDFs (A4, PLOTTER_900, instruction) pass with exact SHA-256", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cholpon-valid-"));
    try {
      const specs = getCanonicalCholponFiles();
      const a4Buf = buildSyntheticPdf({ widthPt: 595.28, heightPt: 841.89 });
      const plotterBuf = buildSyntheticPdf({ widthPt: 2551.18, heightPt: 4000 });
      const instrBuf = buildSyntheticPdf({ widthPt: 595.28, heightPt: 841.89, includeCalibration: false });

      for (const spec of specs) {
        const buf = spec.role === "A4" ? a4Buf : spec.role === "PLOTTER_900" ? plotterBuf : instrBuf;
        fs.writeFileSync(path.join(tmpDir, spec.fileName), buf);
      }

      const summary = runCholponPdfPreflight(tmpDir);
      assert.equal(summary.foundCount, 17);
      assert.equal(summary.validCount, 17);
      assert.equal(summary.failedCount, 0);
      assert.equal(summary.passed, true);

      const expectedA4Sha = crypto.createHash("sha256").update(a4Buf).digest("hex");
      const firstA4 = summary.results.find((r) => r.role === "A4");
      assert.equal(firstA4?.sha256, expectedA4Sha);
      assert.equal(firstA4?.detectedFormat, "A4");
      assert.equal(firstA4?.hasCalibrationSquare, true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  await t.test("4. Rejects encrypted PDF, truncated PDF (missing %%EOF), and A4 placed in PLOTTER_900 slot", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cholpon-bad-"));
    try {
      const specs = getCanonicalCholponFiles();
      const a4Spec = specs.find((s) => s.role === "A4")!;
      const plotterSpec = specs.find((s) => s.role === "PLOTTER_900")!;
      const instrSpec = specs.find((s) => s.role === "INSTRUCTION")!;

      // Encrypted A4
      fs.writeFileSync(
        path.join(tmpDir, a4Spec.fileName),
        buildSyntheticPdf({ widthPt: 595.28, heightPt: 841.89, encrypted: true })
      );
      // A4 geometry in PLOTTER_900 slot
      fs.writeFileSync(
        path.join(tmpDir, plotterSpec.fileName),
        buildSyntheticPdf({ widthPt: 595.28, heightPt: 841.89 })
      );
      // Truncated instruction (no %%EOF)
      fs.writeFileSync(
        path.join(tmpDir, instrSpec.fileName),
        buildSyntheticPdf({ widthPt: 595.28, heightPt: 841.89, truncated: true })
      );

      const summary = runCholponPdfPreflight(tmpDir);
      assert.equal(summary.passed, false);
      assert.equal(summary.foundCount, 3);
      assert.equal(summary.validCount, 0);

      const a4Res = summary.results.find((r) => r.fileName === a4Spec.fileName)!;
      assert.equal(a4Res.ok, false);
      assert.ok(a4Res.errors.some((e) => e.includes("ENCRYPTED_PDF_REJECTED")));

      const plotterRes = summary.results.find((r) => r.fileName === plotterSpec.fileName)!;
      assert.equal(plotterRes.ok, false);
      assert.ok(plotterRes.errors.some((e) => e.includes("FORMAT_MISMATCH")));

      const instrRes = summary.results.find((r) => r.fileName === instrSpec.fileName)!;
      assert.equal(instrRes.ok, false);
      assert.ok(instrRes.errors.some((e) => e.includes("CORRUPTED_PDF_STRUCTURE")));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

test("TASK 76 — Security Headers Audit (Backend & Frontend & Cabinet Cache-Control)", async () => {
  const rootDir = path.resolve(__dirname, "..");

  const mainTs = fs.readFileSync(path.join(rootDir, "src/main.ts"), "utf8");
  assert.ok(mainTs.includes("X-Content-Type-Options"), "Backend must set X-Content-Type-Options");
  assert.ok(mainTs.includes("X-Frame-Options"), "Backend must set X-Frame-Options");
  assert.ok(mainTs.includes("Referrer-Policy"), "Backend must set Referrer-Policy");
  assert.ok(mainTs.includes("Permissions-Policy"), "Backend must set Permissions-Policy");
  assert.ok(mainTs.includes("Strict-Transport-Security"), "Backend must set HSTS in production");
  assert.ok(mainTs.includes("Content-Security-Policy"), "Backend must set CSP");

  const nextConfig = fs.readFileSync(path.join(rootDir, "frontend/next.config.js"), "utf8");
  assert.ok(nextConfig.includes("Strict-Transport-Security"), "Frontend must set HSTS");
  assert.ok(nextConfig.includes("X-Frame-Options"), "Frontend must set X-Frame-Options");
  assert.ok(nextConfig.includes("X-Content-Type-Options"), "Frontend must set X-Content-Type-Options");
  assert.ok(nextConfig.includes("Referrer-Policy"), "Frontend must set Referrer-Policy");
  assert.ok(nextConfig.includes("Permissions-Policy"), "Frontend must set Permissions-Policy");
  assert.ok(nextConfig.includes("Content-Security-Policy"), "Frontend must set CSP");

  const cabinetController = fs.readFileSync(
    path.join(rootDir, "src/modules/cabinet/cabinet.controller.ts"),
    "utf8"
  );
  assert.ok(
    cabinetController.includes('private, no-store, max-age=0'),
    "Cabinet download endpoints must enforce Cache-Control: private, no-store, max-age=0"
  );
});
