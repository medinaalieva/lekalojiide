/**
 * LEKALOZHIYDE — Tailored Jacket & Coat Parametric Generator (STAGE 22E)
 * Methodology: EMKO SEV / TsNIIShP Outerwear Construction (Matuzova E.M., 1983)
 *
 * Supports both JACKET (Жакет) and COAT (Пальто) with outerwear eases,
 * front extension & lapel (борт и лацкан), tailored collar (воротник),
 * front facing (подборт), set-in sleeve, and a separate lining system
 * (подкладка полочки, подкладка спинки со складкой на свободу +20 мм, подкладка рукава).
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

export class OuterwearGenerator implements IGarmentGenerator {
  readonly category: "JACKET" | "COAT";
  readonly label: string;
  readonly methodology = "ЕМКО СЭВ / ЦНИИШП — Верхняя одежда с подкладкой (Матузова Е.М., 1983)";
  readonly requiredMeasurements: string[];

  readonly styles = [
    { code: "SINGLE_BREASTED", label: "Однобортное с лацканом", description: "Полузанос +25 мм, отложной воротник и подкладка" },
    { code: "DOUBLE_BREASTED", label: "Двубортное с широким лацканом", description: "Полузанос +75 мм, глубокий запах, подборт и подкладка" },
  ];

  readonly defaultOptions: Record<string, any>;

  constructor(category: "JACKET" | "COAT") {
    this.category = category;
    this.label = category === "COAT" ? "Женское пальто" : "Женский жакет";
    this.requiredMeasurements = [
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
      "sleeveLengthMm",
      "upperArmGirthMm",
      "wristGirthMm",
      category === "COAT" ? "coatLengthMm" : "jacketLengthMm",
    ];
    this.defaultOptions = {
      style: "SINGLE_BREASTED",
      chestEaseMm: category === "COAT" ? 85 : 55,
      waistEaseMm: category === "COAT" ? 75 : 45,
      hipEaseMm: category === "COAT" ? 65 : 40,
      armEaseMm: category === "COAT" ? 85 : 65,
      includeLining: true,
    };
  }

  draft(
    measurementsMm: Record<string, number>,
    options: Record<string, any> = {}
  ): UniversalDraftingReport {
    const isCoat = this.category === "COAT";
    const style = (options.style || "SINGLE_BREASTED") as "SINGLE_BREASTED" | "DOUBLE_BREASTED";
    const includeLining = options.includeLining !== false;

    const Pg = options.chestEaseMm ?? (isCoat ? 85 : 55);
    const Pt = options.waistEaseMm ?? (isCoat ? 75 : 45);
    const Pb = options.hipEaseMm ?? (isCoat ? 65 : 40);
    const Pop = options.armEaseMm ?? (isCoat ? 85 : 65);

    const Dts = measurementsMm.backWaistLengthMm ?? 400;
    const Hb = measurementsMm.hipHeightMm ?? 190;
    const Sb = measurementsMm.hipHalfGirthMm ?? 480;
    const Ssh = measurementsMm.neckHalfGirthMm ?? 180;
    const garmentLen = isCoat
      ? (measurementsMm.coatLengthMm ?? 1120)
      : (measurementsMm.jacketLengthMm ?? 640);

    // Base bodice with outerwear eases and deepened armhole
    const bodice = new BodiceGenerator().draft(measurementsMm, {
      style: "SEMI_FITTED",
      chestEaseMm: Pg,
      waistEaseMm: Pt,
      armholeDepthEaseMm: isCoat ? 40 : 28,
    });

    const Y_waist = -Dts;
    const Y_hip = -(Dts + Hb);
    const Y_hem = -garmentLen;
    const W_hip_back = Number((0.5 * (Sb + Pb) - 10).toFixed(2));
    const W_hip_front = Number((0.5 * (Sb + Pb) + 10).toFixed(2));

    // Front buttoning overlap (полузанос) & lapel
    const overlapMm = style === "DOUBLE_BREASTED" ? 75 : 25;
    const lapelBreakY = Number((Y_waist * 0.62).toFixed(2));
    const lapelPointX = -overlapMm - (style === "DOUBLE_BREASTED" ? 30 : 18);
    const lapelPointY = Number((lapelBreakY + 95).toFixed(2));
    const facingWidthMm = overlapMm + 55; // Подборт ширина

    const bOrig = bodice.pieces[0].geometryJson.points;
    const fOrig = bodice.pieces[1].geometryJson.points;

    // 1. SHELL BACK (Спинка со средним швом)
    const backPts = [
      ...bOrig.slice(0, 8),
      { id: "ow_b_hip", x: W_hip_back, y: Y_hip, type: "SMOOTH" as const },
      { id: "ow_b_hem", x: W_hip_back, y: Y_hem },
      { id: "ow_b_cb_hem", x: 0, y: Y_hem },
    ];
    const shellBack = buildDraftedPiece({
      name: isCoat ? "Спинка пальто со средним швом" : "Спинка жакета со средним швом",
      pieceCategory: "BACK",
      quantity: 2,
      isSymmetric: true,
      materialName: isCoat ? "Пальтовая шерсть" : "Костюмная ткань (Жакет)",
      points: backPts,
      seamAllowanceMm: 15,
      grainline: { x1: 75, y1: -100, x2: 75, y2: Y_hem + 80 },
      notches: [
        { x: backPts[7].x, y: Y_waist, name: "Линия талии" },
        { x: W_hip_back, y: Y_hip, name: "Линия бёдер" },
      ],
    });

    // 2. SHELL FRONT WITH FRONT EDGE & LAPEL (Полочка с бортом и лацканом)
    const frontPts = [
      { id: "ow_f_lapel_pt", x: lapelPointX, y: lapelPointY },
      { id: "ow_f_neck_sh", x: fOrig[2].x, y: fOrig[2].y },
      ...fOrig.slice(3, 11), // bust dart, shoulder, armhole, side waist
      { id: "ow_f_hip", x: W_hip_front, y: Y_hip, type: "SMOOTH" as const },
      { id: "ow_f_hem", x: W_hip_front, y: Y_hem },
      { id: "ow_f_edge_hem", x: -overlapMm, y: Y_hem },
      { id: "ow_f_lapel_break", x: -overlapMm, y: lapelBreakY },
    ];
    const shellFront = buildDraftedPiece({
      name: isCoat ? "Полочка пальто с бортом и лацканом" : "Полочка жакета с бортом и лацканом",
      pieceCategory: "FRONT",
      quantity: 2,
      isSymmetric: true,
      materialName: isCoat ? "Пальтовая шерсть" : "Костюмная ткань (Жакет)",
      points: frontPts,
      seamAllowanceMm: 15,
      grainline: { x1: 60, y1: -120, x2: 60, y2: Y_hem + 80 },
      notches: [
        { x: -overlapMm, y: lapelBreakY, name: "Уровень перегиба лацкана / верхняя пуговица" },
        { x: W_hip_front, y: Y_hip, name: "Линия бёдер" },
      ],
      internalLines: [
        {
          name: "Линия полузаноса (середина переда)",
          role: "STYLE_LINE",
          points: [
            { x: 0, y: lapelBreakY },
            { x: 0, y: Y_hem },
          ],
        },
        {
          name: "Линия перегиба лацкана",
          role: "FOLD",
          points: [
            { x: Number((fOrig[2].x - 5).toFixed(2)), y: Number((fOrig[2].y - 12).toFixed(2)) },
            { x: -overlapMm + 4, y: lapelBreakY },
          ],
        },
      ],
    });

    // 3. SHELL SLEEVE (Рукав, согласованный с углублённой проймой верхней одежды)
    const sleeveReport = new SleeveGenerator().draft(measurementsMm, {
      style: "WIDE",
      lengthMode: "LONG",
      armEaseMm: Pop,
      armholeLengthMm: bodice.calculations.totalArmholeLengthMm,
    });
    const shellSleeve = sleeveReport.pieces[0];

    // 4. TAILORED COLLAR (Воротник отложной — длина согласована с горловиной спинки и полочки)
    const backNeckArc = polylineLengthMm([bOrig[0], bOrig[1], bOrig[2]]);
    const frontNeckHalf = Number((Ssh * 0.42).toFixed(2));
    const collarHalfLen = Number((backNeckArc + frontNeckHalf).toFixed(2));
    const collarStandW = 32;
    const collarFallW = isCoat ? 62 : 52;
    const collarTotalW = collarStandW + collarFallW;

    const collarPiece = buildDraftedPiece({
      name: "Воротник отложной со стойкой",
      pieceCategory: "COLLAR",
      quantity: 2,
      isSymmetric: true,
      materialName: isCoat ? "Пальтовая шерсть" : "Костюмная ткань (Жакет)",
      points: [
        { id: "col_cb_neck", x: 0, y: 0 },
        { id: "col_mid_neck", x: Number((collarHalfLen * 0.55).toFixed(2)), y: 6, type: "SMOOTH" as const },
        { id: "col_front_neck", x: collarHalfLen, y: 18 },
        { id: "col_front_tip", x: collarHalfLen + 15, y: 18 + collarTotalW },
        { id: "col_cb_outer", x: 0, y: collarTotalW },
      ],
      seamAllowanceMm: 10,
      grainline: { x1: 25, y1: 15, x2: 25, y2: collarTotalW - 15 },
      notches: [{ x: backNeckArc, y: 4, name: "Плечевой шов" }],
      internalLines: [
        {
          name: "Линия перегиба стойки воротника",
          role: "FOLD",
          points: [
            { x: 0, y: collarStandW },
            { x: collarHalfLen, y: 18 + collarStandW },
          ],
        },
      ],
    });

    // 5. FRONT FACING (Подборт, точно повторяющий срез борта и лацкана)
    const facingInnerX = Number((-overlapMm + facingWidthMm).toFixed(2));
    const facingPiece = buildDraftedPiece({
      name: "Подборт (обтачка борта и лацкана)",
      pieceCategory: "FACING",
      quantity: 2,
      isSymmetric: true,
      materialName: isCoat ? "Пальтовая шерсть" : "Костюмная ткань (Жакет)",
      points: [
        { id: "fac_lapel_pt", x: lapelPointX, y: lapelPointY },
        { id: "fac_neck_sh", x: fOrig[2].x, y: fOrig[2].y },
        { id: "fac_sh_inner", x: fOrig[2].x + 35, y: fOrig[2].y - 10 },
        { id: "fac_inner_mid", x: facingInnerX, y: Y_waist, type: "SMOOTH" as const },
        { id: "fac_inner_hem", x: facingInnerX, y: Y_hem },
        { id: "fac_edge_hem", x: -overlapMm, y: Y_hem },
        { id: "fac_lapel_break", x: -overlapMm, y: lapelBreakY },
      ],
      seamAllowanceMm: 10,
      grainline: { x1: 10, y1: lapelBreakY, x2: 10, y2: Y_hem + 80 },
    });

    const pieces = [shellBack, shellFront, shellSleeve, collarPiece, facingPiece];

    // 6–8. SEPARATE LINING CONSTRUCTIVE SYSTEM (Подкладка полочки, спинки со складкой +20 мм, рукава)
    if (includeLining) {
      const liningHemY = Y_hem + 25; // подкладка короче низа на величину подгибки

      // 6. Lining Front (inset by facing width!)
      const liningFront = buildDraftedPiece({
        name: "Подкладка полочки",
        pieceCategory: "LINING_FRONT",
        quantity: 2,
        isSymmetric: true,
        materialName: "Вискозная подкладка",
        points: [
          { id: "lf_top_inner", x: fOrig[2].x + 35, y: fOrig[2].y - 10 },
          ...fOrig.slice(6, 11), // shoulder end, armhole, side waist
          { id: "lf_hip", x: W_hip_front, y: Y_hip, type: "SMOOTH" as const },
          { id: "lf_hem", x: W_hip_front, y: liningHemY },
          { id: "lf_inner_hem", x: facingInnerX, y: liningHemY },
          { id: "lf_inner_waist", x: facingInnerX, y: Y_waist },
        ],
        seamAllowanceMm: 15,
        grainline: { x1: facingInnerX + 45, y1: -150, x2: facingInnerX + 45, y2: liningHemY + 60 },
      });

      // 7. Lining Back with +20 mm center-back ease pleat (складка на свободу движения)
      const pleatMm = 20;
      const liningBack = buildDraftedPiece({
        name: "Подкладка спинки со складкой на свободу (+20 мм)",
        pieceCategory: "LINING_BACK",
        quantity: 1,
        isSymmetric: true,
        materialName: "Вискозная подкладка",
        points: [
          { id: "lb_cb_neck", x: -pleatMm, y: bOrig[0].y },
          ...bOrig.slice(1, 8),
          { id: "lb_hip", x: W_hip_back, y: Y_hip, type: "SMOOTH" as const },
          { id: "lb_hem", x: W_hip_back, y: liningHemY },
          { id: "lb_cb_hem", x: -pleatMm, y: liningHemY },
        ],
        seamAllowanceMm: 15,
        grainline: { x1: 60, y1: -120, x2: 60, y2: liningHemY + 60 },
        internalLines: [
          {
            name: "Складка на свободу спинки (20 мм)",
            role: "FOLD",
            points: [
              { x: 0, y: bOrig[0].y },
              { x: 0, y: liningHemY },
            ],
          },
        ],
      });

      // 8. Lining Sleeve
      const liningSleeve = buildDraftedPiece({
        name: "Подкладка рукава",
        pieceCategory: "LINING_SLEEVE",
        quantity: 2,
        isSymmetric: true,
        materialName: "Вискозная подкладка",
        points: shellSleeve.geometryJson.points.map((p, idx) => ({
          ...p,
          id: `ls_${idx + 1}`,
          y: p.y < -400 ? p.y + 20 : p.y, // 20 mm shorter at cuff hem
        })),
        seamAllowanceMm: 15,
        grainline: shellSleeve.geometryJson.grainline!,
      });

      pieces.push(liningFront, liningBack, liningSleeve);
    }

    const validation = validateDraftedPieces(pieces, true);

    return {
      success: validation.isClosedLoops && !validation.hasSelfIntersections,
      category: this.category,
      style,
      model: `${this.label} (${style}${includeLining ? ", с подкладкой" : ""})`,
      methodology: this.methodology,
      status: "ALGORITHMIC_VERIFIED",
      pieces,
      measurements: {
        ...bodice.measurements,
        hipHalfGirthMm: Sb,
        hipHeightMm: Hb,
        [isCoat ? "coatLengthMm" : "jacketLengthMm"]: garmentLen,
      },
      eases: { chestEaseMm: Pg, waistEaseMm: Pt, hipEaseMm: Pb, armEaseMm: Pop },
      calculations: {
        ...bodice.calculations,
        overlapMm,
        facingWidthMm,
        collarHalfLengthMm: collarHalfLen,
        liningPiecesCount: includeLining ? 3 : 0,
        sleeve: sleeveReport.calculations,
      },
      validation,
      warnings: [...bodice.warnings, ...sleeveReport.warnings],
    };
  }
}
