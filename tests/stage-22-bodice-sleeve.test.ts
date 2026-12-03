import test from "node:test";
import assert from "node:assert/strict";
import { BodiceGenerator } from "../src/modules/constructor/geometry/generators/bodice.generator";
import { SleeveGenerator } from "../src/modules/constructor/geometry/generators/sleeve.generator";
import { AutoGradingEngine } from "../src/modules/constructor/geometry/auto-grading.engine";
import { GOST_FEMALE_PRESETS } from "../src/modules/measurements/measurement-categories.config";

test("STAGE 22B & 22D: Basic Bodice Block & Armhole-Compatible Set-In Sleeve Generators", async (t) => {
  const bodiceGen = new BodiceGenerator();
  const sleeveGen = new SleeveGenerator();
  const m44 = GOST_FEMALE_PRESETS.find((p) => p.sizeCode === "44")!.measurementsMm;

  await t.test("1. Basic Bodice (FITTED/SEMI_FITTED/STRAIGHT): balance, bust dart, side seam equality & armhole arc", () => {
    const fitted = bodiceGen.draft(m44, { style: "FITTED" });
    const straight = bodiceGen.draft(m44, { style: "STRAIGHT" });

    assert.equal(fitted.success, true);
    assert.equal(straight.success, true);
    assert.equal(fitted.pieces.length, 2);
    assert.equal(fitted.validation.isClosedLoops, true);
    assert.equal(fitted.validation.hasSelfIntersections, false);
    assert.equal(fitted.validation.seamBalanceOk, true);
    assert.ok(fitted.calculations.sideSeamDiffMm <= 0.1);
    assert.equal(fitted.calculations.frontBalanceMm, m44.frontWaistLengthMm - m44.backWaistLengthMm);
    assert.ok(fitted.calculations.totalArmholeLengthMm > 300);

    // Straight bodice has larger chest ease than fitted bodice
    assert.ok(straight.calculations.totalGridWidthMm > fitted.calculations.totalGridWidthMm);
  });

  await t.test("2. Set-In Sleeve (BASIC/NARROW/WIDE, LONG/SHORT): constructive armhole compatibility & underarm balance", () => {
    const bodice = bodiceGen.draft(m44, { style: "FITTED" });
    const longBasic = sleeveGen.draft(m44, {
      style: "BASIC",
      lengthMode: "LONG",
      armholeLengthMm: bodice.calculations.totalArmholeLengthMm,
    });
    const shortNarrow = sleeveGen.draft(m44, {
      style: "NARROW",
      lengthMode: "SHORT",
      armholeLengthMm: bodice.calculations.totalArmholeLengthMm,
    });
    const longWide = sleeveGen.draft(m44, {
      style: "WIDE",
      lengthMode: "LONG",
      armholeLengthMm: bodice.calculations.totalArmholeLengthMm,
    });

    assert.equal(longBasic.success, true);
    assert.equal(shortNarrow.success, true);
    assert.equal(longWide.success, true);
    assert.ok(longBasic.calculations.underarmSeamDiffMm <= 0.1);
    assert.ok(longWide.calculations.sleeveWidthMm > longBasic.calculations.sleeveWidthMm);
    assert.ok(shortNarrow.calculations.effectiveLengthMm < longBasic.calculations.effectiveLengthMm);
    assert.ok(longBasic.calculations.capArcLengthMm > 300);
  });

  await t.test("3. Bodice + Sleeve pass Stage 21 Auto-Grading (40–54) monotonically", () => {
    const bodice = bodiceGen.draft(m44, { style: "FITTED" });
    const sleeve = sleeveGen.draft(m44, {
      style: "BASIC",
      lengthMode: "LONG",
      armholeLengthMm: bodice.calculations.totalArmholeLengthMm,
    });
    const allPieces = [...bodice.pieces, ...sleeve.pieces].map((p, i) => ({
      id: `bs-p-${i}`,
      name: p.name,
      pieceCategory: p.pieceCategory,
      geometryJson: p.geometryJson,
    }));
    const grading = AutoGradingEngine.gradeProjectPieces({
      pieces: allPieces,
      baseSize: "44",
      baseHeight: "164-170",
    });
    assert.equal(grading.sizeGrid.length, 8);
    assert.equal(grading.sequenceAudit.isMonotonic, true);
  });
});
