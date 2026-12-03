import { strict as assert } from "assert";
import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";
import { ParametricDraftingEngine } from "../src/modules/constructor/geometry/parametric-drafting.engine";
import { PatternGeometryEngine } from "../src/modules/constructor/geometry/pattern-geometry.engine";
import { PdfPatternGenerator } from "../src/modules/constructor/exporters/pdf-pattern-generator";
import { DxfExporter } from "../src/modules/constructor/exporters/dxf-exporter";

async function main() {
  // 1. Draft GOST Size 44 Women's Straight Skirt
  const draft = ParametricDraftingEngine.draftWomensStraightSkirt({
    waistHalfGirthMm: 350, // От = 700 мм
    hipHalfGirthMm: 480,   // Об = 960 мм
    skirtLengthMm: 600,    // Ди = 600 мм
    hipHeightMm: 195,      // Вб = 195 мм
    waistEaseMm: 10,       // Пт = 10 мм
    hipEaseMm: 20,         // Пб = 20 мм
    skirtEaseWaistMm: 5,   // Посадка верхнего среза
    silhouette: "STRAIGHT",
    hasSlit: true,
    slitLengthMm: 180,
    slitWidthMm: 40,
    sideSeamAllowanceMm: 15,
    waistSeamAllowanceMm: 10,
    hemAllowanceMm: 40,
    centerBackSeamAllowanceMm: 15,
  });

  assert.equal(draft.pieces.length, 4, "Size 44 Straight Skirt must produce 4 pattern pieces");

  console.log("=== SIZE 44 SKIRT PIECES AUDIT ===");
  let totalAreaCm2 = 0;
  for (const p of draft.pieces) {
    const pts = p.geometryJson.points || [];
    assert.ok(pts.length >= 4, `${p.name}: must have >= 4 contour points`);
    assert.equal(PatternGeometryEngine.hasSelfIntersections(pts), false, `${p.name}: 0 self-intersections`);

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const pt of pts) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    const wMm = Math.round((maxX - minX) * 10) / 10;
    const hMm = Math.round((maxY - minY) * 10) / 10;
    const areaCm2 = Math.round((PatternGeometryEngine.computeAreaMm2(pts) / 100) * 10) / 10;
    const perimMm = Math.round(PatternGeometryEngine.computePerimeterMm(pts) * 10) / 10;
    totalAreaCm2 += areaCm2 * (p.isSymmetric ? 2 : p.quantity);

    console.log(
      ` - ${p.name} [${p.pieceCategory}] | qty=${p.quantity}, fold=${p.isSymmetric} | bbox=${wMm}x${hMm} mm | area=${areaCm2} cm² | perim=${perimMm} mm | allowance=${p.geometryJson.seamAllowanceMm ?? 10} mm`
    );
  }

  // Verify Waistband net contour (750 x 60 mm) & cut height with 10 mm top/bottom seam allowance (80 mm)
  const wb = draft.pieces.find((p) => p.pieceCategory === "WAISTBAND");
  assert.ok(wb, "Waistband piece must exist");
  const wbPts = wb.geometryJson.points;
  const wbW = Math.max(...wbPts.map((pt) => pt.x)) - Math.min(...wbPts.map((pt) => pt.x));
  const wbH = Math.max(...wbPts.map((pt) => pt.y)) - Math.min(...wbPts.map((pt) => pt.y));
  const wbAllow = wb.geometryJson.seamAllowanceMm ?? 10;
  assert.ok(Math.abs(wbW - 750) < 0.5, `Waistband net width must be 750 mm, got ${wbW}`);
  assert.ok(Math.abs(wbH - 60) < 0.5, `Waistband net unfolded height must be 60 mm, got ${wbH}`);
  assert.ok(Math.abs(wbH + 2 * wbAllow - 80) < 0.5, `Waistband cut height must be 80 mm, got ${wbH + 2 * wbAllow}`);

  // 2. Export 1:1 Tiled A4 PDF
  const pdfBuf = PdfPatternGenerator.generateTiledA4Pdf({
    projectTitle: "LEKALOZHIYDE Straight Skirt Size 44",
    sizeCode: "44",
    heightCode: "164-170",
    format: "A4",
    enableTiling: true,
    pieces: draft.pieces.map((p) => ({
      name: p.name,
      category: p.pieceCategory,
      quantity: p.quantity,
      geometry: p.geometryJson,
    })),
  });

  const pdfStr = pdfBuf.toString("latin1");
  assert.ok(pdfStr.startsWith("%PDF-1.4"), "Valid PDF 1.4 header");
  assert.ok(pdfStr.trimEnd().endsWith("%%EOF"), "Valid PDF EOF");
  // 100 mm = 283.46 pt calibration square check
  assert.ok(pdfStr.includes("283.46"), "PDF must contain 100x100 mm (283.46 pt) calibration square");
  const countMatch = pdfStr.match(/\/Count\s+(\d+)/);
  const pageCount = countMatch ? Number(countMatch[1]) : 0;
  assert.ok(pageCount >= 2, `Tiled A4 PDF must span multiple A4 sheets, got ${pageCount}`);

  // 3. Export 1:1 ASTM DXF
  const dxfStr = DxfExporter.generateAstmDxf(
    draft.pieces.map((p) => ({
      name: p.name,
      category: p.pieceCategory,
      quantity: p.quantity,
      size: "44",
      geometry: p.geometryJson,
    }))
  );
  assert.ok(dxfStr.includes("SECTION") && dxfStr.includes("ENTITIES") && dxfStr.includes("EOF"), "Valid ASTM DXF");

  // Save verified print files to artifacts directory (never polluting git workspace)
  const outDir = "/Users/user/.gemini/antigravity/brain/1fd77f7b-ad5f-4ee8-b4f0-9fcaeea2a10a";
  if (fs.existsSync(outDir)) {
    fs.writeFileSync(path.join(outDir, "task29_skirt_44_tiled_a4.pdf"), pdfBuf);
    fs.writeFileSync(path.join(outDir, "task29_skirt_44_astm.dxf"), dxfStr, "utf8");
  }

  const pdfSha = crypto.createHash("sha256").update(pdfBuf).digest("hex");
  const dxfSha = crypto.createHash("sha256").update(dxfStr, "utf8").digest("hex");

  console.log(`\n✅ PDF A4 Tiled 1:1: ${pageCount} pages, ${pdfBuf.length} bytes, SHA-256=${pdfSha.slice(0, 16)}...`);
  console.log(`✅ DXF ASTM 1:1: ${dxfStr.length} bytes, SHA-256=${dxfSha.slice(0, 16)}...`);
  console.log(`✅ Total cut area (with symmetric front): ${Math.round(totalAreaCm2)} cm²`);
  console.log("Task 29 Skirt Size 44 Verification: PASS (Status remains ALGORITHMIC_VERIFIED until physical sewing)");
}

main().catch((err) => {
  console.error("❌ FAIL:", err);
  process.exit(1);
});
