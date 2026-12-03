/**
 * LEKALOZHIYDE — Women's Dress Parametric Generator (STAGE 22C)
 * Methodology: EMKO SEV / TsNIIShP (Matuzova E.M., 1983)
 *
 * Styles:
 * - STRAIGHT (прямое цельнокроеное)
 * - FITTED (прилегающее цельнокроеное)
 * - LOOSE (свободное трапециевидное)
 * - WAIST_SEAM (отрезное по талии с вариантами юбки: STRAIGHT_SKIRT | A_LINE_SKIRT | FLARED_SKIRT)
 * Composes real BodiceGenerator + Skirt lower construction + optional SleeveGenerator.
 */

import {
  IGarmentGenerator,
  UniversalDraftingReport,
  buildDraftedPiece,
  validateDraftedPieces,
  polylineLengthMm,
} from "./garment-generator.interface";
import { BodiceGenerator } from "./bodice.generator";
import { SleeveGenerator } from "./sleeve.generator";

export class DressGenerator implements IGarmentGenerator {
  readonly category = "DRESS" as const;
  readonly label = "Женское платье";
  readonly methodology = "ЕМКО СЭВ / ЦНИИШП (Матузова Е.М., 1983)";
  readonly requiredMeasurements = [
    "chestHalfGirthMm",
    "waistHalfGirthMm",
    "hipHalfGirthMm",
    "neckHalfGirthMm",
    "backWidthMm",
    "chestWidthMm",
    "shoulderWidthMm",
    "backWaistLengthMm",
    "frontWaistLengthMm",
    "bustHeightMm",
    "bustCenterMm",
    "hipHeightMm",
    "dressLengthMm",
  ];

  readonly styles = [
    { code: "STRAIGHT", label: "Прямое платье", description: "Цельнокроеное прямое платье с умеренным прилеганием" },
    { code: "FITTED", label: "Прилегающее платье-футляр", description: "Цельнокроеное прилегающее с талиевыми вытачками" },
    { code: "LOOSE", label: "Свободное платье", description: "Свободный А-силуэт без талиевых вытачек" },
    { code: "WAIST_SEAM", label: "Отрезное по талии", description: "Раздельный лиф + юбочная часть (прямая / А-силуэт / расклешённая)" },
  ];

  readonly defaultOptions = {
    style: "FITTED",
    skirtVariant: "STRAIGHT_SKIRT", // STRAIGHT_SKIRT | A_LINE_SKIRT | FLARED_SKIRT
    includeSleeve: true,
    chestEaseMm: 35,
    waistEaseMm: 25,
    hipEaseMm: 30,
  };

  draft(
    measurementsMm: Record<string, number>,
    options: Record<string, any> = {}
  ): UniversalDraftingReport {
    const style = (options.style || "FITTED") as "STRAIGHT" | "FITTED" | "LOOSE" | "WAIST_SEAM";
    const skirtVariant = (options.skirtVariant || "STRAIGHT_SKIRT") as
      | "STRAIGHT_SKIRT"
      | "A_LINE_SKIRT"
      | "FLARED_SKIRT";
    const includeSleeve = options.includeSleeve !== false;

    const Dts = measurementsMm.backWaistLengthMm ?? 400;
    const Hb = measurementsMm.hipHeightMm ?? 190;
    const Sb = measurementsMm.hipHalfGirthMm ?? 480;
    const Dpl = measurementsMm.dressLengthMm ?? 1050;
    const Pb = options.hipEaseMm ?? (style === "LOOSE" ? 60 : style === "STRAIGHT" ? 40 : 30);

    const bodiceStyle =
      style === "LOOSE" ? "STRAIGHT" : style === "STRAIGHT" ? "SEMI_FITTED" : "FITTED";
    const bodice = new BodiceGenerator().draft(measurementsMm, {
      style: bodiceStyle,
      chestEaseMm: options.chestEaseMm ?? (style === "LOOSE" ? 65 : style === "STRAIGHT" ? 45 : 35),
      waistEaseMm: options.waistEaseMm ?? (style === "LOOSE" ? 60 : style === "STRAIGHT" ? 35 : 25),
    });

    const Y_waist = -Dts;
    const Y_hip = -(Dts + Hb);
    const Y_hem = -Dpl;
    const skirtLen = Math.max(250, Dpl - Dts);

    const W_hip_back = Number((0.5 * (Sb + Pb) - 10).toFixed(2));
    const W_hip_front = Number((0.5 * (Sb + Pb) + 10).toFixed(2));
    const hemFlare =
      skirtVariant === "FLARED_SKIRT"
        ? 90
        : skirtVariant === "A_LINE_SKIRT" || style === "LOOSE"
        ? 45
        : 0;

    const pieces = [];
    let sideSeamDiffMm = 0;

    if (style === "WAIST_SEAM") {
      // Separate Bodice Back + Bodice Front + Skirt Front + Skirt Back
      pieces.push(...bodice.pieces);

      const frontSkirtW = W_hip_front;
      const backSkirtW = W_hip_back;
      const frontWaistX = bodice.pieces[1].geometryJson.points[10].x; // fb_side_waist
      const backWaistX = bodice.pieces[0].geometryJson.points[7].x;   // bb_side_waist

      const skirtFrontPts = [
        { id: "dsf_1", x: 0, y: 0 },
        { id: "dsf_2", x: frontWaistX, y: 0 },
        { id: "dsf_3", x: frontSkirtW, y: -Hb, type: "SMOOTH" as const },
        { id: "dsf_4", x: frontSkirtW + hemFlare, y: -skirtLen },
        { id: "dsf_5", x: 0, y: -skirtLen },
      ];
      const skirtBackPts = [
        { id: "dsb_1", x: 0, y: 0 },
        { id: "dsb_2", x: backWaistX, y: 0 },
        { id: "dsb_3", x: backSkirtW, y: -Hb, type: "SMOOTH" as const },
        { id: "dsb_4", x: backSkirtW + hemFlare, y: -skirtLen },
        { id: "dsb_5", x: 0, y: -skirtLen },
      ];

      pieces.push(
        buildDraftedPiece({
          name: "Юбка платья — Перед",
          pieceCategory: "SKIRT_FRONT",
          quantity: 1,
          isSymmetric: true,
          materialName: "Основная ткань (Платье)",
          points: skirtFrontPts,
          seamAllowanceMm: 15,
          grainline: { x1: 70, y1: -40, x2: 70, y2: -skirtLen + 50 },
          notches: [{ x: frontSkirtW, y: -Hb, name: "Линия бёдер" }],
        }),
        buildDraftedPiece({
          name: "Юбка платья — Спинка",
          pieceCategory: "SKIRT_BACK",
          quantity: 2,
          isSymmetric: true,
          materialName: "Основная ткань (Платье)",
          points: skirtBackPts,
          seamAllowanceMm: 15,
          grainline: { x1: 70, y1: -40, x2: 70, y2: -skirtLen + 50 },
          notches: [{ x: backSkirtW, y: -Hb, name: "Линия бёдер" }],
        })
      );

      sideSeamDiffMm = Number(
        Math.abs(
          polylineLengthMm([skirtFrontPts[1], skirtFrontPts[2], skirtFrontPts[3]]) -
            polylineLengthMm([skirtBackPts[1], skirtBackPts[2], skirtBackPts[3]])
        ).toFixed(2)
      );
    } else {
      // Integral full-length Dress Back & Dress Front extending Bodice to Y_hem
      const bOrig = bodice.pieces[0].geometryJson.points;
      const fOrig = bodice.pieces[1].geometryJson.points;

      const dressBackPts = [
        ...bOrig.slice(0, 8), // neck, shoulder, armhole, side waist
        { id: "db_side_hip", x: W_hip_back, y: Y_hip, type: "SMOOTH" as const },
        { id: "db_side_hem", x: W_hip_back + hemFlare, y: Y_hem },
        { id: "db_cb_hem", x: 0, y: Y_hem },
      ];

      const dressFrontPts = [
        ...fOrig.slice(0, 11), // neck, bust dart, shoulder, armhole, side waist
        { id: "df_side_hip", x: W_hip_front, y: Y_hip, type: "SMOOTH" as const },
        { id: "df_side_hem", x: W_hip_front + hemFlare, y: Y_hem },
        { id: "df_cf_hem", x: 0, y: Y_hem },
      ];

      pieces.push(
        buildDraftedPiece({
          name: "Спинка платья",
          pieceCategory: "BACK",
          quantity: 2,
          isSymmetric: true,
          materialName: "Основная ткань (Платье)",
          points: dressBackPts,
          seamAllowanceMm: 15,
          grainline: { x1: 65, y1: -100, x2: 65, y2: Y_hem + 80 },
          notches: [
            { x: dressBackPts[7].x, y: Y_waist, name: "Линия талии" },
            { x: W_hip_back, y: Y_hip, name: "Линия бёдер" },
          ],
          internalLines: bodice.pieces[0].geometryJson.internalLines || [],
        }),
        buildDraftedPiece({
          name: "Полочка платья",
          pieceCategory: "FRONT",
          quantity: 1,
          isSymmetric: true,
          materialName: "Основная ткань (Платье)",
          points: dressFrontPts,
          seamAllowanceMm: 15,
          grainline: { x1: 65, y1: -100, x2: 65, y2: Y_hem + 80 },
          notches: [
            { x: dressFrontPts[10].x, y: Y_waist, name: "Линия талии" },
            { x: W_hip_front, y: Y_hip, name: "Линия бёдер" },
          ],
          internalLines: bodice.pieces[1].geometryJson.internalLines || [],
        })
      );

      sideSeamDiffMm = Number(
        Math.abs(
          polylineLengthMm([dressBackPts[6], dressBackPts[7], dressBackPts[8], dressBackPts[9]]) -
            polylineLengthMm([dressFrontPts[9], dressFrontPts[10], dressFrontPts[11], dressFrontPts[12]])
        ).toFixed(2)
      );
    }

    let sleeveCalc: Record<string, any> = {};
    if (includeSleeve && measurementsMm.sleeveLengthMm && measurementsMm.upperArmGirthMm) {
      const sleeve = new SleeveGenerator().draft(measurementsMm, {
        style: style === "LOOSE" ? "WIDE" : "BASIC",
        lengthMode: options.sleeveLengthMode || "LONG",
        armholeLengthMm: bodice.calculations.totalArmholeLengthMm,
      });
      pieces.push(...sleeve.pieces);
      sleeveCalc = sleeve.calculations;
    }

    const seamBalanceOk = sideSeamDiffMm <= 6.0;
    const validation = validateDraftedPieces(pieces, seamBalanceOk);

    return {
      success: validation.isClosedLoops && !validation.hasSelfIntersections && seamBalanceOk,
      category: this.category,
      style,
      model: `Женское платье (${style}, юбка ${skirtVariant})`,
      methodology: this.methodology,
      status: "ALGORITHMIC_VERIFIED",
      pieces,
      measurements: {
        ...bodice.measurements,
        hipHalfGirthMm: Sb,
        hipHeightMm: Hb,
        dressLengthMm: Dpl,
      },
      eases: { ...bodice.eases, hipEaseMm: Pb },
      calculations: {
        ...bodice.calculations,
        skirtLengthMm: skirtLen,
        hemFlareMm: hemFlare,
        sideSeamDiffMm,
        sleeve: sleeveCalc,
      },
      validation,
      warnings: [...bodice.warnings],
    };
  }
}
