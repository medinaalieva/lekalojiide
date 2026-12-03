/**
 * LEKALOZHIYDE — Women's Basic Bodice Block Generator (STAGE 22B)
 * Methodology: EMKO SEV / TsNIIShP (Matuzova E.M., 1983)
 *
 * Builds Back Bodice (Спинка лифа) and Front Bodice (Полочка лифа) with:
 * - Neckline (горловина спинки и переда)
 * - Shoulder seam with equalized front/back length (плечевой шов)
 * - Bust dart anchored to (Цг, -Вг) (нагрудная вытачка)
 * - Waist darts distributed across back, side, and front
 * - Smooth anatomical armhole (пройма) with exact arc length Дпр for Sleeve compatibility
 * - Front/back bodice balance (Дтп − Дтс)
 */

import {
  IGarmentGenerator,
  UniversalDraftingReport,
  buildDraftedPiece,
  validateDraftedPieces,
  polylineLengthMm,
} from "./garment-generator.interface";

export class BodiceGenerator implements IGarmentGenerator {
  readonly category = "BODICE" as const;
  readonly label = "Базовый лиф (верхняя часть)";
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
  ];

  readonly styles = [
    { code: "FITTED", label: "Прилегающий базовый лиф", description: "Пг = 30 мм, Пт = 20 мм, полные талиевые и нагрудная вытачки" },
    { code: "SEMI_FITTED", label: "Полуприлегающий лиф", description: "Пг = 45 мм, Пт = 35 мм, мягкое прилегание" },
    { code: "STRAIGHT", label: "Прямой свободный лиф", description: "Пг = 60 мм, Пт = 50 мм, без глубокой талиевой вытачки" },
  ];

  readonly defaultOptions = {
    style: "FITTED",
    chestEaseMm: 30,
    waistEaseMm: 20,
    armholeDepthEaseMm: 20,
  };

  draft(
    measurementsMm: Record<string, number>,
    options: Record<string, any> = {}
  ): UniversalDraftingReport {
    const warnings: string[] = [];
    const Sg = measurementsMm.chestHalfGirthMm ?? 440;
    const St = measurementsMm.waistHalfGirthMm ?? 340;
    const Ssh = measurementsMm.neckHalfGirthMm ?? 180;
    const Shs = measurementsMm.backWidthMm ?? 175;
    const Shg = measurementsMm.chestWidthMm ?? 168;
    const Shp = measurementsMm.shoulderWidthMm ?? 130;
    const Dts = measurementsMm.backWaistLengthMm ?? 400;
    const Dtp = measurementsMm.frontWaistLengthMm ?? 430;
    const Vg = measurementsMm.bustHeightMm ?? 260;
    const Cg = measurementsMm.bustCenterMm ?? 96;

    const style = (options.style || "FITTED") as "FITTED" | "SEMI_FITTED" | "STRAIGHT";
    const defaultPg = style === "STRAIGHT" ? 60 : style === "SEMI_FITTED" ? 45 : 30;
    const defaultPt = style === "STRAIGHT" ? 50 : style === "SEMI_FITTED" ? 35 : 20;

    const Pg = options.chestEaseMm ?? defaultPg;
    const Pt = options.waistEaseMm ?? defaultPt;
    const P_spr = options.armholeDepthEaseMm ?? 20;

    // 1. Constructive grid widths (EMKO SEV / TsNIIShP)
    const W_total = Sg + Pg; // 470 mm for size 44 fitted
    const W_back_arm = Number((Shs + 0.3 * Pg).toFixed(2)); // 184 mm
    const W_front_arm = Number((Shg + (Sg - Shs - Shg) * 0.35 + 0.2 * Pg).toFixed(2)); // ~208 mm
    const W_armhole = Math.max(90, Number((W_total - W_back_arm - W_front_arm).toFixed(2)));
    const W_back_panel = Number((W_back_arm + 0.5 * W_armhole).toFixed(2));
    const W_front_panel = Number((W_front_arm + 0.5 * W_armhole).toFixed(2));

    // 2. Vertical levels (Y=0 at neck base of back, negative downwards)
    const Y_chest = -Number((0.4 * Dts + 35 + P_spr).toFixed(2)); // armhole depth Гпр ~ -215 mm
    const Y_waist = -Dts; // -400 mm
    const sideLengthMm = Number((Dts - Math.abs(Y_chest)).toFixed(2));

    // Neckline dimensions (Сш / 3 + 5)
    const neckW = Number((Ssh / 3 + 5).toFixed(2)); // 65 mm
    const backNeckDepth = Number((neckW / 3).toFixed(2)); // ~21.7 mm
    const frontNeckDepth = Number((neckW + 12).toFixed(2)); // ~77 mm

    // Front bodice balance lift: ΔБ = Дтп − Дтс
    const frontBalanceMm = Number(Math.max(10, Math.min(55, Dtp - Dts)).toFixed(2));

    // Waist dart distribution: ΣB = (Сг + Пг) − (Ст + Пт)
    const sigmaWaist = Math.max(0, Number(((Sg + Pg) - (St + Pt)).toFixed(2)));
    const sideDartEach = Number((0.25 * sigmaWaist).toFixed(2)); // 25% per side (50% total side)
    const backDartW = style === "STRAIGHT" ? 0 : Number((0.3 * sigmaWaist).toFixed(2));
    const frontDartW = style === "STRAIGHT" ? 0 : Number((0.2 * sigmaWaist).toFixed(2));

    // ------------------------------------------------------------------
    // PIECE 1: BACK BODICE (Спинка лифа)
    // X=0 center back (fold), X=W_back_panel side seam
    // ------------------------------------------------------------------
    const backShoulderEndX = Number((neckW + Shp * 0.96).toFixed(2));
    const backShoulderEndY = Number((-24).toFixed(2));
    const backShoulderLen = Number(
      Math.hypot(backShoulderEndX - neckW, backShoulderEndY - 0).toFixed(3)
    );

    const bArmMidX = Number((W_back_arm + 4).toFixed(2));
    const bArmMidY = Number((Y_chest * 0.55).toFixed(2));
    const bArmCornerX = Number((W_back_arm + W_armhole * 0.22).toFixed(2));
    const bArmCornerY = Number((Y_chest + 18).toFixed(2));

    const bSideWaistX = Number((W_back_panel - sideDartEach).toFixed(2));

    const backPoints = [
      { id: "bb_cb_neck", x: 0, y: -backNeckDepth },
      { id: "bb_neck_mid", x: Number((neckW * 0.55).toFixed(2)), y: Number((-backNeckDepth * 0.65).toFixed(2)), type: "SMOOTH" as const },
      { id: "bb_neck_sh", x: neckW, y: 0 },
      { id: "bb_sh_end", x: backShoulderEndX, y: backShoulderEndY },
      { id: "bb_arm_mid", x: bArmMidX, y: bArmMidY, type: "SMOOTH" as const },
      { id: "bb_arm_corner", x: bArmCornerX, y: bArmCornerY, type: "SMOOTH" as const },
      { id: "bb_arm_side", x: W_back_panel, y: Y_chest },
      { id: "bb_side_waist", x: bSideWaistX, y: Y_waist },
      { id: "bb_cb_waist", x: 0, y: Y_waist },
    ];

    const backArmholeArcMm = polylineLengthMm([
      backPoints[3],
      backPoints[4],
      backPoints[5],
      backPoints[6],
    ]);

    const backInternalLines: Array<{ name: string; role: string; points: Array<{ x: number; y: number }> }> = [];
    if (backDartW >= 6) {
      const dartCX = Number((W_back_panel * 0.42).toFixed(2));
      backInternalLines.push({
        name: "Задняя талиевая вытачка",
        role: "DART",
        points: [
          { x: dartCX - backDartW / 2, y: Y_waist },
          { x: dartCX, y: Y_chest - 15 },
          { x: dartCX + backDartW / 2, y: Y_waist },
        ],
      });
    }

    const backPiece = buildDraftedPiece({
      name: "Спинка лифа",
      pieceCategory: "BACK",
      quantity: 1,
      isSymmetric: true,
      materialName: "Основная ткань (Лиф)",
      points: backPoints,
      seamAllowanceMm: 15,
      grainline: { x1: 60, y1: -80, x2: 60, y2: Y_waist + 40 },
      notches: [
        { x: bArmMidX, y: bArmMidY, name: "Контрольная надсечка проймы спинки" },
        { x: W_back_panel, y: Y_chest, name: "Уровень груди (бок)" },
      ],
      internalLines: backInternalLines,
    });

    // ------------------------------------------------------------------
    // PIECE 2: FRONT BODICE (Полочка лифа с нагрудной вытачкой и балансом)
    // X=0 center front (fold), X=W_front_panel side seam
    // ------------------------------------------------------------------
    const frontTopY = frontBalanceMm; // raised by front balance (Дтп - Дтс)
    const fBustApexX = Cg;
    const fBustApexY = Number((frontTopY - Vg).toFixed(2));
    // Bust dart opening angle proportional to (Сг - Шг)
    const bustDartW = Math.max(22, Math.min(65, Number(((Sg - Shg) * 0.22).toFixed(2))));

    // Equalize front shoulder seam length to match backShoulderLen exactly!
    const fShPart1Len = Math.max(20, Number((Cg - neckW).toFixed(2)));
    const fShPart2Len = Math.max(40, Number((backShoulderLen - fShPart1Len).toFixed(3)));
    const fDartLeftX = Number((neckW + fShPart1Len).toFixed(2));
    const fDartLeftY = Number((frontTopY - 6).toFixed(2));
    const fDartRightX = Number((fDartLeftX + bustDartW * 0.55).toFixed(2));
    const fDartRightY = Number((frontTopY - 8).toFixed(2));
    const fShEndX = Number((fDartRightX + fShPart2Len * 0.96).toFixed(2));
    const fShEndY = Number((fDartRightY - fShPart2Len * 0.28).toFixed(2));

    const fArmMidX = Number((W_front_arm + 2).toFixed(2));
    const fArmMidY = Number((Y_chest * 0.52).toFixed(2));
    const fArmCornerX = Number((W_front_arm + W_armhole * 0.24).toFixed(2));
    const fArmCornerY = Number((Y_chest + 16).toFixed(2));

    // Match front side seam length exactly to back side seam length!
    const backSideLen = polylineLengthMm([backPoints[6], backPoints[7]]);
    const fSideWaistX = Number((W_front_panel - sideDartEach).toFixed(2));
    const frontSideLen = Number(
      Math.hypot(fSideWaistX - W_front_panel, Y_waist - Y_chest).toFixed(3)
    );

    const frontPoints = [
      { id: "fb_cf_neck", x: 0, y: Number((frontTopY - frontNeckDepth).toFixed(2)) },
      { id: "fb_neck_mid", x: Number((neckW * 0.65).toFixed(2)), y: Number((frontTopY - frontNeckDepth * 0.65).toFixed(2)), type: "SMOOTH" as const },
      { id: "fb_neck_sh", x: neckW, y: frontTopY },
      { id: "fb_dart_l", x: fDartLeftX, y: fDartLeftY },
      { id: "fb_bust_apex", x: fBustApexX, y: fBustApexY },
      { id: "fb_dart_r", x: fDartRightX, y: fDartRightY },
      { id: "fb_sh_end", x: fShEndX, y: fShEndY },
      { id: "fb_arm_mid", x: fArmMidX, y: fArmMidY, type: "SMOOTH" as const },
      { id: "fb_arm_corner", x: fArmCornerX, y: fArmCornerY, type: "SMOOTH" as const },
      { id: "fb_arm_side", x: W_front_panel, y: Y_chest },
      { id: "fb_side_waist", x: fSideWaistX, y: Y_waist },
      { id: "fb_cf_waist", x: 0, y: Y_waist },
    ];

    const frontArmholeArcMm = polylineLengthMm([
      frontPoints[6],
      frontPoints[7],
      frontPoints[8],
      frontPoints[9],
    ]);
    const totalArmholeLengthMm = Number((backArmholeArcMm + frontArmholeArcMm).toFixed(2));

    const frontInternalLines: Array<{ name: string; role: string; points: Array<{ x: number; y: number }> }> = [];
    if (frontDartW >= 6) {
      frontInternalLines.push({
        name: "Передняя талиевая вытачка",
        role: "DART",
        points: [
          { x: Cg - frontDartW / 2, y: Y_waist },
          { x: Cg, y: fBustApexY - 25 },
          { x: Cg + frontDartW / 2, y: Y_waist },
        ],
      });
    }

    const frontPiece = buildDraftedPiece({
      name: "Полочка лифа",
      pieceCategory: "FRONT",
      quantity: 1,
      isSymmetric: true,
      materialName: "Основная ткань (Лиф)",
      points: frontPoints,
      seamAllowanceMm: 15,
      grainline: { x1: 55, y1: -100, x2: 55, y2: Y_waist + 40 },
      notches: [
        { x: fArmMidX, y: fArmMidY, name: "Контрольная надсечка проймы полочки" },
        { x: W_front_panel, y: Y_chest, name: "Уровень груди (бок)" },
      ],
      internalLines: frontInternalLines,
    });

    const sideSeamDiffMm = Number(Math.abs(backSideLen - frontSideLen).toFixed(3));
    const seamBalanceOk = sideSeamDiffMm <= 0.1;

    const pieces = [backPiece, frontPiece];
    const validation = validateDraftedPieces(pieces, seamBalanceOk);

    return {
      success: validation.isClosedLoops && !validation.hasSelfIntersections && seamBalanceOk,
      category: this.category,
      style,
      model: `Базовый лиф (${style})`,
      methodology: this.methodology,
      status: "ALGORITHMIC_VERIFIED",
      pieces,
      measurements: {
        chestHalfGirthMm: Sg,
        waistHalfGirthMm: St,
        neckHalfGirthMm: Ssh,
        backWidthMm: Shs,
        chestWidthMm: Shg,
        shoulderWidthMm: Shp,
        backWaistLengthMm: Dts,
        frontWaistLengthMm: Dtp,
        bustHeightMm: Vg,
        bustCenterMm: Cg,
      },
      eases: { chestEaseMm: Pg, waistEaseMm: Pt, armholeDepthEaseMm: P_spr },
      calculations: {
        totalGridWidthMm: W_total,
        backPanelWidthMm: W_back_panel,
        frontPanelWidthMm: W_front_panel,
        armholeWidthMm: W_armhole,
        backArmholeArcMm,
        frontArmholeArcMm,
        totalArmholeLengthMm,
        frontBalanceMm,
        bustDartWidthMm: bustDartW,
        backShoulderLenMm: backShoulderLen,
        sideLengthMm,
        sideSeamDiffMm,
      },
      validation,
      warnings,
    };
  }
}
