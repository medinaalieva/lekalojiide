/**
 * LEKALOZHIYDE — Women's Trousers Parametric Generator (STAGE 22A)
 * Methodology: EMKO SEV / TsNIIShP (Matuzova E.M., 1983)
 *
 * Styles: STRAIGHT (классические прямые), TAPERED (зауженные), WIDE (широкие)
 * Waist rise: HIGH (+20 mm), MEDIUM (0 mm), LOW (-30 mm)
 * Pieces: Front Panel, Back Panel (with seat balance lift), Waistband, Front Pocket Bag, Fly Shield (Гульфик)
 */

import {
  IGarmentGenerator,
  UniversalDraftingReport,
  buildDraftedPiece,
  validateDraftedPieces,
  polylineLengthMm,
} from "./garment-generator.interface";

export class TrousersGenerator implements IGarmentGenerator {
  readonly category = "TROUSERS" as const;
  readonly label = "Женские брюки";
  readonly methodology = "ЕМКО СЭВ / ЦНИИШП (Матузова Е.М., 1983)";
  readonly requiredMeasurements = [
    "waistHalfGirthMm",
    "hipHalfGirthMm",
    "seatDepthMm",
    "trouserLengthMm",
    "inseamLengthMm",
    "thighGirthMm",
  ];

  readonly styles = [
    { code: "STRAIGHT", label: "Классические прямые", description: "Прямой силуэт от колена до низа со стрелками" },
    { code: "TAPERED", label: "Зауженные книзу", description: "Заужение по колену и низу (−30 мм)" },
    { code: "WIDE", label: "Широкие (Палаццо)", description: "Расширение от линии бёдер (+60 мм по низу)" },
  ];

  readonly defaultOptions = {
    style: "STRAIGHT",
    rise: "MEDIUM", // HIGH | MEDIUM | LOW
    waistEaseMm: 10,
    hipEaseMm: 20,
    hemWidthHalfMm: 210,
  };

  draft(
    measurementsMm: Record<string, number>,
    options: Record<string, any> = {}
  ): UniversalDraftingReport {
    const warnings: string[] = [];
    const St = measurementsMm.waistHalfGirthMm ?? 340;
    const Sb = measurementsMm.hipHalfGirthMm ?? 480;
    const Vs = measurementsMm.seatDepthMm ?? 255;
    const Dbr = measurementsMm.trouserLengthMm ?? 1030;
    const Dsh = measurementsMm.inseamLengthMm ?? 780;
    const Obed = measurementsMm.thighGirthMm ?? 550;

    if (Dbr <= Dsh) {
      throw new Error(`Длина брюк Дбр (${Dbr} мм) должна превышать длину шага Дш (${Dsh} мм)`);
    }

    const style = (options.style || "STRAIGHT") as "STRAIGHT" | "TAPERED" | "WIDE";
    const rise = (options.rise || "MEDIUM") as "HIGH" | "MEDIUM" | "LOW";
    const Pt = options.waistEaseMm ?? 10;
    const Pb = options.hipEaseMm ?? 20;

    const riseShiftMm = rise === "HIGH" ? 20 : rise === "LOW" ? -30 : 0;
    const Y_waist = riseShiftMm;
    const Y_seat = -Vs;
    const Y_hip = -Number((Vs * 0.72).toFixed(2));
    const Y_hem = -Dbr;
    const Y_knee = -Number((Vs + (Dbr - Vs) * 0.45).toFixed(2));

    // Constructive widths (EMKO SEV / TsNIIShP)
    const W_total = Sb + Pb; // 500 mm for size 44
    const frontWidthHip = 0.5 * W_total - 10; // 240 mm
    const backWidthHip = 0.5 * W_total + 10;  // 260 mm

    // Crotch extensions (Ширина шага передней и задней половинок)
    const frontCrotchExt = Number((0.1 * W_total + 5).toFixed(2)); // 55 mm
    const backCrotchExt = Number((0.2 * W_total + 10).toFixed(2)); // 110 mm

    // Hem and knee half-widths per style
    let frontHemHalf = 105;
    let backHemHalf = 115;
    let frontKneeHalf = 115;
    let backKneeHalf = 125;

    if (style === "TAPERED") {
      frontHemHalf = 82;
      backHemHalf = 92;
      frontKneeHalf = 100;
      backKneeHalf = 110;
    } else if (style === "WIDE") {
      frontHemHalf = 145;
      backHemHalf = 155;
      frontKneeHalf = 140;
      backKneeHalf = 150;
    }

    // Center crease axis (Линия заутюжки)
    const frontCreaseX = Number((frontWidthHip * 0.5).toFixed(2));
    const backCreaseX = Number((backWidthHip * 0.5).toFixed(2));

    // Waist dart volumes
    const frontWaistTarget = 0.5 * (St + Pt) - 5; // 170 mm
    const backWaistTarget = 0.5 * (St + Pt) + 5;  // 180 mm
    const frontDartW = Math.max(15, Math.min(35, Number((frontWidthHip - frontWaistTarget - 25).toFixed(2))));
    const backDartW = Math.max(20, Math.min(45, Number((backWidthHip - backWaistTarget - 25).toFixed(2))));

    // Back seat balance lift (+28 mm at center back waist)
    const backBalanceLiftMm = 28;

    // ------------------------------------------------------------------
    // PIECE 1: FRONT TROUSER PANEL (Передняя половинка брюк)
    // X=0 side seam direction, X=frontWidthHip center front, +frontCrotchExt crotch tip
    // ------------------------------------------------------------------
    const fSideWaistX = Number((frontWidthHip - frontWaistTarget - frontDartW).toFixed(2));
    const fDartLeftX = Number((frontCreaseX - frontDartW / 2).toFixed(2));
    const fDartRightX = Number((frontCreaseX + frontDartW / 2).toFixed(2));
    const fDartTipY = Number((Y_waist - 100).toFixed(2));

    const fKneeSideX = Number((frontCreaseX - frontKneeHalf).toFixed(2));
    const fKneeInseamX = Number((frontCreaseX + frontKneeHalf).toFixed(2));
    const fHemSideX = Number((frontCreaseX - frontHemHalf).toFixed(2));
    const fHemInseamX = Number((frontCreaseX + frontHemHalf).toFixed(2));

    const frontPoints = [
      { id: "tf_side_waist", x: fSideWaistX, y: Y_waist },
      { id: "tf_dart_l", x: fDartLeftX, y: Y_waist },
      { id: "tf_dart_tip", x: frontCreaseX, y: fDartTipY },
      { id: "tf_dart_r", x: fDartRightX, y: Y_waist },
      { id: "tf_cf_waist", x: frontWidthHip - 5, y: Y_waist - 8 },
      { id: "tf_cf_hip", x: frontWidthHip, y: Y_hip },
      { id: "tf_crotch_curve", x: frontWidthHip + frontCrotchExt * 0.45, y: Y_seat + 18, type: "SMOOTH" as const },
      { id: "tf_crotch_tip", x: frontWidthHip + frontCrotchExt, y: Y_seat },
      { id: "tf_knee_in", x: fKneeInseamX, y: Y_knee },
      { id: "tf_hem_in", x: fHemInseamX, y: Y_hem },
      { id: "tf_hem_side", x: fHemSideX, y: Y_hem },
      { id: "tf_knee_side", x: fKneeSideX, y: Y_knee },
      { id: "tf_hip_side", x: 0, y: Y_hip },
    ];

    const frontPiece = buildDraftedPiece({
      name: "Передняя половинка брюк",
      pieceCategory: "TROUSER_FRONT",
      quantity: 2,
      isSymmetric: true,
      materialName: "Костюмная ткань (Брюки)",
      points: frontPoints,
      seamAllowanceMm: 15,
      grainline: { x1: frontCreaseX, y1: Y_hip, x2: frontCreaseX, y2: Y_hem + 80 },
      notches: [
        { x: 0, y: Y_hip, name: "Линия бёдер (бок)" },
        { x: fKneeSideX, y: Y_knee, name: "Линия колена (бок)" },
        { x: fKneeInseamX, y: Y_knee, name: "Линия колена (шаг)" },
      ],
      internalLines: [
        {
          name: "Линия заутюжки (стрелка)",
          role: "FOLD",
          points: [
            { x: frontCreaseX, y: Y_hip },
            { x: frontCreaseX, y: Y_hem },
          ],
        },
        {
          name: "Линия входа в карман",
          role: "STYLE_LINE",
          points: [
            { x: Number((fSideWaistX + 35).toFixed(2)), y: Y_waist - 2 },
            { x: Number((fSideWaistX * 0.15 + 3).toFixed(2)), y: Number((Y_waist + (Y_hip - Y_waist) * 0.85).toFixed(2)) },
          ],
        },
      ],
    });

    // ------------------------------------------------------------------
    // PIECE 2: BACK TROUSER PANEL (Задняя половинка брюк с балансом)
    // ------------------------------------------------------------------
    const bSideWaistX = Number((backWidthHip - backWaistTarget - backDartW).toFixed(2));
    const bDartLeftX = Number((backCreaseX - backDartW / 2).toFixed(2));
    const bDartRightX = Number((backCreaseX + backDartW / 2).toFixed(2));
    const bDartTipY = Number((Y_waist - 135).toFixed(2));

    const bKneeSideX = Number((backCreaseX - backKneeHalf).toFixed(2));
    const bKneeInseamX = Number((backCreaseX + backKneeHalf).toFixed(2));
    const bHemSideX = Number((backCreaseX - backHemHalf).toFixed(2));
    const bHemInseamX = Number((backCreaseX + backHemHalf).toFixed(2));

    // Equalize inseam length from knee to hem (exact match with front)
    const backPoints = [
      { id: "tb_side_waist", x: bSideWaistX, y: Y_waist },
      { id: "tb_dart_l", x: bDartLeftX, y: Y_waist + backBalanceLiftMm * 0.45 },
      { id: "tb_dart_tip", x: backCreaseX, y: bDartTipY },
      { id: "tb_dart_r", x: bDartRightX, y: Y_waist + backBalanceLiftMm * 0.55 },
      { id: "tb_cb_waist", x: backWidthHip - 18, y: Y_waist + backBalanceLiftMm },
      { id: "tb_cb_hip", x: backWidthHip, y: Y_hip },
      { id: "tb_crotch_curve", x: backWidthHip + backCrotchExt * 0.45, y: Y_seat + 12, type: "SMOOTH" as const },
      { id: "tb_crotch_tip", x: backWidthHip + backCrotchExt, y: Y_seat - 10 },
      { id: "tb_knee_in", x: bKneeInseamX, y: Y_knee },
      { id: "tb_hem_in", x: bHemInseamX, y: Y_hem },
      { id: "tb_hem_side", x: bHemSideX, y: Y_hem },
      { id: "tb_knee_side", x: bKneeSideX, y: Y_knee },
      { id: "tb_hip_side", x: 0, y: Y_hip },
    ];

    const backPiece = buildDraftedPiece({
      name: "Задняя половинка брюк",
      pieceCategory: "TROUSER_BACK",
      quantity: 2,
      isSymmetric: true,
      materialName: "Костюмная ткань (Брюки)",
      points: backPoints,
      seamAllowanceMm: 15,
      grainline: { x1: backCreaseX, y1: Y_hip, x2: backCreaseX, y2: Y_hem + 80 },
      notches: [
        { x: 0, y: Y_hip, name: "Линия бёдер (бок)" },
        { x: bKneeSideX, y: Y_knee, name: "Линия колена (бок)" },
        { x: bKneeInseamX, y: Y_knee, name: "Линия колена (шаг)" },
      ],
      internalLines: [
        {
          name: "Линия заутюжки (стрелка)",
          role: "FOLD",
          points: [
            { x: backCreaseX, y: Y_hip },
            { x: backCreaseX, y: Y_hem },
          ],
        },
      ],
    });

    // ------------------------------------------------------------------
    // PIECE 3: WAISTBAND (Пояс брюк: длина 2*(Ст+Пт)+40 мм, ширина 80 мм кроя / 60 мм чист.)
    // ------------------------------------------------------------------
    const beltCleanLen = 2 * (St + Pt) + 40;
    const beltCleanWid = 70; // 35 mm folded trouser waistband
    const waistbandPiece = buildDraftedPiece({
      name: "Пояс брюк",
      pieceCategory: "WAISTBAND",
      quantity: 1,
      isSymmetric: false,
      materialName: "Костюмная ткань (Брюки)",
      points: [
        { id: "twb_1", x: 0, y: 0 },
        { id: "twb_2", x: beltCleanLen, y: 0 },
        { id: "twb_3", x: beltCleanLen, y: -beltCleanWid },
        { id: "twb_4", x: 0, y: -beltCleanWid },
      ],
      seamAllowanceMm: 10,
      grainline: { x1: 60, y1: -beltCleanWid / 2, x2: beltCleanLen - 60, y2: -beltCleanWid / 2 },
      notches: [
        { x: 40, y: 0, name: "Линия полузаноса" },
        { x: 40 + (St + Pt), y: 0, name: "Средний шов спинки" },
      ],
      internalLines: [
        {
          name: "Линия сгиба пояса",
          role: "FOLD",
          points: [
            { x: 0, y: -beltCleanWid / 2 },
            { x: beltCleanLen, y: -beltCleanWid / 2 },
          ],
        },
      ],
    });

    // ------------------------------------------------------------------
    // PIECE 4: FRONT POCKET BAG (Мешковина бокового кармана)
    // ------------------------------------------------------------------
    const pocketPiece = buildDraftedPiece({
      name: "Мешковина кармана брюк",
      pieceCategory: "POCKET",
      quantity: 2,
      isSymmetric: true,
      materialName: "Подкладочная / карманная ткань",
      points: [
        { id: "tpk_1", x: 0, y: 0 },
        { id: "tpk_2", x: 165, y: 0 },
        { id: "tpk_3", x: 175, y: -230 },
        { id: "tpk_4", x: 40, y: -260 },
        { id: "tpk_5", x: 0, y: -180 },
      ],
      seamAllowanceMm: 10,
      grainline: { x1: 85, y1: -30, x2: 85, y2: -210 },
      notches: [{ x: 0, y: -165, name: "Нижний край входа в карман" }],
    });

    // ------------------------------------------------------------------
    // PIECE 5: FLY SHIELD (Откосок / Гульфик)
    // ------------------------------------------------------------------
    const flyLen = Math.max(150, Math.min(200, Math.round(Vs * 0.72)));
    const flyPiece = buildDraftedPiece({
      name: "Гульфик (откосок застёжки)",
      pieceCategory: "FACING",
      quantity: 1,
      isSymmetric: false,
      materialName: "Костюмная ткань (Брюки)",
      points: [
        { id: "tfly_1", x: 0, y: 0 },
        { id: "tfly_2", x: 45, y: 0 },
        { id: "tfly_3", x: 45, y: -flyLen + 20 },
        { id: "tfly_4", x: 20, y: -flyLen },
        { id: "tfly_5", x: 0, y: -flyLen },
      ],
      seamAllowanceMm: 10,
      grainline: { x1: 22, y1: -20, x2: 22, y2: -flyLen + 25 },
    });

    // Seam length checks (Lower leg outseam & inseam from knee to hem)
    const frontLowerOutseam = polylineLengthMm([frontPoints[11], frontPoints[10]]);
    const backLowerOutseam = polylineLengthMm([backPoints[11], backPoints[10]]);
    const outseamLowerDiff = Number(Math.abs(frontLowerOutseam - backLowerOutseam).toFixed(3));

    const frontLowerInseam = polylineLengthMm([frontPoints[8], frontPoints[9]]);
    const backLowerInseam = polylineLengthMm([backPoints[8], backPoints[9]]);
    const inseamLowerDiff = Number(Math.abs(frontLowerInseam - backLowerInseam).toFixed(3));

    const seamBalanceOk = outseamLowerDiff <= 1.0 && inseamLowerDiff <= 1.0;

    const pieces = [frontPiece, backPiece, waistbandPiece, pocketPiece, flyPiece];
    const validation = validateDraftedPieces(pieces, seamBalanceOk);

    return {
      success: validation.isClosedLoops && !validation.hasSelfIntersections && seamBalanceOk,
      category: this.category,
      style,
      model: `Женские брюки (${style}, посадка ${rise})`,
      methodology: this.methodology,
      status: "ALGORITHMIC_VERIFIED",
      pieces,
      measurements: {
        waistHalfGirthMm: St,
        hipHalfGirthMm: Sb,
        seatDepthMm: Vs,
        trouserLengthMm: Dbr,
        inseamLengthMm: Dsh,
        thighGirthMm: Obed,
      },
      eases: { waistEaseMm: Pt, hipEaseMm: Pb },
      calculations: {
        frontWidthHipMm: frontWidthHip,
        backWidthHipMm: backWidthHip,
        frontCrotchExtMm: frontCrotchExt,
        backCrotchExtMm: backCrotchExt,
        backBalanceLiftMm,
        frontDartWidthMm: frontDartW,
        backDartWidthMm: backDartW,
        outseamLowerDiffMm: outseamLowerDiff,
        inseamLowerDiffMm: inseamLowerDiff,
        kneeLineYMm: Y_knee,
      },
      validation,
      warnings,
    };
  }
}
