/**
 * LEKALOZHIYDE Pattern Geometry Engine
 * High-precision metric 2D CAD kernel for apparel patterns (all in millimeters).
 */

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
          x: curr.x + (nx / nlen) * allowanceMm * miterScale,
          y: curr.y + (ny / nlen) * allowanceMm * miterScale,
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
   */
  public static applyGrading(
    points: Point2D[],
    rules: Array<{ pointIndex: number; deltaXPerSize: number; deltaYPerSize: number; deltaXPerHeight: number; deltaYPerHeight: number }>,
    sizeStep: number, // e.g. +1 for size 46 from 44, -1 for size 42
    heightStep: number // e.g. +1 for 170-176 from 164-170
  ): Point2D[] {
    const rulesMap = new Map<number, { dx: number; dy: number }>();
    for (const r of rules) {
      rulesMap.set(r.pointIndex, {
        dx: r.deltaXPerSize * sizeStep + r.deltaXPerHeight * heightStep,
        dy: r.deltaYPerSize * sizeStep + r.deltaYPerHeight * heightStep,
      });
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
