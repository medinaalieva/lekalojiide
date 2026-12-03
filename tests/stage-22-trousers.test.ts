import test from "node:test";
import assert from "node:assert/strict";
import { TrousersGenerator } from "../src/modules/constructor/geometry/generators/trousers.generator";
import { AutoGradingEngine } from "../src/modules/constructor/geometry/auto-grading.engine";
import { PdfPatternGenerator } from "../src/modules/constructor/exporters/pdf-pattern-generator";
import { DxfExporter } from "../src/modules/constructor/exporters/dxf-exporter";
import { GOST_FEMALE_PRESETS } from "../src/modules/measurements/measurement-categories.config";

test("STAGE 22A: Women's Trousers Parametric Generator (Straight/Tapered/Wide, Rise, Balance, Grading & Export)", async (t) => {
  const gen = new TrousersGenerator();
  const m44 = GOST_FEMALE_PRESETS.find((p) => p.sizeCode === "44")!.measurementsMm;

  await t.test("1. Classic Straight Trousers (MEDIUM rise): 5 pieces, closed loops, 0 self-intersections, seam balance", () => {
    const res = gen.draft(m44, { style: "STRAIGHT", rise: "MEDIUM" });
    assert.equal(res.success, true);
    assert.equal(res.status, "ALGORITHMIC_VERIFIED");
    assert.equal(res.pieces.length, 5);
    assert.deepEqual(
      res.pieces.map((p) => p.pieceCategory),
      ["TROUSER_FRONT", "TROUSER_BACK", "WAISTBAND", "POCKET", "FACING"]
    );
    assert.equal(res.validation.isClosedLoops, true);
    assert.equal(res.validation.hasSelfIntersections, false);
    assert.equal(res.validation.seamBalanceOk, true);
    assert.equal(res.validation.allPiecesHaveGrainline, true);
    assert.equal(res.validation.allPiecesHaveAllowance, true);
    assert.ok(res.calculations.backBalanceLiftMm > 0, "Back panel must include constructive seat balance lift");
  });

  await t.test("2. Styles (TAPERED vs STRAIGHT vs WIDE) & Waist Rise (HIGH vs LOW) change constructive geometry", () => {
    const tapered = gen.draft(m44, { style: "TAPERED", rise: "LOW" });
    const wide = gen.draft(m44, { style: "WIDE", rise: "HIGH" });
    assert.equal(tapered.success, true);
    assert.equal(wide.success, true);

    // Wide trouser front area must strictly exceed tapered front area
    assert.ok(wide.pieces[0].areaMm2 > tapered.pieces[0].areaMm2);

    // High rise waist Y (+20 mm) must be strictly higher than low rise waist Y (-30 mm)
    assert.equal(wide.pieces[0].geometryJson.points[0].y, 20);
    assert.equal(tapered.pieces[0].geometryJson.points[0].y, -30);
  });

  await t.test("3. Compatibility with Stage 21 Auto-Grading (40–54) and 1:1 PDF A4 / ASTM DXF Exporters", () => {
    const res = gen.draft(m44, { style: "STRAIGHT", rise: "MEDIUM" });
    const grading = AutoGradingEngine.gradeProjectPieces({
      pieces: res.pieces.map((p, i) => ({
        id: `tr-p-${i}`,
        name: p.name,
        pieceCategory: p.pieceCategory,
        geometryJson: p.geometryJson,
      })),
      baseSize: "44",
      baseHeight: "164-170",
    });
    assert.equal(grading.sizeGrid.length, 8);
    assert.equal(grading.sequenceAudit.isMonotonic, true);

    const pdf = PdfPatternGenerator.generateTiledA4Pdf({
      projectTitle: "Брюки 44",
      sizeCode: "44",
      heightCode: "164-170",
      format: "A4",
      pieces: res.pieces.map((p) => ({
        name: p.name,
        category: p.pieceCategory,
        quantity: p.quantity,
        geometry: p.geometryJson,
      })),
    });
    const pdfStr = pdf.toString("utf8");
    assert.ok(pdfStr.startsWith("%PDF-1.4"));
    assert.ok(pdfStr.includes("283.46 283.46 re"));

    const dxf = DxfExporter.generateAstmDxf(
      res.pieces.map((p) => ({
        name: p.name,
        category: p.pieceCategory,
        quantity: p.quantity,
        size: "44",
        geometry: p.geometryJson,
      }))
    );
    assert.ok(dxf.includes("Передняя половинка брюк"));
    assert.ok(dxf.includes("Мешковина кармана брюк"));
    assert.ok(dxf.includes("Гульфик"));
  });
});
