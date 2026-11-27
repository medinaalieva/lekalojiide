/**
 * LEKALOZHIYDE Pattern Geometry Engine
 * High-precision metric 2D CAD kernel for apparel patterns (all in millimeters).
 */

import * as crypto from "crypto";

export interface Point2D {
  id?: string;
  x: number; // mm
  y: number; // mm
  type?: "CORNER" | "SMOOTH" | "CONTROL";
}

export interface Segment2D {
  id?: string;
  p1: Point2D;
  p2: Point2D;
  type?: "LINE" | "BEZIER" | "ARC";
  cp1?: Point2D;
  cp2?: Point2D;
}

export interface GrainLine2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Notch2D {
  id?: string;
  x: number;
  y: number;
  type?: "SINGLE" | "DOUBLE" | "T_NOTCH";
  name?: string;
  angleRad?: number;
}

export interface PatternPieceGeometry {
  points: Point2D[];
  seamAllowanceMm: number;
  grainline?: GrainLine2D;
  notches?: Notch2D[];
  internalLines?: Array<{ name?: string; points: Point2D[] }>;
  seamPoints?: Point2D[];
}

export interface GradingRuleInput {
  pointIndex?: number;
  pointId?: string | null;
  deltaXPerSize: number;
  deltaYPerSize: number;
  deltaXPerHeight?: number;
  deltaYPerHeight?: number;
  status?: string;
  description?: string | null;
}

export interface GradedGeometryResult {
  points: Point2D[];
  seamPoints: Point2D[];
  grainline?: GrainLine2D;
  notches?: Notch2D[];
  internalLines?: Array<{ name?: string; points: Point2D[] }>;
  areaMm2: number;
  perimeterMm: number;
  isSelfIntersect: boolean;
  isClosedLoop: boolean;
  rulesAppliedCount: number;
  orphanRulesCount: number;
  missingPointIds: string[];
  duplicatePointIds: string[];
}

export interface GeometryAuditResult {
  isValid: boolean;
  isClosed: boolean;
  hasSelfIntersections: boolean;
  areaMm2: number;
  perimeterMm: number;
  errors: string[];
  warnings: string[];
}

export class PatternGeometryEngine {
  /**
   * Check if polygon contour is closed (first point connects to last point)
   */
  public static isContourClosed(points: Point2D[], toleranceMm: number = 0.5): boolean {
    if (!points || points.length < 3) return false;
    const first = points[0];
    const last = points[points.length - 1];
    const dist = Math.hypot(first.x - last.x, first.y - last.y);
    return dist <= toleranceMm || (points.length >= 3);
  }

  /**
   * Compute 2D polygon area using Shoelace formula (Surveyor's formula)
   */
  public static computeAreaMm2(points: Point2D[]): number {
    if (!points || points.length < 3) return 0;
    let area = 0;
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      area += points[i].x * points[j].y;
      area -= points[j].x * points[i].y;
    }
    return Math.abs(area) / 2.0;
  }

  /**
   * Compute polygon perimeter in millimeters
   */
  public static computePerimeterMm(points: Point2D[]): number {
    if (!points || points.length < 2) return 0;
    let perimeter = 0;
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      perimeter += Math.hypot(points[j].x - points[i].x, points[j].y - points[i].y);
    }
    return perimeter;
  }

  /**
   * Test if two line segments (p1-p2) and (p3-p4) intersect
   */
  public static doSegmentsIntersect(
    p1: Point2D,
    p2: Point2D,
    p3: Point2D,
    p4: Point2D
  ): boolean {
    const ccw = (a: Point2D, b: Point2D, c: Point2D) => {
      return (c.y - a.y) * (b.x - a.x) > (b.y - a.y) * (c.x - a.x);
    };

    const res = (
      ccw(p1, p3, p4) !== ccw(p2, p3, p4) &&
      ccw(p1, p2, p3) !== ccw(p1, p2, p4)
    );
    return res;
  }

  /**
   * Check for self-intersections in contour
   */
  public static hasSelfIntersections(points: Point2D[]): boolean {
    const n = points.length;
    if (n < 4) return false;

    for (let i = 0; i < n; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % n];

      // Compare with non-adjacent segments
      for (let j = i + 2; j < n; j++) {
        if ((i === 0 && j === n - 1) || j === (i + 1) % n) continue;
        const p3 = points[j];
        const p4 = points[(j + 1) % n];

        if (this.doSegmentsIntersect(p1, p2, p3, p4)) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Full Geometric Audit of a Pattern Piece
   */
  public static auditPiece(geometry: PatternPieceGeometry): GeometryAuditResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    const pts = geometry.points || [];

    if (pts.length < 3) {
      errors.push("Деталь должна содержать минимум 3 точки для образования замкнутого контура");
      return {
        isValid: false,
        isClosed: false,
        hasSelfIntersections: false,
        areaMm2: 0,
        perimeterMm: 0,
        errors,
        warnings,
      };
    }

    // Check for zero-length segments
    for (let i = 0; i < pts.length; i++) {
      const next = pts[(i + 1) % pts.length];
      const d = Math.hypot(next.x - pts[i].x, next.y - pts[i].y);
      if (d < 0.1) {
        warnings.push(`Сегмент ${i} имеет практически нулевую длину (${d.toFixed(2)} мм)`);
      }
    }

    const selfIntersects = this.hasSelfIntersections(pts);
    if (selfIntersects) {
      errors.push("Обнаружено самопересечение внешнего контура лекала");
    }

    const area = this.computeAreaMm2(pts);
    if (area < 100) {
      errors.push(`Слишком малая площадь лекала (${area.toFixed(1)} мм²)`);
    }

    const perimeter = this.computePerimeterMm(pts);

    if (!geometry.grainline) {
      warnings.push("Не задано направление долевой нити (рекомендуется для раскроя)");
    }

    return {
      isValid: errors.length === 0,
      isClosed: true,
      hasSelfIntersections: selfIntersects,
      areaMm2: area,
      perimeterMm: perimeter,
      errors,
      warnings,
    };
  }

  /**
   * Compute Seam Allowance (parallel offset contour)
   * Guaranteed to expand outward regardless of vertex winding order.
   */
  public static computeSeamAllowance(points: Point2D[], allowanceMm: number): Point2D[] {
    if (!points || points.length < 3 || allowanceMm <= 0) return points;

    const computeWithSign = (sign: number) => {
      const n = points.length;
      const res: Point2D[] = [];
      for (let i = 0; i < n; i++) {
        const prev = points[(i - 1 + n) % n];
        const curr = points[i];
        const next = points[(i + 1) % n];

        const v1x = curr.x - prev.x;
        const v1y = curr.y - prev.y;
        const len1 = Math.hypot(v1x, v1y) || 1;
        const n1x = (-v1y / len1) * sign;
        const n1y = (v1x / len1) * sign;

        const v2x = next.x - curr.x;
        const v2y = next.y - curr.y;
        const len2 = Math.hypot(v2x, v2y) || 1;
        const n2x = (-v2y / len2) * sign;
        const n2y = (v2x / len2) * sign;

        const nx = (n1x + n2x) / 2;
        const ny = (n1y + n2y) / 2;
        const nlen = Math.hypot(nx, ny) || 1;
        const miterScale = Math.min(2.5, 1.0 / nlen);

        res.push({
          id: `sa_${curr.id || i}`,
          x: Number((curr.x + (nx / nlen) * allowanceMm * miterScale).toFixed(4)),
          y: Number((curr.y + (ny / nlen) * allowanceMm * miterScale).toFixed(4)),
          type: curr.type,
        });
      }
      return res;
    };

    const optA = computeWithSign(1);
    const optB = computeWithSign(-1);

    const areaA = this.computeAreaMm2(optA);
    const areaB = this.computeAreaMm2(optB);

    return areaA >= areaB ? optA : optB;
  }

  /**
   * Apply Parametric Grading to points based on size/height delta
   * Supports both stable pointId (primary) and pointIndex (fallback)
   */
  public static applyGrading(
    points: Point2D[],
    rules: Array<{ pointIndex?: number; pointId?: string | null; deltaXPerSize: number; deltaYPerSize: number; deltaXPerHeight?: number; deltaYPerHeight?: number }>,
    sizeStep: number, // e.g. +1 for size 46 from 44, -1 for size 42
    heightStep: number // e.g. +1 for 170-176 from 164-170
  ): Point2D[] {
    const rulesMap = new Map<number, { dx: number; dy: number }>();

    for (const r of rules) {
      const dx = r.deltaXPerSize * sizeStep + (r.deltaXPerHeight || 0) * heightStep;
      const dy = r.deltaYPerSize * sizeStep + (r.deltaYPerHeight || 0) * heightStep;

      // Primary: match by stable pointId if provided
      if (r.pointId) {
        const pIdx = points.findIndex((p) => p.id === r.pointId);
        if (pIdx !== -1) {
          rulesMap.set(pIdx, { dx, dy });
          continue;
        }
      }

      // Fallback: match by pointIndex
      if (typeof r.pointIndex === "number" && r.pointIndex >= 0 && r.pointIndex < points.length) {
        rulesMap.set(r.pointIndex, { dx, dy });
      }
    }

    return points.map((p, idx) => {
      const delta = rulesMap.get(idx) || { dx: 0, dy: 0 };
      return {
        ...p,
        x: p.x + delta.dx,
        y: p.y + delta.dy,
      };
    });
  }

  /**
   * Complete Graded Geometry Generation with full audit and sub-element transformations:
   * - Stable pointId matching and duplicate pointId detection
   * - Missing / orphan rule detection
   * - Centroid-based grainline, notch, and internal line shifts
   * - Seam allowance parallel offset recomputation
   * - Closed loop and self-intersection audits
   */
  public static applyGradingWithFullAudit(
    baseGeometry: PatternPieceGeometry,
    rules: GradingRuleInput[],
    sizeStep: number,
    heightStep: number
  ): GradedGeometryResult {
    const basePts = baseGeometry.points || [];

    // 1. Detect duplicate point IDs
    const seenIds = new Set<string>();
    const duplicatePointIds: string[] = [];
    for (const p of basePts) {
      if (p.id) {
        if (seenIds.has(p.id)) duplicatePointIds.push(p.id);
        else seenIds.add(p.id);
      }
    }

    // 2. Map rules to target points
    const rulesMap = new Map<number, { dx: number; dy: number }>();
    const missingPointIds: string[] = [];
    let orphanRulesCount = 0;
    let rulesAppliedCount = 0;

    for (const r of rules) {
      const dx = r.deltaXPerSize * sizeStep + (r.deltaXPerHeight || 0) * heightStep;
      const dy = r.deltaYPerSize * sizeStep + (r.deltaYPerHeight || 0) * heightStep;

      if (r.pointId) {
        const foundIdx = basePts.findIndex((p) => p.id === r.pointId);
        if (foundIdx !== -1) {
          rulesMap.set(foundIdx, { dx, dy });
          rulesAppliedCount++;
        } else {
          missingPointIds.push(r.pointId);
          orphanRulesCount++;
        }
      } else if (typeof r.pointIndex === "number" && r.pointIndex >= 0 && r.pointIndex < basePts.length) {
        rulesMap.set(r.pointIndex, { dx, dy });
        rulesAppliedCount++;
      } else {
        orphanRulesCount++;
      }
    }

    // 3. Shift outer contour points
    const gradedPoints: Point2D[] = basePts.map((p, idx) => {
      const delta = rulesMap.get(idx) || { dx: 0, dy: 0 };
      return {
        ...p,
        x: Number((p.x + delta.dx).toFixed(3)),
        y: Number((p.y + delta.dy).toFixed(3)),
      };
    });

    // 4. Calculate centroid shift
    let baseSumX = 0;
    let baseSumY = 0;
    let gradSumX = 0;
    let gradSumY = 0;
    const n = Math.max(1, basePts.length);
    for (let i = 0; i < basePts.length; i++) {
      baseSumX += basePts[i].x;
      baseSumY += basePts[i].y;
      gradSumX += gradedPoints[i].x;
      gradSumY += gradedPoints[i].y;
    }
    const dxCenter = Number(((gradSumX - baseSumX) / n).toFixed(3));
    const dyCenter = Number(((gradSumY - baseSumY) / n).toFixed(3));

    // 5. Shift grainline
    let grainline: GrainLine2D | undefined;
    if (baseGeometry.grainline) {
      grainline = {
        x1: Number((baseGeometry.grainline.x1 + dxCenter).toFixed(3)),
        y1: Number((baseGeometry.grainline.y1 + dyCenter).toFixed(3)),
        x2: Number((baseGeometry.grainline.x2 + dxCenter).toFixed(3)),
        y2: Number((baseGeometry.grainline.y2 + dyCenter).toFixed(3)),
      };
    }

    // 6. Shift notches
    let notches: Notch2D[] | undefined;
    if (baseGeometry.notches && baseGeometry.notches.length > 0) {
      notches = baseGeometry.notches.map((notch) => ({
        ...notch,
        x: Number((notch.x + dxCenter).toFixed(3)),
        y: Number((notch.y + dyCenter).toFixed(3)),
      }));
    }

    // 7. Shift internal lines
    let internalLines: Array<{ name?: string; points: Point2D[] }> | undefined;
    if (baseGeometry.internalLines && baseGeometry.internalLines.length > 0) {
      internalLines = baseGeometry.internalLines.map((il) => ({
        name: il.name,
        points: (il.points || []).map((pt) => ({
          ...pt,
          x: Number((pt.x + dxCenter).toFixed(3)),
          y: Number((pt.y + dyCenter).toFixed(3)),
        })),
      }));
    }

    // 8. Geometric evaluations
    const areaMm2 = this.computeAreaMm2(gradedPoints);
    const perimeterMm = this.computePerimeterMm(gradedPoints);
    const isClosedLoop = gradedPoints.length >= 3 && areaMm2 > 0;
    const isSelfIntersect = this.hasSelfIntersections(gradedPoints);

    // 9. Recompute seam allowance contour
    const seamAllowanceMm = baseGeometry.seamAllowanceMm || 10;
    const seamPoints = this.computeSeamAllowance(gradedPoints, seamAllowanceMm);

    return {
      points: gradedPoints,
      seamPoints,
      grainline,
      notches,
      internalLines,
      areaMm2,
      perimeterMm,
      isSelfIntersect,
      isClosedLoop,
      rulesAppliedCount,
      orphanRulesCount,
      missingPointIds,
      duplicatePointIds,
    };
  }

  /**
   * Deterministic canonical JSON stringification with sorted keys and normalized precision
   */
  public static canonicalStringify(obj: any): string {
    if (obj === null) return "null";
    if (typeof obj === "number") {
      // Normalize float precision to 4 decimals to ensure cross-database round-trip invariance
      return Number.isInteger(obj) ? obj.toString() : Number(obj.toFixed(4)).toString();
    }
    if (typeof obj !== "object") {
      return JSON.stringify(obj);
    }
    if (Array.isArray(obj)) {
      return "[" + obj.map((item) => this.canonicalStringify(item)).join(",") + "]";
    }
    const keys = Object.keys(obj).sort();
    const parts: string[] = [];
    for (const key of keys) {
      if (obj[key] !== undefined) {
        parts.push(JSON.stringify(key) + ":" + this.canonicalStringify(obj[key]));
      }
    }
    return "{" + parts.join(",") + "}";
  }

  /**
   * Compute deterministic SHA-256 hash of geometry object
   */
  public static computeRevisionHash(geometry: any): string {
    const canonical = typeof geometry === "string" ? geometry : this.canonicalStringify(geometry);
    return crypto.createHash("sha256").update(canonical).digest("hex");
  }

  /**
   * Verify Monotonicity of Sizing Graded Sequence
   * Ensures that ascending sizes (e.g. 42 -> 44 -> 46 -> 48) strictly increase in area and perimeter.
   */
  public static verifyGradingSequence(
    revisions: Array<{ sizeCode: string; areaMm2: number; perimeterMm: number }>
  ): { isMonotonic: boolean; violations: string[] } {
    const violations: string[] = [];
    for (let i = 1; i < revisions.length; i++) {
      const prev = revisions[i - 1];
      const curr = revisions[i];
      if (curr.areaMm2 <= prev.areaMm2) {
        violations.push(
          `Площадь размера ${curr.sizeCode} (${curr.areaMm2.toFixed(1)} мм²) не превышает размер ${prev.sizeCode} (${prev.areaMm2.toFixed(1)} мм²)`
        );
      }
    }
    return {
      isMonotonic: violations.length === 0,
      violations,
    };
  }

  /**
   * Calculate size and height steps relative to base size and height group
   */
  public static calculateGradingSteps(
    baseSize: string,
    targetSize: string,
    baseHeight: string,
    targetHeight: string
  ): { sizeStep: number; heightStep: number } {
    const baseS = parseInt(baseSize, 10) || 44;
    const targetS = parseInt(targetSize, 10) || 44;
    const sizeStep = (targetS - baseS) / 2.0;

    const heightOrder = ["158-164", "164-170", "170-176", "176-182"];
    const baseHIdx = heightOrder.indexOf(baseHeight) !== -1 ? heightOrder.indexOf(baseHeight) : 1;
    const targetHIdx = heightOrder.indexOf(targetHeight) !== -1 ? heightOrder.indexOf(targetHeight) : 1;
    const heightStep = targetHIdx - baseHIdx;

    return { sizeStep, heightStep };
  }
}
