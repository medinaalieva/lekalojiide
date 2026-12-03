/**
 * LEKALOZHIYDE — Universal Parametric Garment Generator Architecture (STAGE 22)
 *
 * Common interface, validation helpers, and extensible registry for all
 * apparel drafting engines. Every generator outputs native PatternPieceGeometry
 * (millimeters) fully compatible with:
 * - 2D CAD Editor (Stage 20)
 * - AutoGradingEngine (Stage 21)
 * - PdfPatternGenerator & DxfExporter (1:1 True Scale, ASTM D6673-10)
 * - Production Gatekeeper (honest status: ALGORITHMIC_VERIFIED)
 */

import {
  PatternGeometryEngine,
  PatternPieceGeometry,
  Point2D,
} from "../pattern-geometry.engine";
import { MeasurementCategoryCode } from "../../../measurements/measurement-categories.config";

export interface UniversalDraftedPiece {
  name: string;
  pieceCategory: string;
  quantity: number;
  isSymmetric: boolean;
  materialName: string;
  geometryJson: PatternPieceGeometry;
  areaMm2: number;
  perimeterMm: number;
}

export type GarmentGeneratorCategory = MeasurementCategoryCode;

export interface GeneratorStyleOption {
  code: string;
  label: string;
  description: string;
}

export interface UniversalDraftingValidation {
  isClosedLoops: boolean;
  hasSelfIntersections: boolean;
  seamBalanceOk: boolean;
  allPiecesHaveGrainline: boolean;
  allPiecesHaveAllowance: boolean;
}

export interface UniversalDraftingReport {
  success: boolean;
  category: GarmentGeneratorCategory;
  style: string;
  model: string;
  methodology: string;
  status: "ALGORITHMIC_VERIFIED";
  pieces: UniversalDraftedPiece[];
  measurements: Record<string, number>;
  eases: Record<string, number>;
  calculations: Record<string, any>;
  validation: UniversalDraftingValidation;
  warnings: string[];
}

export interface IGarmentGenerator {
  readonly category: GarmentGeneratorCategory;
  readonly label: string;
  readonly methodology: string;
  readonly styles: GeneratorStyleOption[];
  readonly requiredMeasurements: string[];
  readonly defaultOptions: Record<string, any>;

  draft(
    measurementsMm: Record<string, number>,
    options?: Record<string, any>
  ): UniversalDraftingReport;
}

/**
 * Shared constructive helper: builds a validated UniversalDraftedPiece
 * with computed seam allowance contour, Shoelace area, and perimeter.
 */
export function buildDraftedPiece(params: {
  name: string;
  pieceCategory: string;
  quantity: number;
  isSymmetric: boolean;
  materialName: string;
  points: Point2D[];
  seamAllowanceMm: number;
  grainline: { x1: number; y1: number; x2: number; y2: number };
  notches?: Array<{ id?: string; x: number; y: number; type?: "SINGLE" | "DOUBLE" | "T_NOTCH"; name?: string; angleRad?: number }>;
  internalLines?: Array<{ id?: string; name?: string; points: Point2D[]; role?: string }>;
  metadata?: Record<string, any>;
}): UniversalDraftedPiece {
  const cleanPoints: Point2D[] = params.points.map((p, idx) => ({
    id: p.id || `${params.pieceCategory.toLowerCase()}_p${idx + 1}`,
    x: Number(p.x.toFixed(3)),
    y: Number(p.y.toFixed(3)),
    type: p.type || "CORNER",
    ...(p.cpIn ? { cpIn: { x: Number(p.cpIn.x.toFixed(3)), y: Number(p.cpIn.y.toFixed(3)) } } : {}),
    ...(p.cpOut ? { cpOut: { x: Number(p.cpOut.x.toFixed(3)), y: Number(p.cpOut.y.toFixed(3)) } } : {}),
  }));

  const seamPoints = PatternGeometryEngine.computeSeamAllowance(
    cleanPoints,
    params.seamAllowanceMm
  );
  const areaMm2 = Number(PatternGeometryEngine.computeAreaMm2(cleanPoints).toFixed(2));
  const perimeterMm = Number(PatternGeometryEngine.computePerimeterMm(cleanPoints).toFixed(2));

  const geometryJson: PatternPieceGeometry = {
    points: cleanPoints,
    seamAllowanceMm: params.seamAllowanceMm,
    seamPoints,
    grainline: {
      x1: Number(params.grainline.x1.toFixed(2)),
      y1: Number(params.grainline.y1.toFixed(2)),
      x2: Number(params.grainline.x2.toFixed(2)),
      y2: Number(params.grainline.y2.toFixed(2)),
    },
    notches: (params.notches || []).map((n, idx) => ({
      id: n.id || `notch_${idx + 1}`,
      x: Number(n.x.toFixed(2)),
      y: Number(n.y.toFixed(2)),
      type: n.type || "SINGLE",
      name: n.name,
      angleRad: n.angleRad,
    })),
    internalLines: params.internalLines || [],
    metadata: params.metadata || {},
  };

  return {
    name: params.name,
    pieceCategory: params.pieceCategory,
    quantity: params.quantity,
    isSymmetric: params.isSymmetric,
    materialName: params.materialName,
    geometryJson,
    areaMm2,
    perimeterMm,
  };
}

/**
 * Shared geometric audit for any drafted set of pieces
 */
export function validateDraftedPieces(
  pieces: UniversalDraftedPiece[],
  seamBalanceOk: boolean
): UniversalDraftingValidation {
  let isClosedLoops = pieces.length > 0;
  let hasSelfIntersections = false;
  let allPiecesHaveGrainline = pieces.length > 0;
  let allPiecesHaveAllowance = pieces.length > 0;

  for (const piece of pieces) {
    const pts = piece.geometryJson.points || [];
    if (pts.length < 3) isClosedLoops = false;
    if (PatternGeometryEngine.hasSelfIntersections(pts)) hasSelfIntersections = true;
    if (!piece.geometryJson.grainline) allPiecesHaveGrainline = false;
    if (!piece.geometryJson.seamPoints || piece.geometryJson.seamPoints.length < 3) {
      allPiecesHaveAllowance = false;
    }
  }

  return {
    isClosedLoops,
    hasSelfIntersections,
    seamBalanceOk,
    allPiecesHaveGrainline,
    allPiecesHaveAllowance,
  };
}

export function polylineLengthMm(pts: Array<{ x: number; y: number }>): number {
  let len = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    len += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  }
  return Number(len.toFixed(3));
}
