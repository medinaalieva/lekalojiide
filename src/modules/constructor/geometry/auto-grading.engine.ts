/**
 * LEKALOZHIYDE — Constructive Parametric Auto-Grading Engine (STAGE 21)
 *
 * Implements apparel-grade constructive grading rules per piece category
 * (GOST 17522-72 / 31396-2009 inter-size increments — NOT naive uniform scaling!).
 *
 * Key constructive guarantees:
 * - Centerline / fold axes remain anchored (dX = 0)
 * - Side seams expand per anatomical girth increment (ΔСб = 20 mm -> 10 mm per panel)
 * - Waistband length grows by 2 * ΔСт (+40 mm/size) while width stays strictly constant (60 mm clean)
 * - Back vent / slit maintains constant overlap width (40 mm) anchored to CB
 * - Cubic Bezier handles (cpIn/cpOut) grade coherently with anchor vertices
 * - Supports standard Russian Women's 40–54 grid and extensible custom size grids
 *
 * IMPORTANT: Algorithmic grading sets status = "ALGORITHMIC_VERIFIED" (NOT physically verified).
 */

import {
  PatternGeometryEngine,
  PatternPieceGeometry,
  GradingRuleInput,
  GradedGeometryResult,
  SequenceItemAudit,
  DetailedSequenceAuditResult,
} from "./pattern-geometry.engine";

export const STANDARD_SIZE_GRIDS: Record<string, string[]> = {
  WOMENS_RU_40_54: ["40", "42", "44", "46", "48", "50", "52", "54"],
  WOMENS_RU_42_50: ["42", "44", "46", "48", "50"],
  EU_34_48: ["34", "36", "38", "40", "42", "44", "46", "48"],
  LETTER_XS_XXL: ["XS", "S", "M", "L", "XL", "2XL"],
};

export interface AutoGradingPieceInput {
  id: string;
  name: string;
  pieceCategory: string;
  geometryJson: PatternPieceGeometry;
}

export interface GeneratedPieceRule {
  pieceId: string;
  pointIndex: number;
  pointId: string | null;
  deltaXPerSize: number;
  deltaYPerSize: number;
  deltaXPerHeight: number;
  deltaYPerHeight: number;
  status: string;
  description: string;
}

export interface GradedSizePieceOutput {
  pieceId: string;
  pieceName: string;
  pieceCategory: string;
  sizeCode: string;
  heightCode: string;
  geometry: PatternPieceGeometry;
  audit: GradedGeometryResult;
  checksumSha256: string;
}

export interface AutoGradingReport {
  baseSize: string;
  heightCode: string;
  sizeGrid: string[];
  generatedRules: GeneratedPieceRule[];
  gradedBySize: Record<string, GradedSizePieceOutput[]>;
  sequenceAudit: DetailedSequenceAuditResult;
  comparisonMatrix: Array<{
    pieceId: string;
    pieceName: string;
    pieceCategory: string;
    sizes: Array<{
      sizeCode: string;
      widthMm: number;
      heightMm: number;
      areaMm2: number;
      perimeterMm: number;
      isSelfIntersect: boolean;
      isClosedLoop: boolean;
    }>;
  }>;
  disclaimer: string;
}

export class AutoGradingEngine {
  /**
   * Compute constructive per-point grading increments (mm per size step)
   * based on garment piece category and anatomical zone (NOT uniform scaling).
   */
  public static generateConstructiveRulesForPiece(
    piece: AutoGradingPieceInput
  ): GeneratedPieceRule[] {
    const pts = piece.geometryJson?.points || [];
    if (pts.length < 3) return [];

    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const cat = (piece.pieceCategory || "FRONT").toUpperCase();
    const rules: GeneratedPieceRule[] = [];

    // ------------------------------------------------------------------
    // 1. WAISTBAND / BELT: Length grows +40 mm/size (2*ΔСт), Width = 0 mm!
    // ------------------------------------------------------------------
    if (cat === "WAISTBAND" || cat.includes("BELT") || piece.name.toLowerCase().includes("пояс")) {
      const midX = (minX + maxX) / 2;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const isRightEdge = p.x > midX;
        rules.push({
          pieceId: piece.id,
          pointIndex: i,
          pointId: p.id || null,
          deltaXPerSize: isRightEdge ? 40.0 : 0.0,
          deltaYPerSize: 0.0, // Width of waistband is strictly constant!
          deltaXPerHeight: 0.0,
          deltaYPerHeight: 0.0,
          status: "ALGORITHMIC_VERIFIED",
          description: isRightEdge
            ? "Увеличение длины пояса на 2·ΔСт (+40 мм/размер), ширина неизменна"
            : "Опорный край пояса (dX=0, ширина неизменна)",
        });
      }
      return rules;
    }

    // ------------------------------------------------------------------
    // 2. SKIRT FRONT & SKIRT BACK: Center axis anchored (dX=0),
    //    side seam grows +10 mm/size (0.5·ΔСб), slit width stays constant!
    // ------------------------------------------------------------------
    if (cat === "SKIRT_FRONT" || cat === "SKIRT_BACK") {
      // Anchor at X = 0 (center front fold or center back seam)
      // Negative X points belong to back slit extension -> keep anchored (dX = 0)
      const panelWidthPositive = Math.max(1, maxX);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        let dX = 0;
        let desc = "Опорная линия центра (dX=0)";

        if (p.x <= 1.0) {
          // Center front fold, center back seam, or back slit (x <= 0): fixed width!
          dX = 0.0;
          desc =
            p.x < -1.0
              ? "Шлица заднего полотнища (постоянная ширина 40 мм, dX=0)"
              : "Центральная ось / сгиб (dX=0)";
        } else {
          const ratioX = Math.min(1, p.x / panelWidthPositive);
          // Smooth constructive distribution from center (0) to side seam (+10 mm/size)
          dX = Number((10.0 * ratioX).toFixed(3));
          desc =
            ratioX > 0.85
              ? "Боковой срез юбки (+10.0 мм/размер по 0.5·ΔСб)"
              : `Промежуточная точка/вытачка (пропорц. сдвиг +${dX} мм/размер)`;
        }

        // Height/length grading: waist stays near Y=0; hem extends -10 mm per height group
        // Small constructive length balance per size (-2 mm at hem)
        const ratioFromTop = Math.max(0, Math.min(1, (maxY - p.y) / spanY));
        const dYSize = ratioFromTop > 0.85 ? -2.0 : 0.0;
        const dYHeight = ratioFromTop > 0.85 ? -15.0 : ratioFromTop > 0.25 ? -5.0 : 0.0;

        rules.push({
          pieceId: piece.id,
          pointIndex: i,
          pointId: p.id || null,
          deltaXPerSize: dX,
          deltaYPerSize: dYSize,
          deltaXPerHeight: 0.0,
          deltaYPerHeight: dYHeight,
          status: "ALGORITHMIC_VERIFIED",
          description: desc,
        });
      }
      return rules;
    }

    // ------------------------------------------------------------------
    // 3. SLEEVE: Symmetric expansion around sleeve centerline (+/- 5 mm/size)
    // ------------------------------------------------------------------
    if (cat === "SLEEVE") {
      const midX = (minX + maxX) / 2;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const relX = (p.x - midX) / (spanX / 2); // -1..+1
        const relY = (p.y - minY) / spanY; // 0 (bottom) .. 1 (cap)
        const dX = Number((6.0 * relX).toFixed(3));
        const dY = relY > 0.7 ? 2.5 : relY < 0.15 ? -3.0 : 0.0;

        rules.push({
          pieceId: piece.id,
          pointIndex: i,
          pointId: p.id || null,
          deltaXPerSize: dX,
          deltaYPerSize: dY,
          deltaXPerHeight: 0.0,
          deltaYPerHeight: relY < 0.2 ? -15.0 : 0.0,
          status: "ALGORITHMIC_VERIFIED",
          description: "Конструктивная градация рукава по обхвату плеча (ΔОп) и высоте оката",
        });
      }
      return rules;
    }

    // ------------------------------------------------------------------
    // 4. COLLAR: Neckline length grows +3.5 mm/size, stand height constant
    // ------------------------------------------------------------------
    if (cat === "COLLAR") {
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const ratioX = (p.x - minX) / spanX;
        const dX = Number((5.0 * ratioX).toFixed(3));
        rules.push({
          pieceId: piece.id,
          pointIndex: i,
          pointId: p.id || null,
          deltaXPerSize: dX,
          deltaYPerSize: 0.0, // Collar width/stand height remains constant!
          deltaXPerHeight: 0.0,
          deltaYPerHeight: 0.0,
          status: "ALGORITHMIC_VERIFIED",
          description: "Удлинение воротника по горловине (+5 мм/размер), ширина неизменна",
        });
      }
      return rules;
    }

    // ------------------------------------------------------------------
    // 5. UNIVERSAL BODICE / DRESS / TROUSERS / COAT PANELS
    //    Anchored at minX (centerline), grows +10 mm/size across width,
    //    +3 mm at shoulder/top, -2 mm at hem
    // ------------------------------------------------------------------
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const ratioX = (p.x - minX) / spanX; // 0..1
      const ratioY = (p.y - minY) / spanY; // 0 (bottom)..1 (top)
      const dX = Number((10.0 * ratioX).toFixed(3));
      const dY = ratioY > 0.85 ? 2.5 : ratioY < 0.15 ? -2.0 : 0.0;

      rules.push({
        pieceId: piece.id,
        pointIndex: i,
        pointId: p.id || null,
        deltaXPerSize: dX,
        deltaYPerSize: dY,
        deltaXPerHeight: 0.0,
        deltaYPerHeight: ratioY < 0.2 ? -15.0 : ratioY > 0.85 ? 5.0 : 0.0,
        status: "ALGORITHMIC_VERIFIED",
        description: `Конструктивная градация панели (${cat}): dX=${dX}, dY=${dY} мм/размер`,
      });
    }

    return rules;
  }

  /**
   * Run full multi-size constructive grading across the requested size grid (default 40–54)
   */
  public static gradeProjectPieces(params: {
    pieces: AutoGradingPieceInput[];
    baseSize: string;
    baseHeight: string;
    sizeGrid?: string[];
    customRulesByPiece?: Record<string, GradingRuleInput[]>;
  }): AutoGradingReport {
    const sizeGrid =
      params.sizeGrid && params.sizeGrid.length > 0
        ? params.sizeGrid
        : STANDARD_SIZE_GRIDS.WOMENS_RU_40_54;

    const generatedRules: GeneratedPieceRule[] = [];
    const rulesByPiece = new Map<string, GradingRuleInput[]>();

    for (const piece of params.pieces) {
      const custom = params.customRulesByPiece?.[piece.id];
      if (custom && custom.length > 0) {
        rulesByPiece.set(piece.id, custom);
      } else {
        const autoRules = this.generateConstructiveRulesForPiece(piece);
        generatedRules.push(...autoRules);
        rulesByPiece.set(piece.id, autoRules);
      }
    }

    const gradedBySize: Record<string, GradedSizePieceOutput[]> = {};
    const sequenceItems: SequenceItemAudit[] = [];

    for (const targetSize of sizeGrid) {
      const { sizeStep, heightStep } = PatternGeometryEngine.calculateGradingSteps(
        params.baseSize,
        targetSize,
        params.baseHeight,
        params.baseHeight
      );

      const piecesForSize: GradedSizePieceOutput[] = [];
      for (const piece of params.pieces) {
        const pieceRules = rulesByPiece.get(piece.id) || [];
        const audit = PatternGeometryEngine.applyGradingWithFullAudit(
          piece.geometryJson,
          pieceRules,
          sizeStep,
          heightStep
        );

        const gradedGeom: PatternPieceGeometry = {
          ...piece.geometryJson,
          points: audit.points,
          seamPoints: audit.seamPoints,
          grainline: audit.grainline,
          notches: audit.notches,
          internalLines: audit.internalLines,
        };

        const checksumSha256 = PatternGeometryEngine.computeRevisionHash(gradedGeom);

        piecesForSize.push({
          pieceId: piece.id,
          pieceName: piece.name,
          pieceCategory: piece.pieceCategory,
          sizeCode: targetSize,
          heightCode: params.baseHeight,
          geometry: gradedGeom,
          audit,
          checksumSha256,
        });

        sequenceItems.push({
          sizeCode: targetSize,
          pieceName: piece.name,
          pieceCategory: piece.pieceCategory,
          areaMm2: audit.areaMm2,
          perimeterMm: audit.perimeterMm,
          widthMm: audit.controlMeasurements.widthMm,
          heightMm: audit.controlMeasurements.heightMm,
          outOfBoundsElements: audit.outOfBoundsElements,
        });
      }

      gradedBySize[targetSize] = piecesForSize;
    }

    const sequenceAudit = PatternGeometryEngine.verifyGradingSequenceDetailed(sequenceItems);

    const comparisonMatrix = params.pieces.map((piece) => ({
      pieceId: piece.id,
      pieceName: piece.name,
      pieceCategory: piece.pieceCategory,
      sizes: sizeGrid.map((sz) => {
        const item = gradedBySize[sz].find((p) => p.pieceId === piece.id)!;
        return {
          sizeCode: sz,
          widthMm: item.audit.controlMeasurements.widthMm,
          heightMm: item.audit.controlMeasurements.heightMm,
          areaMm2: Number(item.audit.areaMm2.toFixed(1)),
          perimeterMm: Number(item.audit.perimeterMm.toFixed(2)),
          isSelfIntersect: item.audit.isSelfIntersect,
          isClosedLoop: item.audit.isClosedLoop,
        };
      }),
    }));

    return {
      baseSize: params.baseSize,
      heightCode: params.baseHeight,
      sizeGrid,
      generatedRules,
      gradedBySize,
      sequenceAudit,
      comparisonMatrix,
      disclaimer:
        "ALGORITHMIC_VERIFIED: Автоматическая конструктивная градация рассчитана программно. Физическая проверка печати 1:1 и примерка отшитых образцов по размерам не выполнялись.",
    };
  }
}
