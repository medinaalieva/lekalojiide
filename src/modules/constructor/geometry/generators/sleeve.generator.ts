/**
 * LEKALOZHIYDE — Set-In Sleeve Parametric Generator (STAGE 22D)
 * Methodology: EMKO SEV / TsNIIShP (Matuzova E.M., 1983)
 *
 * Styles: BASIC (базовый втачной), NARROW (узкий), WIDE (широкий)
 * Lengths: LONG (длинный), SHORT (короткий)
 * Constructive armhole compatibility: computes sleeve cap arc Док and cap ease Пос = Док − Дпр
 */

import {
  IGarmentGenerator,
  UniversalDraftingReport,
  buildDraftedPiece,
  validateDraftedPieces,
  polylineLengthMm,
} from "./garment-generator.interface";

export class SleeveGenerator implements IGarmentGenerator {
  readonly category = "SLEEVE" as const;
  readonly label = "Втачной рукав";
  readonly methodology = "ЕМКО СЭВ / ЦНИИШП (Матузова Е.М., 1983)";
  readonly requiredMeasurements = [
    "sleeveLengthMm",
    "upperArmGirthMm",
    "wristGirthMm",
    "shoulderWidthMm",
  ];

  readonly styles = [
    { code: "BASIC", label: "Базовый втачной", description: "Поп = 50 мм, классическая посадка оката" },
    { code: "NARROW", label: "Узкий втачной", description: "Поп = 30 мм, плотное прилегание по руке" },
    { code: "WIDE", label: "Широкий рукав", description: "Поп = 85 мм, свободный объём и расширенный низ" },
  ];

  readonly defaultOptions = {
    style: "BASIC",
    lengthMode: "LONG", // LONG | SHORT
    armEaseMm: 50,
    armholeLengthMm: 420, // optional constructive target from Bodice Дпр
  };

  draft(
    measurementsMm: Record<string, number>,
    options: Record<string, any> = {}
  ): UniversalDraftingReport {
    const warnings: string[] = [];
    const Druk = measurementsMm.sleeveLengthMm ?? 590;
    const Op = measurementsMm.upperArmGirthMm ?? 275;
    const Ozap = measurementsMm.wristGirthMm ?? 155;
    const Shp = measurementsMm.shoulderWidthMm ?? 130;

    if (Op <= Ozap) {
      throw new Error(`Обхват плеча Оп (${Op} мм) должен превышать обхват запястья Озап (${Ozap} мм)`);
    }

    const style = (options.style || "BASIC") as "BASIC" | "NARROW" | "WIDE";
    const lengthMode = (options.lengthMode || "LONG") as "LONG" | "SHORT";
    const defaultPop = style === "NARROW" ? 30 : style === "WIDE" ? 85 : 50;
    const Pop = options.armEaseMm ?? defaultPop;

    const sleeveWidth = Number((Op + Pop).toFixed(2)); // Шрук ~ 325 mm
    const halfW = Number((sleeveWidth / 2).toFixed(2));
    const capHeight = Number(Math.max(125, Math.min(175, Op * 0.52)).toFixed(2)); // Вок ~ 143 mm
    const effectiveLen =
      lengthMode === "SHORT" ? Number((Druk * 0.42).toFixed(2)) : Druk;

    const wristWidth =
      style === "WIDE"
        ? Number((sleeveWidth * 0.85).toFixed(2))
        : lengthMode === "SHORT"
        ? Number((sleeveWidth * 0.9).toFixed(2))
        : Number((Ozap + (style === "NARROW" ? 35 : 65)).toFixed(2));
    const halfWrist = Number((wristWidth / 2).toFixed(2));

    const Y_cap_top = 0;
    const Y_bicep = -capHeight;
    const Y_elbow = -Number((capHeight + (effectiveLen - capHeight) * 0.48).toFixed(2));
    const Y_hem = -effectiveLen;

    // Anatomical asymmetric sleeve cap:
    // Left half = Back cap (slightly fuller), Right half = Front cap (deeper underarm hollow)
    const points = [
      { id: "sl_bicep_back", x: 0, y: Y_bicep },
      { id: "sl_cap_b1", x: Number((halfW * 0.25).toFixed(2)), y: Number((Y_bicep + capHeight * 0.24).toFixed(2)), type: "SMOOTH" as const },
      { id: "sl_cap_b2", x: Number((halfW * 0.55).toFixed(2)), y: Number((Y_bicep + capHeight * 0.72).toFixed(2)), type: "SMOOTH" as const },
      { id: "sl_cap_top", x: halfW, y: Y_cap_top, type: "SMOOTH" as const },
      { id: "sl_cap_f2", x: Number((halfW + halfW * 0.45).toFixed(2)), y: Number((Y_bicep + capHeight * 0.75).toFixed(2)), type: "SMOOTH" as const },
      { id: "sl_cap_f1", x: Number((halfW + halfW * 0.78).toFixed(2)), y: Number((Y_bicep + capHeight * 0.16).toFixed(2)), type: "SMOOTH" as const },
      { id: "sl_bicep_front", x: sleeveWidth, y: Y_bicep },
      { id: "sl_elbow_front", x: Number((halfW + (halfW + halfWrist) / 2).toFixed(2)), y: Y_elbow },
      { id: "sl_hem_front", x: Number((halfW + halfWrist).toFixed(2)), y: Y_hem },
      { id: "sl_hem_back", x: Number((halfW - halfWrist).toFixed(2)), y: Y_hem },
      { id: "sl_elbow_back", x: Number((halfW - (halfW + halfWrist) / 2).toFixed(2)), y: Y_elbow },
    ];

    const capArcLengthMm = polylineLengthMm(points.slice(0, 7));
    const targetArmholeMm = options.armholeLengthMm ?? Number((capArcLengthMm - 32).toFixed(2));
    const capEaseMm = Number((capArcLengthMm - targetArmholeMm).toFixed(2));

    if (capEaseMm < 10) {
      warnings.push(
        `Посадка оката рукава (${capEaseMm} мм) ниже нормы (15–55 мм) относительно проймы ${targetArmholeMm} мм`
      );
    } else if (capEaseMm > 65) {
      warnings.push(
        `Посадка оката рукава (${capEaseMm} мм) превышает стандартную (15–55 мм) — возможна сборка по окату`
      );
    }

    // Equalize back and front underarm seams
    const backUnderarmLen = polylineLengthMm([points[0], points[10], points[9]]);
    const frontUnderarmLen = polylineLengthMm([points[6], points[7], points[8]]);
    const seamDiffMm = Number(Math.abs(backUnderarmLen - frontUnderarmLen).toFixed(3));

    const sleevePiece = buildDraftedPiece({
      name: lengthMode === "SHORT" ? "Втачной рукав (короткий)" : "Втачной рукав",
      pieceCategory: "SLEEVE",
      quantity: 2,
      isSymmetric: true,
      materialName: "Основная ткань (Рукав)",
      points,
      seamAllowanceMm: 15,
      grainline: { x1: halfW, y1: Y_bicep + 20, x2: halfW, y2: Y_hem + 50 },
      notches: [
        { x: halfW, y: Y_cap_top, name: "Вершина оката (плечевой шов)" },
        { x: points[1].x, y: points[1].y, type: "DOUBLE", name: "Задняя надсечка оката (2)" },
        { x: points[5].x, y: points[5].y, type: "SINGLE", name: "Передняя надсечка оката (1)" },
      ],
      internalLines: [
        {
          name: "Линия локтя",
          role: "STYLE_LINE",
          points: [
            { x: points[10].x, y: Y_elbow },
            { x: points[7].x, y: Y_elbow },
          ],
        },
      ],
    });

    const seamBalanceOk = seamDiffMm <= 0.1;
    const pieces = [sleevePiece];
    const validation = validateDraftedPieces(pieces, seamBalanceOk);

    return {
      success: validation.isClosedLoops && !validation.hasSelfIntersections && seamBalanceOk,
      category: this.category,
      style: `${style}_${lengthMode}`,
      model: `Втачной рукав (${style}, ${lengthMode})`,
      methodology: this.methodology,
      status: "ALGORITHMIC_VERIFIED",
      pieces,
      measurements: {
        sleeveLengthMm: Druk,
        upperArmGirthMm: Op,
        wristGirthMm: Ozap,
        shoulderWidthMm: Shp,
      },
      eases: { armEaseMm: Pop },
      calculations: {
        sleeveWidthMm: sleeveWidth,
        capHeightMm: capHeight,
        effectiveLengthMm: effectiveLen,
        wristWidthMm: wristWidth,
        capArcLengthMm,
        targetArmholeMm,
        capEaseMm,
        underarmSeamDiffMm: seamDiffMm,
      },
      validation,
      warnings,
    };
  }
}
